import type { GeminiVoiceName, SpeakingPace } from '../types';

export type VoiceGender = 'male' | 'female';

export type TutorVoiceId =
  | 'anab'
  | 'alexander'
  | 'james'
  | 'daniel'
  | 'oliver'
  | 'aria'
  | 'sophia'
  | 'emma'
  | 'olivia'
  | 'isabella';

export interface TutorVoiceProfile {
  id: TutorVoiceId;
  displayName: string;
  gender: VoiceGender;
  accentLabel: string;
  toneLabel: string;
  description: string;
  languageSupport: string;
  geminiVoice: GeminiVoiceName;
  openaiVoice: string;
  styleHint: string;
  defaultPitch: number;
  defaultRateModifier: number;
  previewText: string;
  browserVoiceHints: string[];
}

export const TUTOR_VOICE_PROFILES: TutorVoiceProfile[] = [
  // 5 Male Voices
  {
    id: 'anab',
    displayName: 'Anab',
    gender: 'male',
    accentLabel: 'Neutral International',
    toneLabel: 'Clear & Encouraging',
    description: 'Balanced, supportive tutor cadence with crisp consonant articulation.',
    languageSupport: 'Multilingual · English, Urdu, Pashto, Arabic & European',
    geminiVoice: 'Puck',
    openaiVoice: 'ash',
    styleHint: 'warm, friendly young male tutor with clear, encouraging articulation',
    defaultPitch: 1.0,
    defaultRateModifier: 1.0,
    previewText: 'Hello! I am Anab, your speaking coach. Let us practice clearly together.',
    browserVoiceHints: ['guy', 'andrew', 'ryan', 'david', 'mark', 'google us english', 'male'],
  },
  {
    id: 'alexander',
    displayName: 'Alexander',
    gender: 'male',
    accentLabel: 'American Studio',
    toneLabel: 'Deep & Confident',
    description: 'Rich, steady studio baritone ideal for interviews and business English.',
    languageSupport: 'Multilingual · English, German, French, Spanish & Global',
    geminiVoice: 'Charon',
    openaiVoice: 'onyx',
    styleHint: 'deep, composed, confident adult male voice with natural studio resonance',
    defaultPitch: 0.9,
    defaultRateModifier: 0.97,
    previewText: 'Hi there, I am Alexander. Speak at your own pace and build lasting confidence.',
    browserVoiceHints: ['christopher', 'alex', 'eric', 'george', 'daniel', 'male'],
  },
  {
    id: 'james',
    displayName: 'James',
    gender: 'male',
    accentLabel: 'American Warm',
    toneLabel: 'Calm & Measured',
    description: 'Relaxed conversational pacing suited for storytelling and grammar walkthroughs.',
    languageSupport: 'Multilingual · English, Portuguese, Italian & Asian languages',
    geminiVoice: 'Fenrir',
    openaiVoice: 'echo',
    styleHint: 'warm, patient adult male mentor speaking smoothly at a measured pace',
    defaultPitch: 0.95,
    defaultRateModifier: 0.96,
    previewText: 'Welcome! I am James. Take a deep breath and tell me about your day.',
    browserVoiceHints: ['james', 'matthew', 'mark', 'roger', 'male'],
  },
  {
    id: 'daniel',
    displayName: 'Daniel',
    gender: 'male',
    accentLabel: 'British Clean',
    toneLabel: 'Articulate & Academic',
    description: 'Crisp diction for pronunciation drills, essays, and formal presentations.',
    languageSupport: 'Multilingual · English (UK/US), French, Spanish & Hindi',
    geminiVoice: 'Charon',
    openaiVoice: 'fable',
    styleHint: 'crisp, articulate academic male instructor with clear British-neutral diction',
    defaultPitch: 1.03,
    defaultRateModifier: 1.0,
    previewText: 'Good day! I am Daniel. Let us refine your pronunciation word by word.',
    browserVoiceHints: ['daniel', 'arthur', 'oliver', 'uk english male', 'brian', 'male'],
  },
  {
    id: 'oliver',
    displayName: 'Oliver',
    gender: 'male',
    accentLabel: 'Friendly Youthful',
    toneLabel: 'Upbeat & Energetic',
    description: 'Lively everyday conversational partner for daily life and travel scenarios.',
    languageSupport: 'Multilingual · English, Spanish, Korean, Japanese & Global',
    geminiVoice: 'Puck',
    openaiVoice: 'verse',
    styleHint: 'bright, energetic male speaking partner with approachable everyday warmth',
    defaultPitch: 1.08,
    defaultRateModifier: 1.04,
    previewText: 'Hey! I am Oliver. Ready for a fun and natural conversation today?',
    browserVoiceHints: ['oliver', 'liam', 'davis', 'tony', 'male'],
  },

  // 5 Female Voices
  {
    id: 'aria',
    displayName: 'Aria',
    gender: 'female',
    accentLabel: 'American Clear',
    toneLabel: 'Warm & Bright',
    description: 'Expressive, natural American female voice crafted for everyday fluency.',
    languageSupport: 'Multilingual · English, Spanish, French, Korean & Global',
    geminiVoice: 'Zephyr',
    openaiVoice: 'nova',
    styleHint: 'warm, bright, expressive American adult female tutor with natural cadence',
    defaultPitch: 1.02,
    defaultRateModifier: 1.0,
    previewText: 'Hi! I am Aria, your voice tutor. Let us make speaking feel effortless.',
    browserVoiceHints: ['aria', 'jenny', 'samantha', 'ava', 'google us english', 'female'],
  },
  {
    id: 'sophia',
    displayName: 'Sophia',
    gender: 'female',
    accentLabel: 'American Studio',
    toneLabel: 'Poised & Clear',
    description: 'Smooth studio clarity for grammar explanations, quizzes, and vocabulary review.',
    languageSupport: 'Multilingual · English, Arabic, Urdu, Turkish & Global',
    geminiVoice: 'Kore',
    openaiVoice: 'alloy',
    styleHint: 'poised, crystal-clear female educator explaining concepts calmly',
    defaultPitch: 0.98,
    defaultRateModifier: 0.98,
    previewText: 'Hello! I am Sophia. Let us explore new words and sentences together.',
    browserVoiceHints: ['sophia', 'emma', 'michelle', 'victoria', 'female'],
  },
  {
    id: 'emma',
    displayName: 'Emma',
    gender: 'female',
    accentLabel: 'American Friendly',
    toneLabel: 'Gentle & Patient',
    description: 'Calm, patient delivery tuned for beginners and confidence building.',
    languageSupport: 'Multilingual · English, Japanese, Mandarin, Hindi & Global',
    geminiVoice: 'Kore',
    openaiVoice: 'shimmer',
    styleHint: 'gentle, encouraging female tutor speaking slightly softly and clearly',
    defaultPitch: 1.06,
    defaultRateModifier: 0.95,
    previewText: 'Hi there! I am Emma. Do not worry about mistakes—we will learn step by step.',
    browserVoiceHints: ['emma', 'sara', 'karen', 'zira', 'female'],
  },
  {
    id: 'olivia',
    displayName: 'Olivia',
    gender: 'female',
    accentLabel: 'British Polished',
    toneLabel: 'Crisp & Expressive',
    description: 'Refined articulation suited for reading aloud, idioms, and career prep.',
    languageSupport: 'Multilingual · English (UK/US), German, Italian & French',
    geminiVoice: 'Zephyr',
    openaiVoice: 'coral',
    styleHint: 'polished, expressive British-neutral adult female speaker with clear rhythm',
    defaultPitch: 1.0,
    defaultRateModifier: 1.01,
    previewText: 'Lovely to meet you! I am Olivia. Shall we practice a real-world dialogue?',
    browserVoiceHints: ['olivia', 'libby', 'sonia', 'uk english female', 'serena', 'female'],
  },
  {
    id: 'isabella',
    displayName: 'Isabella',
    gender: 'female',
    accentLabel: 'International Warm',
    toneLabel: 'Melodic & Engaging',
    description: 'Vibrant conversational energy tailored for travel and cultural dialogue.',
    languageSupport: 'Multilingual · English, Spanish, Portuguese, French & Global',
    geminiVoice: 'Zephyr',
    openaiVoice: 'sage',
    styleHint: 'melodic, enthusiastic multilingual female tutor with natural warmth',
    defaultPitch: 1.09,
    defaultRateModifier: 1.03,
    previewText: 'Hola and hello! I am Isabella. Ready to practice natural speaking today?',
    browserVoiceHints: ['isabella', 'elena', 'monica', 'paulina', 'female'],
  },
];

export const DEFAULT_TUTOR_VOICE_ID: TutorVoiceId = 'aria';

export function getVoiceProfileByIdOrName(
  voiceId?: string | null,
  legacyGeminiVoice?: string | null
): TutorVoiceProfile {
  const cleanId = (voiceId || '').trim().toLowerCase();
  if (cleanId) {
    const byId = TUTOR_VOICE_PROFILES.find(
      (v) => v.id === cleanId || v.displayName.toLowerCase() === cleanId
    );
    if (byId) return byId;
  }

  const cleanLegacy = (legacyGeminiVoice || '').trim().toLowerCase();
  if (cleanLegacy) {
    const byGemini = TUTOR_VOICE_PROFILES.find(
      (v) => v.geminiVoice.toLowerCase() === cleanLegacy
    );
    if (byGemini) return byGemini;
  }

  return TUTOR_VOICE_PROFILES.find((v) => v.id === DEFAULT_TUTOR_VOICE_ID) || TUTOR_VOICE_PROFILES[0];
}

export function filterVoiceProfiles(gender: 'all' | VoiceGender): TutorVoiceProfile[] {
  if (gender === 'all') return TUTOR_VOICE_PROFILES;
  return TUTOR_VOICE_PROFILES.filter((v) => v.gender === gender);
}

export function paceToNumericRate(pace: SpeakingPace): number {
  if (pace === 'slow') return 0.86;
  if (pace === 'brisk') return 1.15;
  return 1.0;
}

export function clampSpeechRate(rate: unknown, fallback = 1.0): number {
  const n = typeof rate === 'number' ? rate : Number(rate);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0.7, Math.min(1.4, Math.round(n * 100) / 100));
}

export function clampSpeechPitch(pitch: unknown, fallback = 1.0): number {
  const n = typeof pitch === 'number' ? pitch : Number(pitch);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0.75, Math.min(1.3, Math.round(n * 100) / 100));
}

export function resolveEffectiveSpeechRate(
  pace: SpeakingPace,
  speechRate?: number,
  voiceRateModifier = 1.0
): number {
  const base =
    typeof speechRate === 'number' && Number.isFinite(speechRate)
      ? clampSpeechRate(speechRate)
      : paceToNumericRate(pace);
  return Math.max(0.68, Math.min(1.45, Math.round(base * voiceRateModifier * 100) / 100));
}

export function resolveEffectiveSpeechPitch(
  speechPitch?: number,
  voiceDefaultPitch = 1.0
): number {
  const userOffset =
    typeof speechPitch === 'number' && Number.isFinite(speechPitch)
      ? clampSpeechPitch(speechPitch)
      : 1.0;
  return Math.max(0.72, Math.min(1.35, Math.round(userOffset * voiceDefaultPitch * 100) / 100));
}

export interface BrowserVoiceCandidate {
  name: string;
  lang: string;
  default?: boolean;
}

export function pickBrowserSpeechVoice<T extends BrowserVoiceCandidate>(
  voices: T[],
  bcp47: string,
  profile: TutorVoiceProfile
): T | undefined {
  if (!voices.length) return undefined;
  const langPrefix = (bcp47 || 'en-US').toLowerCase().split('-')[0];
  const exactLang = (bcp47 || 'en-US').toLowerCase();

  const matchingLang = voices.filter(
    (v) => v.lang.toLowerCase() === exactLang || v.lang.toLowerCase().startsWith(`${langPrefix}-`) || v.lang.toLowerCase() === langPrefix
  );
  const pool = matchingLang.length > 0 ? matchingLang : voices;

  // Score candidates by profile gender & voice hint matches
  const maleKeywords = ['male', 'man', 'david', 'mark', 'guy', 'andrew', 'ryan', 'christopher', 'daniel', 'arthur', 'oliver', 'james', 'alex', 'george', 'eric', 'brian', 'matthew'];
  const femaleKeywords = ['female', 'woman', 'aria', 'jenny', 'samantha', 'ava', 'emma', 'sophia', 'olivia', 'isabella', 'libby', 'sonia', 'zira', 'karen', 'victoria', 'serena', 'elena'];

  let best: T | undefined;
  let bestScore = -1000;

  for (const voice of pool) {
    const lname = voice.name.toLowerCase();
    let score = 0;

    if (voice.lang.toLowerCase() === exactLang) score += 12;
    else if (voice.lang.toLowerCase().startsWith(`${langPrefix}-`)) score += 6;

    for (let i = 0; i < profile.browserVoiceHints.length; i += 1) {
      if (lname.includes(profile.browserVoiceHints[i])) {
        score += 40 - i * 3;
      }
    }

    const matchesTargetGender =
      profile.gender === 'male'
        ? maleKeywords.some((k) => lname.includes(k))
        : femaleKeywords.some((k) => lname.includes(k));
    const matchesOppositeGender =
      profile.gender === 'male'
        ? femaleKeywords.some((k) => lname.includes(k))
        : maleKeywords.some((k) => lname.includes(k));

    if (matchesTargetGender) score += 20;
    if (matchesOppositeGender) score -= 25;
    if (lname.includes('natural') || lname.includes('neural')) score += 5;

    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  return best || pool[0];
}
