
import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';

import {
  clampSpeechRate,
  getVoiceProfileByIdOrName,
  TUTOR_VOICE_PROFILES,
} from '../config/voices';
import { getLanguageByCode } from '../data/languages';
import { QUIZ_TOPICS } from '../data/scenarios';
import { useAudioPlaybackTts } from '../hooks/useAudioPlaybackTts';
import { ApiClientError, fetchQuizQuestions } from '../services/apiClient';
import {
  computeQuizResultSummary,
  evaluateQuizAnswer,
  filterNonRepeatingQuizQuestions,
  MAX_QUIZ_BATCH_SIZE,
  MAX_QUIZ_TOTAL_COUNT,
  normalizeQuizQuestionFingerprint,
  planBatchSizes,
  resolveExplanationLangCode,
  resolveLearningDifficulty,
} from '../utils/learningUtils';
import { SharedLearningSettingsBar } from './SharedLearningSettingsBar';
import { AdBanner } from './AdBanner';

import type {
  LanguageConfig,
  NavView,
  ProficiencyLevel,
  QuizQuestionHistoryEntry,
  QuizQuestionItem,
  QuizQuestionType,
  QuizResultRecord,
  SavedQuizItem,
  VoiceSettings,
} from '../types';

/**
 * Converts API values, topic objects and other unknown values
 * into safe strings so React never tries to render an object.
 */
function safeQuizText(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  if (value && typeof value === 'object') {
    const item = value as Record<string, unknown>;

    const fields = [
      'title',
      'label',
      'name',
      'topic',
      'value',
      'question',
      'text',
      'description',
    ];

    for (const field of fields) {
      const candidate = item[field];

      if (
        typeof candidate === 'string' &&
        candidate.trim().length > 0
      ) {
        return candidate.trim();
      }
    }
  }

  return '';
}

interface QuizViewProps {
  nativeLang: LanguageConfig;
  targetLang: LanguageConfig;
  level: ProficiencyLevel;
  settings: VoiceSettings;
  savedQuizzes: SavedQuizItem[];
  quizResults: QuizResultRecord[];
  quizQuestionHistory: QuizQuestionHistoryEntry[];
  onSaveQuiz: (quiz: SavedQuizItem) => void;
  onDeleteSavedQuiz: (id: string) => void;
  onRecordQuizResult: (result: QuizResultRecord) => void;
  onRecordQuizQuestions: (entries: QuizQuestionHistoryEntry[]) => void;
  onUpdateSettings: (patch: Partial<VoiceSettings>) => void;
  onUpdateLevel?: (level: ProficiencyLevel) => void;
  onOpenNativePicker: () => void;
  onOpenTargetPicker: () => void;
  onNavigate?: (view: NavView) => void;
}

const QUESTION_TYPE_OPTIONS: Array<{
  id: QuizQuestionType;
  label: string;
}> = [
  { id: 'multiple_choice', label: 'Multiple Choice' },
  { id: 'fill_blank', label: 'Fill in the Blank' },
  { id: 'true_false', label: 'True / False' },
  { id: 'sentence_correction', label: 'Sentence Correction' },
  { id: 'vocabulary', label: 'Vocabulary Check' },
  { id: 'grammar', label: 'Grammar Focus' },
];

const QUIZ_SIZE_PRESETS = [5, 10, 15, 25, 50, 100];

const SAFE_QUIZ_TOPICS = Array.isArray(QUIZ_TOPICS)
  ? QUIZ_TOPICS.map((item, index) => ({
      id:
        item &&
        typeof item === 'object' &&
        'id' in item
          ? String((item as { id?: unknown }).id ?? index)
          : `topic-${index}`,
      label: safeQuizText(item) || `Topic ${index + 1}`,
    }))
  : [];

export function QuizView({
  nativeLang,
  targetLang,
  level,
  settings,
  savedQuizzes,
  quizResults,
  quizQuestionHistory,
  onSaveQuiz,
  onDeleteSavedQuiz,
  onRecordQuizResult,
  onRecordQuizQuestions,
  onUpdateSettings,
  onUpdateLevel,
  onOpenNativePicker,
  onOpenTargetPicker,
  onNavigate,
}: QuizViewProps) {
  const [subTab, setSubTab] = useState<'runner' | 'saved'>('runner');

  const [topic, setTopic] = useState<string>(
    () => SAFE_QUIZ_TOPICS[0]?.label || 'General English'
  );

  const [customTopic, setCustomTopic] = useState('');
  const [questionCount, setQuestionCount] = useState(10);

  const [selectedTypes, setSelectedTypes] = useState<QuizQuestionType[]>([
    'multiple_choice',
    'fill_blank',
    'true_false',
  ]);

  const [questions, setQuestions] = useState<QuizQuestionItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answersById, setAnswersById] = useState<Record<string, string>>({});
  const [checkedById, setCheckedById] = useState<Record<string, boolean>>({});
  const [draftTextAnswer, setDraftTextAnswer] = useState('');

  const [finishedResult, setFinishedResult] =
    useState<QuizResultRecord | null>(null);

  const [quizSavedFeedback, setQuizSavedFeedback] = useState(false);
  const [loading, setLoading] = useState(false);

  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const tts = useAudioPlaybackTts();

  const effectiveLevel = resolveLearningDifficulty(level, settings);

  const explanationLangCode = resolveExplanationLangCode(
    nativeLang.code,
    settings
  );

  const explanationLang =
    getLanguageByCode(explanationLangCode) || nativeLang;

  const effectiveTopic = customTopic.trim() || topic;

  const activeVoice = getVoiceProfileByIdOrName(
    settings.voiceId,
    settings.voiceName
  );

  const speechRate = clampSpeechRate(settings.speechRate, 1.0);

  const toggleQuestionType = (questionType: QuizQuestionType) => {
    setSelectedTypes((previous) => {
      if (previous.includes(questionType)) {
        return previous.length > 1
          ? previous.filter((item) => item !== questionType)
          : previous;
      }

      return [...previous, questionType];
    });
  };

  const handleStopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setBatchProgress(null);
  };

  const fetchQuizBatchWithRetry = async (
    payload: Parameters<typeof fetchQuizQuestions>[0],
    signal: AbortSignal
  ) => {
    const maxAttempts = 3;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      if (signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      try {
        return await fetchQuizQuestions(payload, signal);
      } catch (err) {
        lastError = err;

        if (
          err instanceof DOMException &&
          err.name === 'AbortError'
        ) {
          throw err;
        }

        const status =
          err instanceof ApiClientError ? err.status : 0;

        const code =
          err instanceof ApiClientError ? err.code || '' : '';

        const isRetryable =
          status === 0 ||
          status === 429 ||
          status >= 500 ||
          code === 'EMPTY_QUIZ_RESPONSE' ||
          code === 'RATE_LIMITED' ||
          code === 'PROVIDER_UNAVAILABLE' ||
          code === 'NETWORK_ERROR' ||
          (err instanceof DOMException &&
            err.name === 'TimeoutError');

        if (!isRetryable || attempt === maxAttempts) {
          throw err;
        }

        await new Promise<void>((resolve, reject) => {
          const timer = globalThis.setTimeout(
            resolve,
            600 * attempt
          );

          const onAbort = () => {
            globalThis.clearTimeout(timer);
            reject(new DOMException('Aborted', 'AbortError'));
          };

          signal.addEventListener('abort', onAbort, {
            once: true,
          });
        });
      }
    }

    throw lastError;
  };

  const handleGenerateQuiz = async () => {
    abortRef.current?.abort();

    const controller = new AbortController();
    abortRef.current = controller;

    const safeTotal = Math.max(
      1,
      Math.min(
        MAX_QUIZ_TOTAL_COUNT,
        Math.round(questionCount || 10)
      )
    );

    const effectiveBatchCap = Math.min(
      10,
      MAX_QUIZ_BATCH_SIZE
    );

    const batches = planBatchSizes(
      safeTotal,
      effectiveBatchCap,
      MAX_QUIZ_TOTAL_COUNT
    );

    const priorLangHistory = quizQuestionHistory.filter(
      (entry) =>
        entry.targetLangCode.toLowerCase() ===
        targetLang.code.toLowerCase()
    );

    const sameTopicHistory = priorLangHistory.filter(
      (entry) =>
        safeQuizText(entry.topic).toLowerCase() ===
        effectiveTopic.toLowerCase()
    );

    const otherTopicHistory = priorLangHistory.filter(
      (entry) =>
        safeQuizText(entry.topic).toLowerCase() !==
        effectiveTopic.toLowerCase()
    );

    const seenFingerprints = new Set<string>(
      priorLangHistory.map(
        (entry) =>
          entry.fingerprint ||
          normalizeQuizQuestionFingerprint(entry.questionText)
      )
    );

    const excludePrompts: string[] = [
      ...sameTopicHistory
        .slice(-55)
        .map((entry) => safeQuizText(entry.questionText)),
      ...otherTopicHistory
        .slice(-20)
        .map((entry) => safeQuizText(entry.questionText)),
    ].filter(Boolean).slice(-75);

    const sessionNonce = `qz_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;

    setLoading(true);
    setError(null);
    setErrorCode(null);
    setFinishedResult(null);
    setAnswersById({});
    setCheckedById({});
    setDraftTextAnswer('');
    setCurrentIndex(0);
    setQuizSavedFeedback(false);
    setBatchProgress({
      done: 0,
      total: safeTotal,
    });

    const allItems: QuizQuestionItem[] = [];
    const newHistoryEntries: QuizQuestionHistoryEntry[] = [];

    setQuestions([]);

    const pushUniqueBatch = (
      rawList: Array<Omit<QuizQuestionItem, 'id'>>
    ) => {
      const mapped: QuizQuestionItem[] = rawList.map(
        (item, index) => ({
          ...item,

          id: `qq_${Date.now()}_${allItems.length + index + 1}`,

          question: safeQuizText(item.question),

          nativeTranslation: safeQuizText(
            item.nativeTranslation
          ),

          correctAnswer: safeQuizText(item.correctAnswer),

          explanation: safeQuizText(item.explanation),

          explanationTranslation: safeQuizText(
            item.explanationTranslation
          ),

          options: Array.isArray(item.options)
            ? item.options
                .map((option) => safeQuizText(option))
                .filter(Boolean)
            : [],

          difficulty: effectiveLevel,
          topic: effectiveTopic,
        })
      );

      const validQuestions = mapped.filter(
        (item) =>
          item.question.length > 0 &&
          item.correctAnswer.length > 0
      );

      const { unique } = filterNonRepeatingQuizQuestions(
        validQuestions,
        seenFingerprints
      );

      for (const question of unique) {
        if (allItems.length >= safeTotal) break;

        allItems.push(question);
        excludePrompts.push(question.question);

        newHistoryEntries.push({
          fingerprint: normalizeQuizQuestionFingerprint(
            question.question
          ),
          questionText: question.question,
          topic: effectiveTopic,
          difficulty: effectiveLevel,
          targetLangCode: targetLang.code,
          generatedAt: new Date().toISOString(),
          quizSessionId: sessionNonce,
        });
      }

      setQuestions([...allItems]);

      setBatchProgress({
        done: allItems.length,
        total: safeTotal,
      });
    };

    try {
      for (
        let batchIndex = 0;
        batchIndex < batches.length;
        batchIndex += 1
      ) {
        if (
          controller.signal.aborted ||
          allItems.length >= safeTotal
        ) {
          break;
        }

        const batchSize = batches[batchIndex];

        const response = await fetchQuizBatchWithRetry(
          {
            targetLang: targetLang.name,
            nativeLang: explanationLang.name,
            level: effectiveLevel,
            topic: effectiveTopic,
            count: batchSize,
            questionTypes: selectedTypes,
            includeTranslation: settings.showTranslations,
            excludeQuestions: excludePrompts.slice(-75),
            sessionNonce: `${sessionNonce}_b${batchIndex}`,
          },
          controller.signal
        );

        const rawList = Array.isArray(response.questions)
          ? response.questions
          : [];

        pushUniqueBatch(rawList);

        if (rawList.length === 0) break;
      }

      // Fetch replacement questions if duplicate filtering
      // leaves fewer questions than the requested total.
      let replacementTries = 0;

      while (
        allItems.length < safeTotal &&
        replacementTries < 2 &&
        !controller.signal.aborted
      ) {
        replacementTries += 1;

        const deficit = Math.min(
          effectiveBatchCap,
          safeTotal - allItems.length
        );

        const response = await fetchQuizBatchWithRetry(
          {
            targetLang: targetLang.name,
            nativeLang: explanationLang.name,
            level: effectiveLevel,
            topic: effectiveTopic,
            count: deficit,
            questionTypes: selectedTypes,
            includeTranslation: settings.showTranslations,
            excludeQuestions: excludePrompts.slice(-75),
            sessionNonce: `${sessionNonce}_r${replacementTries}`,
          },
          controller.signal
        );

        const rawList = Array.isArray(response.questions)
          ? response.questions
          : [];

        const previousCount = allItems.length;

        pushUniqueBatch(rawList);

        if (
          rawList.length === 0 ||
          allItems.length === previousCount
        ) {
          break;
        }
      }

      if (newHistoryEntries.length > 0) {
        onRecordQuizQuestions(newHistoryEntries);
      }

      if (
        allItems.length === 0 &&
        !controller.signal.aborted
      ) {
        setErrorCode('EMPTY_QUIZ_RESPONSE');

        setError(
          'Could not generate valid unique quiz questions for this topic right now. Please try again or adjust the topic/difficulty.'
        );
      } else if (!controller.signal.aborted) {
        setSubTab('runner');
      }
    } catch (err) {
      if (newHistoryEntries.length > 0) {
        onRecordQuizQuestions(newHistoryEntries);
      }

      if (
        !(
          err instanceof DOMException &&
          err.name === 'AbortError'
        )
      ) {
        setErrorCode(
          err instanceof ApiClientError
            ? err.code || String(err.status)
            : null
        );

        setError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Unable to generate quiz questions right now. Please try again.'
        );
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
        setBatchProgress(null);
      }
    }
  };

  const activeQuestion = questions[currentIndex] || null;

  const activeAnswer = activeQuestion
    ? answersById[activeQuestion.id] || ''
    : '';

  const isChecked = activeQuestion
    ? Boolean(checkedById[activeQuestion.id])
    : false;

  const isCurrentCorrect = useMemo(() => {
    if (!activeQuestion || !isChecked) return false;

    return evaluateQuizAnswer(
      activeQuestion,
      activeAnswer
    );
  }, [activeAnswer, activeQuestion, isChecked]);

  const speakQuestionAloud = (text: string) => {
    if (tts.isSpeaking || tts.isBuffering) {
      tts.stop();
      return;
    }

    tts.unlock();

    void tts.speak({
      text: safeQuizText(text),
      bcp47: targetLang.bcp47,
      targetLangName: targetLang.name,
      engine: settings.ttsEngine,
      voice: activeVoice.geminiVoice,
      voiceId: activeVoice.id,
      pace: settings.pace,
      speechRate: settings.speechRate,
      speechPitch: settings.speechPitch,
      allowBrowserFallback: true,
    });
  };

  const handleSelectOption = (option: string) => {
    if (!activeQuestion || isChecked) return;

    setAnswersById((previous) => ({
      ...previous,
      [activeQuestion.id]: option,
    }));

    setCheckedById((previous) => ({
      ...previous,
      [activeQuestion.id]: true,
    }));
  };

  const handleCheckTextAnswer = (event: FormEvent) => {
    event.preventDefault();

    if (
      !activeQuestion ||
      isChecked ||
      !draftTextAnswer.trim()
    ) {
      return;
    }

    setAnswersById((previous) => ({
      ...previous,
      [activeQuestion.id]: draftTextAnswer.trim(),
    }));

    setCheckedById((previous) => ({
      ...previous,
      [activeQuestion.id]: true,
    }));
  };

  const handleNextOrFinish = () => {
    tts.stop();

    if (currentIndex + 1 < questions.length) {
      const nextIndex = currentIndex + 1;

      setCurrentIndex(nextIndex);

      const nextQuestion = questions[nextIndex];

      setDraftTextAnswer(
        nextQuestion
          ? answersById[nextQuestion.id] || ''
          : ''
      );
    } else if (questions.length > 0) {
      const summary = computeQuizResultSummary(
        questions,
        answersById,
        {
          topic: effectiveTopic,
          difficulty: effectiveLevel,
          targetLangCode: targetLang.code,
        }
      );

      setFinishedResult(summary);
      onRecordQuizResult(summary);
    }
  };

  const handleRetryCurrentQuiz = () => {
    tts.stop();
    setAnswersById({});
    setCheckedById({});
    setDraftTextAnswer('');
    setCurrentIndex(0);
    setFinishedResult(null);
    setQuizSavedFeedback(false);
  };

  const handleSaveCurrentQuiz = () => {
    if (questions.length === 0) return;

    const saved: SavedQuizItem = {
      id: `sq_${Date.now()}`,
      title: `${effectiveTopic} (${effectiveLevel})`,
      topic: effectiveTopic,
      difficulty: effectiveLevel,
      targetLangCode: targetLang.code,
      nativeLangCode: explanationLang.code,
      questionTypes: selectedTypes,
      questions,
      savedAt: new Date().toISOString(),
      favorite: true,
    };

    onSaveQuiz(saved);
    setQuizSavedFeedback(true);
  };

  const handleLoadSavedQuiz = (item: SavedQuizItem) => {
    tts.stop();

    const safeQuestions = Array.isArray(item.questions)
      ? item.questions.map((question, index) => ({
          ...question,
          id: safeQuizText(question.id) || `saved_${index}`,
          question: safeQuizText(question.question),
          nativeTranslation: safeQuizText(
            question.nativeTranslation
          ),
          correctAnswer: safeQuizText(
            question.correctAnswer
          ),
          explanation: safeQuizText(question.explanation),
          explanationTranslation: safeQuizText(
            question.explanationTranslation
          ),
          options: Array.isArray(question.options)
            ? question.options
                .map((option) => safeQuizText(option))
                .filter(Boolean)
            : [],
        }))
      : [];

    setQuestions(safeQuestions);
    setCustomTopic(safeQuizText(item.topic));
    setAnswersById({});
    setCheckedById({});
    setDraftTextAnswer('');
    setCurrentIndex(0);
    setFinishedResult(null);
    setQuizSavedFeedback(false);
    setSubTab('runner');
  };

  return (
    <div
      data-testid="quiz-page"
      className="mx-auto max-w-6xl space-y-5 pb-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Interactive Quiz Studio
          </h1>

          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            AI-generated quizzes for {targetLang.name} ({effectiveLevel}) with voice read-aloud,
            instant explanations, saved sets, and score tracking.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-900"
          role="tablist"
          aria-label="Quiz sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'runner'}
            onClick={() => setSubTab('runner')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              subTab === 'runner'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Quiz Builder &amp; Runner
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'saved'}
            onClick={() => setSubTab('saved')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              subTab === 'saved'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Saved Quizzes ({savedQuizzes.length}) &amp; Scores ({quizResults.length})
          </button>
        </div>
      </div>

      <SharedLearningSettingsBar
        nativeLang={nativeLang}
        targetLang={targetLang}
        level={level}
        settings={settings}
        onOpenNativePicker={onOpenNativePicker}
        onOpenTargetPicker={onOpenTargetPicker}
        onUpdateSettings={onUpdateSettings}
        onUpdateLevel={onUpdateLevel}
      />

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>

          <div className="flex items-center gap-2">
            {onNavigate &&
              (errorCode === 'AUTH_REQUIRED' ||
                errorCode === '401') && (
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                >
                  Sign in
                </button>
              )}

            {!loading &&
              errorCode !== 'AUTH_REQUIRED' &&
              errorCode !== '401' && (
                <button
                  type="button"
                  onClick={() => void handleGenerateQuiz()}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-900 dark:bg-red-700 dark:hover:bg-red-600"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              )}
          </div>
        </div>
      )}

      {subTab === 'runner' && (
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="space-y-1">
                <label
                  htmlFor="quiz-topic-select"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Preset Quiz Topic
                </label>

                <select
                  id="quiz-topic-select"
                  value={topic}
                  onChange={(event) => {
                    setTopic(event.target.value);
                    setCustomTopic('');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {SAFE_QUIZ_TOPICS.map((item) => (
                    <option
                      key={item.id}
                      value={item.label}
                    >
                      {item.label}
                    </option>
                  ))}

                  {SAFE_QUIZ_TOPICS.length === 0 && (
                    <option value="General English">
                      General English
                    </option>
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="quiz-custom-topic"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Or Custom Topic
                </label>

                <input
                  id="quiz-custom-topic"
                  type="text"
                  value={customTopic}
                  onChange={(event) =>
                    setCustomTopic(event.target.value)
                  }
                  placeholder="e.g. Conditionals, Idioms..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="quiz-voice-select"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Tutor Read-Aloud Voice
                </label>

                <select
                  id="quiz-voice-select"
                  value={activeVoice.id}
                  onChange={(event) => {
                    tts.stop();

                    const picked = getVoiceProfileByIdOrName(
                      event.target.value
                    );

                    onUpdateSettings({
                      voiceId: picked.id,
                      voiceName: picked.geminiVoice,
                    });
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {TUTOR_VOICE_PROFILES.map((voice) => (
                    <option
                      key={voice.id}
                      value={voice.id}
                    >
                      {voice.displayName} ({voice.gender === 'female' ? 'Female' : 'Male'}) · {voice.accentLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="quiz-count-input"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Questions (1–100)
                </label>

                <input
                  id="quiz-count-input"
                  type="number"
                  min={1}
                  max={100}
                  value={questionCount}
                  onChange={(event) =>
                    setQuestionCount(
                      Math.max(
                        1,
                        Math.min(
                          100,
                          Number(event.target.value) || 5
                        )
                      )
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Question types:
              </span>

              {QUESTION_TYPE_OPTIONS.map((questionType) => {
                const active = selectedTypes.includes(
                  questionType.id
                );

                return (
                  <button
                    key={questionType.id}
                    type="button"
                    onClick={() =>
                      toggleQuestionType(questionType.id)
                    }
                    aria-pressed={active}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {questionType.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sizes:
                </span>

                {QUIZ_SIZE_PRESETS.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setQuestionCount(size)}
                    className={`rounded-lg border px-2 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                      questionCount === size
                        ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {size}
                  </button>
                ))}

                <label className="ml-2 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span>Speed</span>

                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.05}
                    value={speechRate}
                    onChange={(event) =>
                      onUpdateSettings({
                        speechRate: parseFloat(
                          event.target.value
                        ),
                      })
                    }
                    className="studio-slider w-20"
                  />

                  <span className="font-mono tabular-nums">
                    {speechRate.toFixed(2)}x
                  </span>
                </label>
              </div>

              {loading ? (
                <button
                  type="button"
                  onClick={handleStopGeneration}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-red-800"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>
                    Stop ({batchProgress?.done ?? 0}/
                    {batchProgress?.total ?? questionCount})
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleGenerateQuiz()}
                  disabled={selectedTypes.length === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>
                    Generate {questionCount}-question quiz
                  </span>
                </button>
              )}
            </div>
          </section>

          {loading && questions.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white py-16 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />

              <span>
                Creating {questionCount} {effectiveLevel} questions on {effectiveTopic}...
              </span>
            </div>
          ) : finishedResult ? (
            <section
              data-testid="quiz-summary-card"
              className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-slate-200 bg-white p-7 text-center dark:border-slate-800 dark:bg-[#111827]"
            >
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                Quiz Complete · {finishedResult.topic} · {finishedResult.difficulty}
              </p>

              <h2 className="font-display text-4xl font-bold text-slate-900 tabular-nums dark:text-white">
                {finishedResult.percentage}%
              </h2>

              <p className="text-sm text-slate-600 tabular-nums dark:text-slate-300">
                {finishedResult.correctCount} correct out of {finishedResult.totalQuestions} questions ({finishedResult.incorrectCount} missed)
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleRetryCurrentQuiz}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Retry Quiz</span>
                </button>

                <button
                  type="button"
                  disabled={quizSavedFeedback}
                  onClick={handleSaveCurrentQuiz}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 disabled:opacity-60 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200"
                >
                  {quizSavedFeedback ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5" />
                  )}

                  <span>
                    {quizSavedFeedback
                      ? 'Saved to Favorites'
                      : 'Save Quiz'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleGenerateQuiz()}
                  className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                >
                  Generate New Quiz
                </button>
              </div>
            </section>
          ) : activeQuestion ? (
            <section
              data-testid="quiz-question-card"
              className="mx-auto max-w-3xl space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs text-slate-500 tabular-nums dark:border-slate-800 dark:text-slate-400">
                <span>
                  Question {currentIndex + 1} of {questions.length} ·{' '}
                  <span className="capitalize">
                    {safeQuizText(activeQuestion.type).replace('_', ' ')}
                  </span>
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      speakQuestionAloud(activeQuestion.question)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {tts.isSpeaking || tts.isBuffering ? (
                      <Square className="h-3 w-3 fill-current" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}

                    <span>
                      {tts.isSpeaking ? 'Stop Audio' : 'Read Aloud'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={quizSavedFeedback}
                    onClick={handleSaveCurrentQuiz}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                  >
                    {quizSavedFeedback ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <BookmarkPlus className="h-3.5 w-3.5" />
                    )}

                    <span>
                      {quizSavedFeedback ? 'Saved' : 'Save Set'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <h2
                  dir={targetLang.dir}
                  className="font-display text-xl font-semibold text-slate-900 dark:text-white"
                >
                  {safeQuizText(activeQuestion.question)}
                </h2>

                {settings.showTranslations &&
                  activeQuestion.nativeTranslation && (
                    <p
                      dir={explanationLang.dir}
                      className="text-xs text-slate-500 dark:text-slate-400"
                    >
                      {safeQuizText(
                        activeQuestion.nativeTranslation
                      )}
                    </p>
                  )}
              </div>

              {activeQuestion.options &&
              activeQuestion.options.length > 0 ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {activeQuestion.options.map(
                    (option, index) => {
                      const optionText = safeQuizText(option);

                      const picked = activeAnswer === optionText;

                      const rightOption =
                        optionText.trim().toLowerCase() ===
                        safeQuizText(
                          activeQuestion.correctAnswer
                        ).trim().toLowerCase();

                      let className =
                        'border-slate-200 bg-white text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

                      if (isChecked) {
                        if (rightOption) {
                          className =
                            'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-200';
                        } else if (picked) {
                          className =
                            'border-red-400 bg-red-50 text-red-900 dark:border-red-700 dark:bg-red-950/40 dark:text-red-200';
                        } else {
                          className =
                            'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-500';
                        }
                      }

                      return (
                        <button
                          key={`${index}-${optionText}`}
                          type="button"
                          disabled={isChecked}
                          onClick={() =>
                            handleSelectOption(optionText)
                          }
                          dir={targetLang.dir}
                          className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${className}`}
                        >
                          {optionText}
                        </button>
                      );
                    }
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleCheckTextAnswer}
                  className="flex flex-wrap gap-2"
                >
                  <input
                    type="text"
                    disabled={isChecked}
                    value={
                      isChecked
                        ? activeAnswer
                        : draftTextAnswer
                    }
                    onChange={(event) =>
                      setDraftTextAnswer(event.target.value)
                    }
                    placeholder="Type your answer..."
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />

                  {!isChecked && (
                    <button
                      type="submit"
                      disabled={!draftTextAnswer.trim()}
                      className="rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-45"
                    >
                      Check Answer
                    </button>
                  )}
                </form>
              )}

              {isChecked && (
                <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div
                    className={`flex items-start gap-2.5 text-xs ${
                      isCurrentCorrect
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : 'text-red-800 dark:text-red-300'
                    }`}
                  >
                    {isCurrentCorrect ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}

                    <div className="space-y-1">
                      <p className="font-semibold">
                        {isCurrentCorrect
                          ? 'Correct!'
                          : `Correct answer: ${safeQuizText(
                              activeQuestion.correctAnswer
                            )}`}
                      </p>

                      <p
                        dir={explanationLang.dir}
                        className="text-slate-700 dark:text-slate-300"
                      >
                        {safeQuizText(
                          activeQuestion.explanation
                        )}
                      </p>

                      {settings.showTranslations &&
                        activeQuestion.explanationTranslation && (
                          <p
                            dir={explanationLang.dir}
                            className="text-slate-500 dark:text-slate-400"
                          >
                            {safeQuizText(
                              activeQuestion.explanationTranslation
                            )}
                          </p>
                        )}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleNextOrFinish}
                      className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                    >
                      {currentIndex + 1 < questions.length
                        ? 'Next Question'
                        : 'View Final Results'}
                    </button>
                  </div>
                </div>
              )}
            </section>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-[#111827]">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Ready for a custom {targetLang.name} quiz
              </p>

              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Pick a topic, select question types and difficulty above, then click Generate to start an interactive voice-supported quiz.
              </p>
            </div>
          )}
        </div>
      )}

      {subTab === 'saved' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Saved Quizzes ({savedQuizzes.length})
            </h2>

            {savedQuizzes.length === 0 ? (
              <p className="py-6 text-xs text-slate-500 dark:text-slate-400">
                No saved quizzes yet. Generate a quiz and click Save Set to keep it for quick revision.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {savedQuizzes.map((savedQuiz) => (
                  <div
                    key={savedQuiz.id}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">
                        {safeQuizText(savedQuiz.title)}
                      </p>

                      <p className="text-slate-500 tabular-nums dark:text-slate-400">
                        {savedQuiz.questions.length} questions ·{' '}
                        {new Date(
                          savedQuiz.savedAt
                        ).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleLoadSavedQuiz(savedQuiz)
                        }
                        className="rounded-lg bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800"
                      >
                        Practice
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onDeleteSavedQuiz(savedQuiz.id)
                        }
                        aria-label={`Delete saved quiz ${safeQuizText(
                          savedQuiz.title
                        )}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Past Quiz Results ({quizResults.length})
            </h2>

            {quizResults.length === 0 ? (
              <p className="py-6 text-xs text-slate-500 dark:text-slate-400">
                Completed quizzes and accuracy scores will appear here automatically.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {quizResults.slice(0, 20).map((result) => (
                  <div
                    key={result.id}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {safeQuizText(result.topic)}
                      </p>

                      <p className="text-slate-500 tabular-nums dark:text-slate-400">
                        {safeQuizText(result.difficulty)} ·{' '}
                        {result.correctCount}/{result.totalQuestions} correct ·{' '}
                        {new Date(
                          result.completedAt
                        ).toLocaleDateString()}
                      </p>
                    </div>

                    <span className="font-mono text-sm font-bold text-blue-700 tabular-nums dark:text-blue-400">
                      {result.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <AdBanner placement="quiz-footer" />
    </div>
  );
}
