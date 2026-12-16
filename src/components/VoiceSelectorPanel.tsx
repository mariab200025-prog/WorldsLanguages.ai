import { useState } from 'react';
import { Check, Square, Volume2 } from 'lucide-react';
import {
  clampSpeechPitch,
  clampSpeechRate,
  filterVoiceProfiles,
  getVoiceProfileByIdOrName,
  type TutorVoiceProfile,
  type VoiceGender,
} from '../config/voices';
import type { LanguageConfig, VoiceSettings } from '../types';
import { useAudioPlaybackTts } from '../hooks/useAudioPlaybackTts';

interface VoiceSelectorPanelProps {
  settings: VoiceSettings;
  targetLang: LanguageConfig;
  onUpdateSettings: (patch: Partial<VoiceSettings>) => void;
  onVoiceSwitched?: () => void;
  compact?: boolean;
}

export function VoiceSelectorPanel({
  settings,
  targetLang,
  onUpdateSettings,
  onVoiceSwitched,
  compact = false,
}: VoiceSelectorPanelProps) {
  const [genderFilter, setGenderFilter] = useState<'all' | VoiceGender>('all');
  const [testingVoiceId, setTestingVoiceId] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const previewTts = useAudioPlaybackTts();
  const activeProfile = getVoiceProfileByIdOrName(settings.voiceId, settings.voiceName);
  const filteredVoices = filterVoiceProfiles(genderFilter);
  const rate = clampSpeechRate(settings.speechRate, 1.0);
  const pitch = clampSpeechPitch(settings.speechPitch, 1.0);

  const selectVoice = (profile: TutorVoiceProfile) => {
    previewTts.stop();
    setTestingVoiceId(null);
    onVoiceSwitched?.();
    onUpdateSettings({
      voiceId: profile.id,
      voiceName: profile.geminiVoice,
    });
  };

  const handleTestVoice = async (profile: TutorVoiceProfile) => {
    if (testingVoiceId === profile.id && (previewTts.isSpeaking || previewTts.isBuffering)) {
      previewTts.stop();
      setTestingVoiceId(null);
      return;
    }

    onVoiceSwitched?.();
    previewTts.unlock();
    setTestingVoiceId(profile.id);
    await previewTts.speak({
      text: profile.previewText,
      bcp47: targetLang.bcp47 || 'en-US',
      targetLangName: targetLang.name || 'English',
      engine: settings.ttsEngine,
      voice: profile.geminiVoice,
      voiceId: profile.id,
      pace: settings.pace,
      speechRate: rate,
      speechPitch: pitch,
      allowBrowserFallback: true,
      onEnd: () => setTestingVoiceId((curr) => (curr === profile.id ? null : curr)),
    });
  };

  const handleSaveSettings = () => {
    onUpdateSettings({
      voiceId: activeProfile.id,
      voiceName: activeProfile.geminiVoice,
      speechRate: rate,
      speechPitch: pitch,
    });
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2000);
  };

  return (
    <div data-testid="voice-selector-panel" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            AI Speaking Voices (10 Voices)
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Active: <span className="font-semibold text-blue-700 dark:text-blue-400">{activeProfile.displayName}</span> · {activeProfile.accentLabel} · {activeProfile.toneLabel}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
          {(
            [
              { id: 'all', label: 'All (10)' },
              { id: 'female', label: 'Female (5)' },
              { id: 'male', label: 'Male (5)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGenderFilter(tab.id)}
              aria-pressed={genderFilter === tab.id}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                genderFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {filteredVoices.map((profile) => {
          const isSelected = activeProfile.id === profile.id;
          const isPlayingThis =
            testingVoiceId === profile.id && (previewTts.isSpeaking || previewTts.isBuffering);
          return (
            <div
              key={profile.id}
              className={`flex flex-col justify-between gap-2 rounded-xl border p-3 transition-colors ${
                isSelected
                  ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30'
                  : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => selectVoice(profile)}
                  className="flex-1 text-left"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                    <span>{profile.displayName}</span>
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      · {profile.gender === 'female' ? 'Female' : 'Male'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-400">
                    {profile.accentLabel} · {profile.toneLabel}
                  </p>
                  {!compact && (
                    <>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {profile.description}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {profile.languageSupport}
                      </p>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleTestVoice(profile)}
                  aria-label={isPlayingThis ? `Stop ${profile.displayName}` : `Test Voice ${profile.displayName}`}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    isPlayingThis
                      ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {isPlayingThis ? <Square className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                  <span>{isPlayingThis ? 'Stop' : 'Test Voice'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Speech Speed & Pitch Sliders */}
      <div className="grid gap-4 border-t border-slate-200 pt-3 sm:grid-cols-2 dark:border-slate-800">
        <div className="space-y-1.5">
          <label
            htmlFor={compact ? 'compact-speech-rate' : 'full-speech-rate'}
            className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <span>Speech speed</span>
            <span className="font-mono tabular-nums">{rate.toFixed(2)}x</span>
          </label>
          <input
            id={compact ? 'compact-speech-rate' : 'full-speech-rate'}
            type="range"
            min={0.7}
            max={1.4}
            step={0.05}
            value={rate}
            onChange={(e) => onUpdateSettings({ speechRate: parseFloat(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={compact ? 'compact-speech-pitch' : 'full-speech-pitch'}
            className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <span>Speech pitch</span>
            <span className="font-mono tabular-nums">{pitch.toFixed(2)}x</span>
          </label>
          <input
            id={compact ? 'compact-speech-pitch' : 'full-speech-pitch'}
            type="range"
            min={0.75}
            max={1.3}
            step={0.05}
            value={pitch}
            onChange={(e) => onUpdateSettings({ speechPitch: parseFloat(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Voice changes apply immediately across Speaking, Chat, Grammar, Vocabulary, and Quiz.
        </p>
        <button
          type="button"
          onClick={handleSaveSettings}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
        >
          {savedFeedback && <Check className="h-3.5 w-3.5" />}
          <span>{savedFeedback ? 'Settings Saved' : 'Save Settings'}</span>
        </button>
      </div>
    </div>
  );
}
