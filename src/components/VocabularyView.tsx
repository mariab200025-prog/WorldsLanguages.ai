import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Download,
  Loader2,
  RefreshCw,
  RotateCw,
  Square,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react';
import { getLanguageByCode } from '../data/languages';
import { VOCAB_CATEGORIES, VOCAB_TOPICS } from '../data/scenarios';
import { ApiClientError, fetchVocabularyPack, type GeneratedVocabWord } from '../services/apiClient';
import { useAudioPlaybackTts } from '../hooks/useAudioPlaybackTts';
import {
  exportVocabItemsToCsv,
  MAX_VOCAB_BATCH_REQUEST_SIZE,
  MAX_VOCAB_TOTAL_COUNT,
  mergeUniqueVocabItems,
  planBatchSizes,
  resolveExplanationLangCode,
  resolveLearningDifficulty,
} from '../utils/learningUtils';
import { SharedLearningSettingsBar } from './SharedLearningSettingsBar';
import type {
  LanguageConfig,
  NavView,
  ProficiencyLevel,
  SavedVocabItem,
  VoiceSettings,
} from '../types';

type VocabTab = 'daily' | 'saved' | 'flashcards' | 'quiz';

interface VocabularyViewProps {
  nativeLang: LanguageConfig;
  targetLang: LanguageConfig;
  level: ProficiencyLevel;
  settings: VoiceSettings;
  savedWords: SavedVocabItem[];
  onSaveFullWord: (word: GeneratedVocabWord, meta?: { topic?: string; category?: string; difficulty?: ProficiencyLevel }) => void;
  onDeleteWord: (id: string) => void;
  onReviewWord: (id: string, outcome: 'again' | 'good' | 'mastered') => void;
  onToggleFavoriteWord?: (id: string) => void;
  onUpdateSettings?: (patch: Partial<VoiceSettings>) => void;
  onUpdateLevel?: (level: ProficiencyLevel) => void;
  onOpenNativePicker?: () => void;
  onOpenTargetPicker?: () => void;
  onNavigate?: (view: NavView) => void;
}

const MASTERY_LABELS = ['New', 'Learning', 'Familiar', 'Mastered'] as const;
const WORD_COUNT_PRESETS = [10, 25, 50, 100, 500, 1000, 5000, 10000];

export function VocabularyView({
  nativeLang,
  targetLang,
  level,
  settings,
  savedWords,
  onSaveFullWord,
  onDeleteWord,
  onReviewWord,
  onToggleFavoriteWord,
  onUpdateSettings,
  onUpdateLevel,
  onOpenNativePicker,
  onOpenTargetPicker,
  onNavigate,
}: VocabularyViewProps) {
  const [tab, setTab] = useState<VocabTab>('daily');
  const [topic, setTopic] = useState<string>(VOCAB_TOPICS[0]);
  const [customTopic, setCustomTopic] = useState('');
  const [category, setCategory] = useState<string>(VOCAB_CATEGORIES[0]);
  const [requestedCount, setRequestedCount] = useState<number>(10);
  const [generated, setGenerated] = useState<GeneratedVocabWord[]>([]);
  const [loading, setLoading] = useState(false);
  const [progressStatus, setProgressStatus] = useState<{ generated: number; target: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  // Flashcards state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Quick Quiz state
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizPicked, setQuizPicked] = useState<string | null>(null);
  const [quizScore, setQuizScore] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const tts = useAudioPlaybackTts();

  const effectiveLevel = resolveLearningDifficulty(level, settings);
  const explanationLangCode = resolveExplanationLangCode(nativeLang.code, settings);
  const explanationLang = getLanguageByCode(explanationLangCode) || nativeLang;
  const includeTranslation = settings.showTranslations;

  const langSaved = useMemo(
    () => savedWords.filter((w) => w.targetLangCode === targetLang.code),
    [savedWords, targetLang.code]
  );

  const savedLookup = useMemo(
    () => new Set(langSaved.map((w) => w.word.toLowerCase())),
    [langSaved]
  );

  const filteredSaved = useMemo(() => {
    const q = search.trim().toLowerCase();
    return langSaved.filter((w) => {
      if (favoritesOnly && !w.favorite) return false;
      if (!q) return true;
      return (
        w.word.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q) ||
        w.pronunciation.toLowerCase().includes(q)
      );
    });
  }, [favoritesOnly, langSaved, search]);

  const effectiveTopic = customTopic.trim() || topic;

  const handleStopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  };

  const handleGeneratePack = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const safeTotal = Math.max(1, Math.min(MAX_VOCAB_TOTAL_COUNT, Math.round(requestedCount || 10)));
    const batches = planBatchSizes(safeTotal, MAX_VOCAB_BATCH_REQUEST_SIZE, MAX_VOCAB_TOTAL_COUNT);

    setLoading(true);
    setError(null);
    setErrorCode(null);
    setProgressStatus({ generated: 0, target: safeTotal });

    let accumulated: GeneratedVocabWord[] = [];
    setGenerated([]);

    try {
      for (const batchSize of batches) {
        if (controller.signal.aborted) break;
        const excludeWords = accumulated.slice(-80).map((w) => w.word);
        const res = await fetchVocabularyPack(
          {
            targetLang: targetLang.name,
            nativeLang: explanationLang.name,
            level: effectiveLevel,
            topic: effectiveTopic,
            count: batchSize,
            category,
            includeTranslation,
            excludeWords,
          },
          controller.signal
        );
        const incoming = Array.isArray(res.words)
          ? res.words.map((item) => ({ ...item, targetLangCode: targetLang.code }))
          : [];
        accumulated = mergeUniqueVocabItems(
          accumulated.map((w) => ({ ...w, targetLangCode: targetLang.code })),
          incoming,
          targetLang.code
        );
        setGenerated(accumulated);
        setProgressStatus({ generated: accumulated.length, target: safeTotal });
        if (incoming.length === 0) break;
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setErrorCode(err instanceof ApiClientError ? err.code || String(err.status) : null);
        setError(err instanceof Error ? err.message : 'Unable to generate vocabulary pack.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setLoading(false);
    }
  };

  const speakWord = (text: string) => {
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

  const handleSaveAllGenerated = () => {
    for (const w of generated) {
      if (!savedLookup.has(w.word.toLowerCase())) {
        onSaveFullWord(w, { topic: effectiveTopic, category, difficulty: effectiveLevel });
      }
    }
  };

  const handleExportCsv = () => {
    const itemsToExport: SavedVocabItem[] =
      langSaved.length > 0
        ? langSaved
        : generated.map((w, idx) => ({
            id: `tmp-${idx}`,
            word: w.word,
            pronunciation: w.pronunciation,
            partOfSpeech: w.partOfSpeech,
            meaning: w.meaning,
            example: w.example,
            exampleTranslation: w.exampleTranslation,
            synonyms: w.synonyms,
            antonyms: w.antonyms,
            targetLangCode: targetLang.code,
            savedAt: new Date().toISOString(),
            reviewCount: 0,
            masteryLevel: 0,
            difficulty: effectiveLevel,
            topic: effectiveTopic,
            category,
          }));
    if (itemsToExport.length === 0) return;
    const csv = exportVocabItemsToCsv(itemsToExport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `worldslanguages-vocab-${targetLang.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = langSaved.length > 0 ? langSaved : generated;
    if (payload.length === 0) return;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `worldslanguages-vocab-${targetLang.code}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Quiz pool combines saved words and generated pack
  const quizPool = useMemo(() => {
    const map = new Map<string, { word: string; meaning: string; pronunciation: string }>();
    for (const w of langSaved) {
      map.set(w.word.toLowerCase(), {
        word: w.word,
        meaning: w.meaning,
        pronunciation: w.pronunciation,
      });
    }
    for (const w of generated) {
      if (!map.has(w.word.toLowerCase())) {
        map.set(w.word.toLowerCase(), {
          word: w.word,
          meaning: w.meaning,
          pronunciation: w.pronunciation,
        });
      }
    }
    return Array.from(map.values());
  }, [langSaved, generated]);

  const currentQuizItem = quizPool.length >= 2 ? quizPool[quizIdx % quizPool.length] : null;
  const quizOptions = useMemo(() => {
    if (!currentQuizItem || quizPool.length < 2) return [];
    const distractors = quizPool
      .filter((x) => x.meaning !== currentQuizItem.meaning)
      .slice(0, 3)
      .map((x) => x.meaning);
    return [currentQuizItem.meaning, ...distractors].sort((a, b) => a.localeCompare(b));
  }, [currentQuizItem, quizPool]);

  const activeCard = langSaved.length > 0 ? langSaved[cardIdx % langSaved.length] : null;

  return (
    <div data-testid="vocabulary-page" className="mx-auto max-w-6xl space-y-5 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Vocabulary Builder
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {targetLang.name} · {effectiveLevel} · {langSaved.length} saved · Up to 10,000 words in
            smart batches
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-900"
            role="tablist"
            aria-label="Vocabulary sections"
          >
            {[
              { id: 'daily' as VocabTab, label: 'Generator' },
              { id: 'saved' as VocabTab, label: `Saved (${langSaved.length})` },
              { id: 'flashcards' as VocabTab, label: 'Flashcards' },
              { id: 'quiz' as VocabTab, label: 'Word Drill' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  tab === t.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={langSaved.length === 0 && generated.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={langSaved.length === 0 && generated.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
        </div>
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

      {/* TAB 1: Generator (up to 10,000 words) */}
      {tab === 'daily' && (
        <div className="space-y-5">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="space-y-1">
                <label htmlFor="vocab-topic-select" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Preset Topic
                </label>
                <select
                  id="vocab-topic-select"
                  value={topic}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    setCustomTopic('');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {VOCAB_TOPICS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="vocab-custom-topic" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Or Custom Topic
                </label>
                <input
                  id="vocab-custom-topic"
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="e.g. Medical Ethics, Space..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="vocab-category-select" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Category
                </label>
                <select
                  id="vocab-category-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {VOCAB_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="vocab-count-input" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Word Quantity (1–10,000)
                </label>
                <input
                  id="vocab-count-input"
                  type="number"
                  min={1}
                  max={10000}
                  value={requestedCount}
                  onChange={(e) =>
                    setRequestedCount(Math.max(1, Math.min(10000, Number(e.target.value) || 1)))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Quick sizes:</span>
                {WORD_COUNT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRequestedCount(preset)}
                    className={`rounded-lg border px-2 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                      requestedCount === preset
                        ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {preset.toLocaleString()}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {generated.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSaveAllGenerated}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    <span>Save all ({generated.length})</span>
                  </button>
                )}

                {loading ? (
                  <button
                    type="button"
                    onClick={handleStopGeneration}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-red-800"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Stop ({progressStatus?.generated ?? 0}/{progressStatus?.target ?? requestedCount})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleGeneratePack()}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Generate {requestedCount.toLocaleString()} words</span>
                  </button>
                )}
              </div>
            </div>

            {progressStatus && (loading || generated.length > 0) && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  <span>
                    {loading ? 'Generating deduplicated vocabulary batches...' : 'Generation ready'}
                  </span>
                  <span>
                    Generated {progressStatus.generated.toLocaleString()} /{' '}
                    {progressStatus.target.toLocaleString()} words
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full bg-blue-600 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((progressStatus.generated / Math.max(1, progressStatus.target)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {generated.length === 0 && !loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-[#111827]">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Build your {targetLang.name} vocabulary pack
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Choose a preset or custom topic, select up to 10,000 words, and study with native
                audio playback, flashcards, favorites, and CSV/JSON export.
              </p>
              <button
                type="button"
                onClick={() => void handleGeneratePack()}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
              >
                Generate {effectiveTopic} pack ({requestedCount.toLocaleString()} words)
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {generated.map((w) => {
                const isSaved = savedLookup.has(w.word.toLowerCase());
                return (
                  <article
                    key={w.word}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 dir={targetLang.dir} className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                            {w.word}
                          </h2>
                          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {w.pronunciation} · {w.partOfSpeech}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakWord(w.word)}
                          aria-label={`Listen to ${w.word}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>

                      <p dir={explanationLang.dir} className="text-sm font-medium text-blue-800 dark:text-blue-300">
                        {w.meaning}
                      </p>

                      <div className="border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                        <p dir={targetLang.dir} className="text-slate-800 dark:text-slate-100">
                          {w.example}
                        </p>
                        {includeTranslation && w.exampleTranslation && (
                          <p dir={explanationLang.dir} className="mt-0.5 text-slate-500 dark:text-slate-400">
                            {w.exampleTranslation}
                          </p>
                        )}
                      </div>

                      {(w.synonyms.length > 0 || w.antonyms.length > 0) && (
                        <div className="space-y-0.5 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {w.synonyms.length > 0 && (
                            <p>
                              Synonyms:{' '}
                              <span dir={targetLang.dir} className="text-slate-700 dark:text-slate-300">
                                {w.synonyms.join(', ')}
                              </span>
                            </p>
                          )}
                          {w.antonyms.length > 0 && (
                            <p>
                              Antonyms:{' '}
                              <span dir={targetLang.dir} className="text-slate-700 dark:text-slate-300">
                                {w.antonyms.join(', ')}
                              </span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isSaved}
                      onClick={() =>
                        onSaveFullWord(w, { topic: effectiveTopic, category, difficulty: effectiveLevel })
                      }
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        isSaved
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isSaved ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                      <span>{isSaved ? 'Saved to flashcards' : 'Save word'}</span>
                    </button>
                  </article>
                );
              })}
              {loading && (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 p-6 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  <span>Loading next batch...</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Saved Words */}
      {tab === 'saved' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search saved ${targetLang.name} words...`}
              aria-label="Search saved vocabulary"
              className="w-full max-w-md rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => setFavoritesOnly((v) => !v)}
              aria-pressed={favoritesOnly}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                favoritesOnly
                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-current' : ''}`} />
              <span>Favorites only</span>
            </button>
          </div>

          {filteredSaved.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-400">
              No saved words match this filter for {targetLang.name} yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
              {filteredSaved.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span dir={targetLang.dir} className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.word}
                      </span>
                      {item.pronunciation && (
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {item.pronunciation}
                        </span>
                      )}
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {MASTERY_LABELS[item.masteryLevel]}
                      </span>
                      {item.topic && (
                        <>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">{item.topic}</span>
                        </>
                      )}
                    </div>
                    <p dir={explanationLang.dir} className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {item.meaning}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {onToggleFavoriteWord && (
                      <button
                        type="button"
                        onClick={() => onToggleFavoriteWord(item.id)}
                        aria-label={item.favorite ? `Remove ${item.word} from favorites` : `Favorite ${item.word}`}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                          item.favorite
                            ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                            : 'border-slate-200 text-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Star className={`h-3.5 w-3.5 ${item.favorite ? 'fill-current' : ''}`} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => speakWord(item.word)}
                      aria-label={`Pronounce ${item.word}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteWord(item.id)}
                      aria-label={`Delete '${item.word}'`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Interactive Flashcards */}
      {tab === 'flashcards' && (
        <div className="mx-auto max-w-xl">
          {!activeCard ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-400">
              Save at least 1 word in {targetLang.name} to start flashcard revision.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums dark:text-slate-400">
                <span>
                  Card {(cardIdx % langSaved.length) + 1} of {langSaved.length}
                </span>
                <span>
                  Status: {MASTERY_LABELS[activeCard.masteryLevel]} · Reviewed{' '}
                  {activeCard.reviewCount}×
                </span>
              </div>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="flex min-h-[260px] w-full flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-8 text-center transition-colors hover:border-blue-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-blue-700"
              >
                {!flipped ? (
                  <>
                    <p className="text-xs text-slate-400">{targetLang.name}</p>
                    <p
                      dir={targetLang.dir}
                      className="font-display text-3xl font-semibold text-slate-900 dark:text-white"
                    >
                      {activeCard.word}
                    </p>
                    {activeCard.pronunciation && (
                      <p className="font-mono text-sm text-slate-500 dark:text-slate-400">
                        {activeCard.pronunciation}
                      </p>
                    )}
                    <span className="mt-4 inline-flex items-center gap-1.5 text-xs text-blue-700 dark:text-blue-400">
                      <RotateCw className="h-3.5 w-3.5" />
                      <span>Tap card to reveal meaning</span>
                    </span>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-slate-400">{explanationLang.name} meaning</p>
                    <p
                      dir={explanationLang.dir}
                      className="font-display text-2xl font-semibold text-blue-800 dark:text-blue-300"
                    >
                      {activeCard.meaning}
                    </p>
                    {activeCard.example && (
                      <div className="mt-2 space-y-1 text-xs">
                        <p dir={targetLang.dir} className="text-slate-800 dark:text-slate-200">
                          {activeCard.example}
                        </p>
                        {includeTranslation && activeCard.exampleTranslation && (
                          <p dir={explanationLang.dir} className="text-slate-500 dark:text-slate-400">
                            {activeCard.exampleTranslation}
                          </p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </button>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'again' as const,
                    label: 'Practice again',
                    cls: 'border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/30',
                  },
                  {
                    id: 'good' as const,
                    label: 'Remembered',
                    cls: 'border-blue-300 text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950/30',
                  },
                  {
                    id: 'mastered' as const,
                    label: 'Mastered',
                    cls: 'border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/30',
                  },
                ].map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => {
                      onReviewWord(activeCard.id, btn.id);
                      setFlipped(false);
                      setCardIdx((i) => i + 1);
                    }}
                    className={`rounded-xl border bg-white py-2.5 text-xs font-semibold transition-colors dark:bg-[#111827] ${btn.cls}`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Vocabulary Drill */}
      {tab === 'quiz' && (
        <div className="mx-auto max-w-xl">
          {!currentQuizItem ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-400">
              Generate a pack or save at least 2 words in {targetLang.name} to start a quick word drill.
            </div>
          ) : (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums dark:text-slate-400">
                <span>
                  Question {(quizIdx % quizPool.length) + 1} of {quizPool.length}
                </span>
                <span>Correct answers: {quizScore}</span>
              </div>

              <div className="py-4 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Choose the meaning of:
                </p>
                <p
                  dir={targetLang.dir}
                  className="mt-2 font-display text-3xl font-semibold text-slate-900 dark:text-white"
                >
                  {currentQuizItem.word}
                </p>
                {currentQuizItem.pronunciation && (
                  <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {currentQuizItem.pronunciation}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                {quizOptions.map((opt) => {
                  const answered = quizPicked !== null;
                  const isCorrect = opt === currentQuizItem.meaning;
                  const isPicked = opt === quizPicked;
                  let cls =
                    'border-slate-200 bg-white text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
                  if (answered) {
                    if (isCorrect) {
                      cls =
                        'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-200';
                    } else if (isPicked) {
                      cls =
                        'border-red-400 bg-red-50 text-red-900 dark:border-red-700 dark:bg-red-950/40 dark:text-red-200';
                    }
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={answered}
                      onClick={() => {
                        setQuizPicked(opt);
                        if (isCorrect) setQuizScore((s) => s + 1);
                      }}
                      dir={explanationLang.dir}
                      className={`w-full rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {quizPicked !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setQuizPicked(null);
                    setQuizIdx((i) => i + 1);
                  }}
                  className="w-full rounded-xl bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                >
                  Next word
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
