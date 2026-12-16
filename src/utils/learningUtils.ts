import type {
  ProficiencyLevel,
  QuizQuestionHistoryEntry,
  QuizQuestionItem,
  QuizResultRecord,
  SavedVocabItem,
  VoiceSettings,
} from '../types';

export const MAX_VOCAB_BATCH_REQUEST_SIZE = 25;
export const MAX_VOCAB_TOTAL_COUNT = 10_000;
export const MAX_QUIZ_BATCH_SIZE = 20;
export const MAX_QUIZ_TOTAL_COUNT = 100;

export function planBatchSizes(
  requestedTotal: number,
  maxPerBatch: number = MAX_VOCAB_BATCH_REQUEST_SIZE,
  absoluteMax: number = MAX_VOCAB_TOTAL_COUNT
): number[] {
  const safeTotal = Math.max(
    1,
    Math.min(absoluteMax, Math.floor(Number.isFinite(requestedTotal) ? requestedTotal : 1))
  );
  const safeStep = Math.max(1, Math.min(maxPerBatch, absoluteMax));
  const batches: number[] = [];
  let remaining = safeTotal;
  while (remaining > 0) {
    const chunk = Math.min(safeStep, remaining);
    batches.push(chunk);
    remaining -= chunk;
  }
  return batches;
}

export function normalizeVocabWordKey(word: string, targetLangCode: string): string {
  return `${targetLangCode.trim().toLowerCase()}::${word.trim().toLowerCase()}`;
}

export function mergeUniqueVocabItems<T extends { word: string; targetLangCode?: string }>(
  existing: T[],
  incoming: T[],
  fallbackLangCode = 'en'
): T[] {
  const seen = new Set(
    existing.map((item) => normalizeVocabWordKey(item.word, item.targetLangCode || fallbackLangCode))
  );
  const merged = [...existing];
  for (const item of incoming) {
    if (!item.word?.trim()) continue;
    const key = normalizeVocabWordKey(item.word, item.targetLangCode || fallbackLangCode);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

function escapeCsvCell(value: string): string {
  const clean = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

export function exportVocabItemsToCsv(items: SavedVocabItem[]): string {
  const headers = [
    'Word',
    'Pronunciation',
    'Part of Speech',
    'Meaning / Translation',
    'Difficulty',
    'Topic',
    'Example Sentence',
    'Example Translation',
    'Favorite',
    'Target Language',
  ];
  const rows = items.map((item) =>
    [
      item.word,
      item.pronunciation,
      item.partOfSpeech,
      item.meaning,
      item.difficulty || '',
      item.topic || '',
      item.example,
      item.exampleTranslation,
      item.favorite ? 'Yes' : 'No',
      item.targetLangCode,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function normalizeOtpCodeInput(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
}

export function resolveExplanationLangCode(
  nativeLangCode: string,
  settings: Pick<VoiceSettings, 'explanationLangCode'>
): string {
  const explicit = (settings.explanationLangCode || '').trim();
  return explicit || nativeLangCode || 'en';
}

export function resolveLearningDifficulty(
  profileLevel: ProficiencyLevel,
  settings: Pick<VoiceSettings, 'learningDifficulty'>
): ProficiencyLevel {
  return settings.learningDifficulty || profileLevel;
}

export function evaluateQuizAnswer(
  question: QuizQuestionItem,
  userAnswer: string
): boolean {
  const cleanUser = userAnswer.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/g, '');
  const cleanExpected = question.correctAnswer
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/g, '');
  if (!cleanUser || !cleanExpected) return false;
  if (cleanUser === cleanExpected) return true;

  // Match option prefix if user answered 'A' vs option text or vice versa
  if (question.options && question.options.length > 0) {
    const matchedOpt = question.options.find(
      (opt) => opt.trim().toLowerCase().replace(/[.!?]+$/g, '') === cleanUser
    );
    if (matchedOpt && matchedOpt.trim().toLowerCase().replace(/[.!?]+$/g, '') === cleanExpected) {
      return true;
    }
  }
  return false;
}

export function computeQuizResultSummary(
  questions: QuizQuestionItem[],
  answersById: Record<string, string>,
  meta: {
    topic: string;
    difficulty: ProficiencyLevel;
    targetLangCode: string;
  }
): QuizResultRecord {
  let correctCount = 0;
  let answeredCount = 0;
  for (const q of questions) {
    const ans = answersById[q.id];
    if (ans !== undefined && ans.trim().length > 0) {
      answeredCount += 1;
      if (evaluateQuizAnswer(q, ans)) {
        correctCount += 1;
      }
    }
  }
  const totalQuestions = questions.length;
  const incorrectCount = Math.max(0, totalQuestions - correctCount);
  const percentage =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    id: `qr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    topic: meta.topic,
    difficulty: meta.difficulty,
    targetLangCode: meta.targetLangCode,
    totalQuestions,
    answeredCount,
    correctCount,
    incorrectCount,
    percentage,
    completedAt: new Date().toISOString(),
  };
}

export function normalizeQuizQuestionFingerprint(questionText: string): string {
  return String(questionText || '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D'"`.,!?;:()[\]{}\-–—_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterNonRepeatingQuizQuestions<T extends { question: string }>(
  incoming: T[],
  seenFingerprints: Set<string>
): { unique: T[]; duplicatesCount: number } {
  const unique: T[] = [];
  let duplicatesCount = 0;
  for (const q of incoming) {
    const fp = normalizeQuizQuestionFingerprint(q.question);
    if (!fp) continue;
    if (seenFingerprints.has(fp)) {
      duplicatesCount += 1;
      continue;
    }
    seenFingerprints.add(fp);
    unique.push(q);
  }
  return { unique, duplicatesCount };
}

export function mergeQuizQuestionHistory(
  existing: QuizQuestionHistoryEntry[],
  additions: QuizQuestionHistoryEntry[],
  maxEntries = 500
): QuizQuestionHistoryEntry[] {
  const map = new Map<string, QuizQuestionHistoryEntry>();
  for (const entry of existing) {
    const fp = entry.fingerprint || normalizeQuizQuestionFingerprint(entry.questionText);
    if (!fp) continue;
    const key = `${(entry.targetLangCode || 'en').toLowerCase()}::${fp}`;
    map.set(key, { ...entry, fingerprint: fp });
  }
  for (const entry of additions) {
    const fp = entry.fingerprint || normalizeQuizQuestionFingerprint(entry.questionText);
    if (!fp) continue;
    const key = `${(entry.targetLangCode || 'en').toLowerCase()}::${fp}`;
    map.set(key, { ...entry, fingerprint: fp });
  }
  const all = Array.from(map.values());
  if (all.length <= maxEntries) return all;
  return all.slice(all.length - maxEntries);
}

/**
 * Slices natural sentence/clause boundaries from a streaming spokenReply buffer
 * so TTS audio generation can start immediately on the first completed phrase
 * without chopping mid-word or common abbreviations.
 */
export function extractReadySpeechChunks(
  fullSpokenText: string,
  consumedChars: number,
  isFinal = false
): { chunks: string[]; nextConsumedChars: number } {
  const text = String(fullSpokenText || '');
  let cursor = Math.max(0, Math.min(consumedChars, text.length));
  const chunks: string[] = [];

  if (!text || cursor >= text.length) {
    return { chunks, nextConsumedChars: cursor };
  }

  const minClauseLen = 55;
  const maxRunOnLen = 190;

  while (cursor < text.length) {
    const slice = text.slice(cursor);
    if (!slice.trim()) {
      cursor = text.length;
      break;
    }

    let splitAt = -1;
    for (let i = 0; i < slice.length; i += 1) {
      const ch = slice[i];
      const nextCh = slice[i + 1] ?? '';
      const atSentenceEnd =
        (ch === '.' || ch === '!' || ch === '?' || ch === '؟' || ch === '۔' || ch === '。' || ch === '\n') &&
        (i + 1 < slice.length ? /\s/.test(nextCh) || ch === '\n' || ch === '。' : isFinal);

      if (atSentenceEnd && i + 1 >= 12) {
        splitAt = i + 1;
        break;
      }

      const atClauseBreak =
        (ch === ',' || ch === ';' || ch === ':' || ch === '،') &&
        i + 1 >= minClauseLen &&
        /\s/.test(nextCh);

      if (atClauseBreak) {
        splitAt = i + 1;
        break;
      }

      if (i >= maxRunOnLen && /\s/.test(ch)) {
        splitAt = i + 1;
        break;
      }
    }

    if (splitAt > 0) {
      const piece = slice.slice(0, splitAt).trim();
      cursor += splitAt;
      while (cursor < text.length && /\s/.test(text[cursor])) {
        cursor += 1;
      }
      if (piece) chunks.push(piece);
    } else if (isFinal) {
      const rest = slice.trim();
      cursor = text.length;
      if (rest) chunks.push(rest);
      break;
    } else {
      break;
    }
  }

  return { chunks, nextConsumedChars: cursor };
}
