import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { getLanguageByCode } from '../data/languages';
import { GRAMMAR_TOPICS } from '../data/scenarios';
import { ApiClientError, fetchGrammarLesson, type GrammarLessonResponse } from '../services/apiClient';
import { useAudioPlaybackTts } from '../hooks/useAudioPlaybackTts';
import { LruTtlCache } from '../utils/lruCache';
import { resolveExplanationLangCode, resolveLearningDifficulty } from '../utils/learningUtils';
import { SharedLearningSettingsBar } from './SharedLearningSettingsBar';
import type { LanguageConfig, NavView, ProficiencyLevel, VoiceSettings } from '../types';

interface GrammarViewProps {
  nativeLang: LanguageConfig;
  targetLang: LanguageConfig;
  level: ProficiencyLevel;
  settings: VoiceSettings;
  completedTopicIds: string[];
  onCompleteExercise: (topicId: string) => void;
  onUpdateSettings?: (patch: Partial<VoiceSettings>) => void;
  onUpdateLevel?: (level: ProficiencyLevel) => void;
  onOpenNativePicker?: () => void;
  onOpenTargetPicker?: () => void;
  onNavigate?: (view: NavView) => void;
}

const lessonCache = new LruTtlCache<GrammarLessonResponse>(32, 30 * 60 * 1000);

// Protect the page from incomplete API responses or stale cached data.
const SAFE_GRAMMAR_TOPICS = Array.isArray(GRAMMAR_TOPICS)
  ? GRAMMAR_TOPICS.filter((topic) => topic && typeof topic.id === 'string' && typeof topic.name === 'string')
  : [];

function normalizeGrammarLesson(value: unknown): GrammarLessonResponse | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<GrammarLessonResponse>;
  const asText = (item: unknown, fallback = '') =>
    typeof item === 'string' ? item : fallback;

  return {
    title: asText(raw.title, 'Grammar lesson'),
    overview: asText(raw.overview),
    coreFormula: asText(raw.coreFormula),
    rules: Array.isArray(raw.rules) ? raw.rules.filter(Boolean) : [],
    practicalExamples: Array.isArray(raw.practicalExamples) ? raw.practicalExamples.filter(Boolean) : [],
    aiExamples: Array.isArray(raw.aiExamples) ? raw.aiExamples.filter(Boolean) : [],
    commonMistakes: Array.isArray(raw.commonMistakes) ? raw.commonMistakes.filter(Boolean) : [],
    exercises: Array.isArray(raw.exercises)
      ? raw.exercises.filter((exercise) => exercise && Array.isArray(exercise.options))
          .map((exercise) => ({ ...exercise, options: exercise.options.filter((option) => typeof option === 'string') }))
      : [],
  };
}

const DEFAULT_GRAMMAR_TOPIC = {
  id: 'sentence-order',
  name: 'Core Sentence Structure',
  summary: 'Learn clear sentence patterns with practical examples and exercises.',
};
const GRAMMAR_TOPIC_LIST = SAFE_GRAMMAR_TOPICS.length > 0 ? SAFE_GRAMMAR_TOPICS : [DEFAULT_GRAMMAR_TOPIC];

export function GrammarView({
  nativeLang,
  targetLang,
  level,
  settings,
  completedTopicIds,
  onCompleteExercise,
  onUpdateSettings,
  onUpdateLevel,
  onOpenNativePicker,
  onOpenTargetPicker,
  onNavigate,
}: GrammarViewProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string>(GRAMMAR_TOPIC_LIST[0].id);
  const [customTopic, setCustomTopic] = useState('');
  const effectiveLevel = resolveLearningDifficulty(level, settings);
  const explanationLangCode = resolveExplanationLangCode(nativeLang.code, settings);
  const explanationLang = getLanguageByCode(explanationLangCode) || nativeLang;
  const includeTranslation = settings.showTranslations;

  const initialCacheKey = `${targetLang.code}|${explanationLang.code}|${effectiveLevel}|${includeTranslation ? 1 : 0}|${GRAMMAR_TOPIC_LIST[0].id}`;
  const [lesson, setLesson] = useState<GrammarLessonResponse | null>(
    () => normalizeGrammarLesson(lessonCache.get(initialCacheKey))
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const tts = useAudioPlaybackTts();

  const currentTopic =
    GRAMMAR_TOPIC_LIST.find((t) => t.id === selectedTopicId) ?? {
      id: selectedTopicId,
      name: customTopic.trim() || selectedTopicId,
      summary: 'Custom AI-tailored grammar study module with rules, real-life examples, and exercises.',
    };

  const loadLesson = async (topicId: string, topicName: string, bypassCache = false) => {
    setSelectedTopicId(topicId);
    setError(null);
    setErrorCode(null);
    setAnswers({});

    const cacheKey = `${targetLang.code}|${explanationLang.code}|${effectiveLevel}|${includeTranslation ? 1 : 0}|${topicName.toLowerCase()}`;
    if (!bypassCache) {
      const cached = lessonCache.get(cacheKey);
      if (cached) {
        setLesson(cached);
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    try {
      const response = await fetchGrammarLesson({
        topic: topicName,
        targetLang: targetLang.name,
        nativeLang: nativeLang.name,
        explanationLang: explanationLang.name,
        level: effectiveLevel,
        includeTranslation,
      });
      lessonCache.set(cacheKey, data);
      setLesson(data);
    } catch (err) {
      setErrorCode(err instanceof ApiClientError ? err.code || String(err.status) : null);
      setError(err instanceof Error ? err.message : 'Unable to generate grammar lesson.');
    } finally {
      setLoading(false);
    }
  };

  const handleCustomTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customTopic.trim();
    if (!clean) return;
    void loadLesson(`custom:${clean.toLowerCase()}`, clean, false);
  };

  const handleSelectOption = (exIdx: number, optIdx: number) => {
    if (answers[exIdx] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [exIdx]: optIdx }));
    onCompleteExercise(selectedTopicId);
  };

  const speakExample = (text: string) => {
    tts.unlock();
    void tts.speak({
      text,
      bcp47: targetLang.bcp47,
      targetLangName: targetLang.name,
      engine: settings.ttsEngine,
      voice: settings.voiceName,
      voiceId: settings.voiceId,
      pace: settings.pace,
      speechRate: settings.speechRate,
      speechPitch: settings.speechPitch,
      allowBrowserFallback: true,
    });
  };

  const completedSet = useMemo(() => new Set(Array.isArray(completedTopicIds) ? completedTopicIds : []), [completedTopicIds]);

  return (
    <div data-testid="grammar-studio-page" className="mx-auto max-w-6xl space-y-5 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Grammar Studio
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            15 structured grammar modules plus custom topics for {targetLang.name}, explained in{' '}
            {explanationLang.name} ({effectiveLevel}).
          </p>
        </div>

        <form onSubmit={handleCustomTopicSubmit} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={customTopic}
            onChange={(e) => setCustomTopic(e.target.value)}
            placeholder="Custom grammar topic (e.g. Phrasal Verbs)..."
            aria-label="Custom grammar topic"
            className="w-60 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={!customTopic.trim() || loading}
            className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-slate-800 disabled:opacity-45 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Study topic
          </button>
        </form>
      </div>

      {onUpdateSettings && onOpenNativePicker && onOpenTargetPicker && (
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
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* All 15 Grammar Topics Index */}
        <aside
          aria-label="Grammar topics"
          className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]"
        >
          {GRAMMAR_TOPIC_LIST.map((topic, idx) => {
            const active = topic.id === selectedTopicId;
            const done = completedSet.has(topic.id);
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => void loadLesson(topic.id, topic.name)}
                className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors ${
                  active
                    ? 'bg-blue-50/80 dark:bg-blue-950/40'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0">
                  <p
                    className={`text-sm font-semibold ${
                      active
                        ? 'text-blue-900 dark:text-blue-200'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}. {topic.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {topic.summary}
                  </p>
                </div>
                {done && (
                  <CheckCircle2
                    aria-label="Practiced"
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  />
                )}
              </button>
            );
          })}
        </aside>

        {/* Active Lesson Panel */}
        <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-[#111827]">
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              {onNavigate && (errorCode === 'AUTH_REQUIRED' || errorCode === '401') && (
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                >
                  Sign in
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              <span>
                Generating {targetLang.name} lesson on {currentTopic.name} in {explanationLang.name}...
              </span>
            </div>
          ) : !lesson ? (
            <div className="space-y-4 py-12 text-center">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                {currentTopic.name}
              </h2>
              <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {currentTopic.summary} Generate a tailored lesson for {targetLang.name} explained in{' '}
                {explanationLang.name} with sentence formulas, practical real-life examples,
                AI-generated examples, common mistakes, and interactive exercises.
              </p>
              <button
                type="button"
                onClick={() => void loadLesson(currentTopic.id, currentTopic.name)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Generate {currentTopic.name} lesson
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-2 border-b border-slate-200 pb-5 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {targetLang.name} · {effectiveLevel} · Explained in {explanationLang.name}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadLesson(currentTopic.id, currentTopic.name, true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Refresh AI examples</span>
                  </button>
                </div>
                <h2
                  dir={explanationLang.dir}
                  className="font-display text-2xl font-semibold text-slate-900 dark:text-white"
                >
                  {lesson.title}
                </h2>
                <p
                  dir={explanationLang.dir}
                  className="text-sm leading-relaxed text-slate-600 dark:text-slate-300"
                >
                  {lesson.overview}
                </p>
                {lesson.coreFormula && (
                  <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 font-mono text-xs text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/35 dark:text-blue-200">
                    Structure Formula: {lesson.coreFormula}
                  </div>
                )}
              </div>

              {/* Rules & Structures */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Rules &amp; sentence structures
                </h3>
                <div className="space-y-3">
                  {(Array.isArray(lesson.rules) ? lesson.rules : []).map((rule, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      <h4
                        dir={explanationLang.dir}
                        className="text-sm font-semibold text-slate-900 dark:text-white"
                      >
                        {rule.heading}
                      </h4>
                      {rule.structure && (
                        <p className="mt-1 font-mono text-[11px] font-medium text-blue-700 dark:text-blue-400">
                          Structure: {rule.structure}
                        </p>
                      )}
                      <p
                        dir={explanationLang.dir}
                        className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300"
                      >
                        {rule.explanation}
                      </p>
                      <div className="mt-3 flex items-start justify-between gap-3 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                        <div>
                          <p dir={targetLang.dir} className="text-sm font-semibold text-slate-900 dark:text-white">
                            {rule.exampleTarget}
                          </p>
                          {rule.examplePronunciation && (
                            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {rule.examplePronunciation}
                            </p>
                          )}
                          {includeTranslation && rule.exampleNative && (
                            <p dir={explanationLang.dir} className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                              {rule.exampleNative}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => speakExample(rule.exampleTarget)}
                          aria-label={`Listen to example ${i + 1}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>Listen</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Practical Real-Life Examples */}
              {lesson.practicalExamples && lesson.practicalExamples.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Practical real-life examples
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(Array.isArray(lesson.practicalExamples) ? lesson.practicalExamples : []).map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
                      >
                        <div>
                          <p className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
                            {item.context}
                          </p>
                          <p dir={targetLang.dir} className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                            {item.sentence}
                          </p>
                          {includeTranslation && item.translation && (
                            <p dir={explanationLang.dir} className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                              {item.translation}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => speakExample(item.sentence)}
                          className="inline-flex w-fit items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                        >
                          <Volume2 className="h-3 w-3" />
                          <span>Listen</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AI-Generated Extra Examples */}
              {lesson.aiExamples && lesson.aiExamples.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                      <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span>AI-generated study examples</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => void loadLesson(currentTopic.id, currentTopic.name, true)}
                      className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Generate new examples
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {(Array.isArray(lesson.aiExamples) ? lesson.aiExamples : []).map((ex, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-3 p-3.5 text-xs">
                        <div>
                          <p dir={targetLang.dir} className="text-sm font-medium text-slate-900 dark:text-white">
                            {ex.sentence}
                          </p>
                          {includeTranslation && ex.translation && (
                            <p dir={explanationLang.dir} className="mt-0.5 text-slate-600 dark:text-slate-300">
                              {ex.translation}
                            </p>
                          )}
                          {ex.tip && (
                            <p dir={explanationLang.dir} className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              Tip: {ex.tip}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => speakExample(ex.sentence)}
                          aria-label={`Listen to AI example ${idx + 1}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Volume2 className="h-3 w-3" />
                          <span>Listen</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Common Mistakes */}
              {(lesson.commonMistakes?.length ?? 0) > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Common mistakes to watch for
                  </h3>
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {(Array.isArray(lesson.commonMistakes) ? lesson.commonMistakes : []).map((m, i) => (
                      <div key={i} className="space-y-1 p-4 text-xs">
                        <p dir={targetLang.dir} className="text-red-700 line-through dark:text-red-400">
                          {m.incorrect}
                        </p>
                        <p dir={targetLang.dir} className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                          {m.correct}
                        </p>
                        <p dir={explanationLang.dir} className="text-slate-600 dark:text-slate-300">
                          {m.why}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Interactive Exercises */}
              {(lesson.exercises?.length ?? 0) > 0 && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Interactive practice ({Object.keys(answers).length}/{lesson.exercises.length})
                  </h3>
                  <div className="space-y-4">
                    {(Array.isArray(lesson.exercises) ? lesson.exercises : []).map((ex, exIdx) => {
                      const picked = answers[exIdx];
                      const answered = picked !== undefined;
                      const isCorrect = picked === ex.correctIndex;
                      return (
                        <div
                          key={exIdx}
                          className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                        >
                          <p dir={explanationLang.dir} className="text-sm font-medium text-slate-900 dark:text-white">
                            {exIdx + 1}. {ex.prompt}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {(Array.isArray(ex.options) ? ex.options : []).map((opt, optIdx) => {
                              const selected = picked === optIdx;
                              const rightOpt = optIdx === ex.correctIndex;
                              let cls =
                                'border-slate-200 bg-white text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
                              if (answered) {
                                if (rightOpt) {
                                  cls =
                                    'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-200';
                                } else if (selected) {
                                  cls =
                                    'border-red-400 bg-red-50 text-red-900 dark:border-red-700 dark:bg-red-950/40 dark:text-red-200';
                                } else {
                                  cls =
                                    'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-500';
                                }
                              }
                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  disabled={answered}
                                  onClick={() => handleSelectOption(exIdx, optIdx)}
                                  dir={targetLang.dir}
                                  className={`rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${cls}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {answered && (
                            <div
                              dir={explanationLang.dir}
                              className={`flex items-start gap-2 text-xs ${
                                isCorrect
                                  ? 'text-emerald-800 dark:text-emerald-300'
                                  : 'text-red-800 dark:text-red-300'
                              }`}
                            >
                              {isCorrect ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                              ) : (
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                              )}
                              <span>
                                <strong>{isCorrect ? 'Correct.' : 'Not quite.'}</strong>{' '}
                                {ex.explanation}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
