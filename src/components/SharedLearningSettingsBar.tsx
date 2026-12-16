import { Globe, Languages, Volume2 } from 'lucide-react';
import { getVoiceProfileByIdOrName, clampSpeechRate } from '../config/voices';
import { LANGUAGES } from '../data/languages';
import type { LanguageConfig, ProficiencyLevel, VoiceSettings } from '../types';

const LEVELS: ProficiencyLevel[] = [
  'Beginner',
  'Elementary',
  'Intermediate',
  'Upper Intermediate',
  'Advanced',
];

interface SharedLearningSettingsBarProps {
  nativeLang: LanguageConfig;
  targetLang: LanguageConfig;
  level: ProficiencyLevel;
  settings: VoiceSettings;
  onOpenNativePicker: () => void;
  onOpenTargetPicker: () => void;
  onUpdateSettings: (patch: Partial<VoiceSettings>) => void;
  onUpdateLevel?: (level: ProficiencyLevel) => void;
  showExplanationLang?: boolean;
  showTranslationToggle?: boolean;
}

export function SharedLearningSettingsBar({
  nativeLang,
  targetLang,
  level,
  settings,
  onOpenNativePicker,
  onOpenTargetPicker,
  onUpdateSettings,
  onUpdateLevel,
  showExplanationLang = true,
  showTranslationToggle = true,
}: SharedLearningSettingsBarProps) {
  const effectiveDifficulty = settings.learningDifficulty || level;
  const explanationCode = settings.explanationLangCode || nativeLang.code;
  const activeVoice = getVoiceProfileByIdOrName(settings.voiceId, settings.voiceName);
  const speed = clampSpeechRate(settings.speechRate, 1.0);

  return (
    <div
      data-testid="shared-learning-settings-bar"
      className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-[#111827]"
    >
      <button
        type="button"
        onClick={onOpenTargetPicker}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
      >
        <Globe className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
        <span>Learn: {targetLang.name}</span>
      </button>

      <button
        type="button"
        onClick={onOpenNativePicker}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
      >
        <Languages className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
        <span>Native: {nativeLang.name}</span>
      </button>

      <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
        <span className="whitespace-nowrap">Difficulty:</span>
        <select
          aria-label="Learning difficulty"
          value={effectiveDifficulty}
          onChange={(e) => {
            const nextLevel = e.target.value as ProficiencyLevel;
            onUpdateSettings({ learningDifficulty: nextLevel });
            onUpdateLevel?.(nextLevel);
          }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          {LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
      </label>

      {showExplanationLang && (
        <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="whitespace-nowrap">Explain in:</span>
          <select
            aria-label="Explanation and translation language"
            value={explanationCode}
            onChange={(e) => onUpdateSettings({ explanationLangCode: e.target.value })}
            className="max-w-[170px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name} ({lang.nativeName})
              </option>
            ))}
          </select>
        </label>
      )}

      {showTranslationToggle && (
        <button
          type="button"
          onClick={() => onUpdateSettings({ showTranslations: !settings.showTranslations })}
          aria-pressed={settings.showTranslations}
          className={`rounded-lg border px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors ${
            settings.showTranslations
              ? 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          {settings.showTranslations ? 'Translations: Shown' : 'Translations: Hidden'}
        </button>
      )}

      <div className="ml-auto inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
        <Volume2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
        <span className="whitespace-nowrap font-medium text-slate-700 dark:text-slate-200">
          {activeVoice.displayName}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">{speed.toFixed(2)}x</span>
      </div>
    </div>
  );
}
