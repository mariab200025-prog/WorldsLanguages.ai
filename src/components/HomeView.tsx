import { AdBanner } from "./AdBanner";
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  ExternalLink,
  Layers,
  MessageCircle,
  MessageSquare,
  Mic,
  Settings,
  Sparkles,
  User,
  Video,
  Volume2,
} from 'lucide-react';
import { WHATSAPP_CHANNEL_URL } from '../config/socialLinks';
import { LANGUAGES } from '../data/languages';
import {
  ABOUT_CREATOR_IMAGE_URL,
  AI_CHAT_IMAGE_URL,
  GLOBAL_LIVE_CHAT_IMAGE_URL,
  GRAMMAR_STUDIO_IMAGE_URL,
  QUIZ_STUDIO_IMAGE_URL,
  SPEAKING_PRACTICE_IMAGE_URL,
  WEBSITE_LOGO_URL,
} from '../data/scenarios';
import { getSupportTierLabel } from '../utils/languageUtils';
import {
  ALL_ROBOT_TUTOR_STATES,
  type RobotTutorState,
} from '../utils/robotRigMath';
import { estimateVisemeForCharacter, SILENT_VISEMES, type LipSyncVisemes } from '../utils/lipSyncEngine';
import { RobotTutorStage } from './RobotTutorStage';
import type {
  LanguageConfig,
  NavView,
  ProficiencyLevel,
  SpeakingSessionRecord,
  ScenarioConfig,
  UserProfile,
} from '../types';

const LEVELS: ProficiencyLevel[] = [
  'Beginner',
  'Elementary',
  'Intermediate',
  'Upper Intermediate',
  'Advanced',
];

const PREVIEW_LABELS: Record<RobotTutorState, string> = {
  GREETING: 'Wave Hello',
  IDLE: 'Idle',
  LISTENING: 'Listen',
  THINKING: 'Think',
  SPEAKING: 'Speak',
  HAPPY: 'Happy',
  CORRECT: 'Yes (Correct)',
  INCORRECT: 'No (Gentle Tip)',
  EXPLAINING: 'Explain',
  GOODBYE: 'Wave Bye',
};

interface HomeViewProps {
  profile: UserProfile;
  isSignedIn: boolean;
  hasConfiguredProvider: boolean;
  nativeLang: LanguageConfig;
  targetLang: LanguageConfig;
  level: ProficiencyLevel;
  streakDays: number;
  todaySpeakingMinutes: number;
  savedVocabCount: number;
  grammarCompletedCount: number;
  recentSessions: SpeakingSessionRecord[];
  onNavigate: (view: NavView) => void;
  onStartScenario: (scenario: ScenarioConfig) => void;
  onOpenNativePicker: () => void;
  onOpenTargetPicker: () => void;
  onSwapLanguages: () => void;
  onChangeLevel: (level: ProficiencyLevel) => void;
}

export function HomeView({
  profile,
  nativeLang,
  targetLang,
  level,
  streakDays,
  todaySpeakingMinutes,
  savedVocabCount,
  grammarCompletedCount,
  recentSessions,
  onNavigate,
  onOpenNativePicker,
  onOpenTargetPicker,
  onSwapLanguages,
  onChangeLevel,
}: HomeViewProps) {
  const [previewState, setPreviewState] = useState<RobotTutorState>('GREETING');
  const [previewAudioSpeaking, setPreviewAudioSpeaking] = useState(false);
  const previewVisemesRef = useRef<LipSyncVisemes>({ ...SILENT_VISEMES });
  const previewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setPreviewState((cur) => (cur === 'GREETING' ? 'IDLE' : cur));
    }, 2600);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    return () => {
      if (previewTimerRef.current !== null) {
        window.clearInterval(previewTimerRef.current);
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const triggerPreviewState = (next: RobotTutorState) => {
    if (previewTimerRef.current !== null) {
      window.clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPreviewAudioSpeaking(false);
    previewVisemesRef.current = { ...SILENT_VISEMES };
    setPreviewState(next);

    if (next === 'SPEAKING') {
      const sampleLine =
        targetLang.sampleGreeting || `Hello! Let us practice ${targetLang.name} together.`;
      const canSynth =
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance !== 'undefined';

      const stopDemoSpeech = () => {
        if (previewTimerRef.current !== null) {
          window.clearInterval(previewTimerRef.current);
          previewTimerRef.current = null;
        }
        setPreviewAudioSpeaking(false);
        previewVisemesRef.current = { ...SILENT_VISEMES };
        setPreviewState('IDLE');
      };

      let charCursor = 0;
      setPreviewAudioSpeaking(true);
      previewTimerRef.current = window.setInterval(() => {
        const ch = sampleLine[charCursor % sampleLine.length] || 'a';
        previewVisemesRef.current = estimateVisemeForCharacter(ch, 0.78);
        charCursor += 1;
        if (!canSynth && charCursor >= 18) {
          stopDemoSpeech();
        }
      }, 95);

      if (canSynth) {
        try {
          const utt = new SpeechSynthesisUtterance(sampleLine);
          utt.lang = targetLang.bcp47;
          utt.onend = stopDemoSpeech;
          utt.onerror = stopDemoSpeech;
          window.speechSynthesis.speak(utt);
          window.setTimeout(stopDemoSpeech, 3600);
        } catch {
          window.setTimeout(stopDemoSpeech, 1800);
        }
      }
    }
  };

  return (
    <div data-testid="home-page" className="mx-auto max-w-6xl space-y-10 pb-8">
      {/* Flagship Hero with Animated LingoBot Stage */}
      <section className="grid items-stretch gap-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-12 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-col justify-between gap-6 lg:col-span-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src={WEBSITE_LOGO_URL}
                alt="WorldsLanguages.com logo"
                className="h-8 w-8 shrink-0 object-contain"
              />
              <p className="text-xs font-semibold tracking-wide text-blue-700 dark:text-blue-400">
                WorldsLanguages.com · {LANGUAGES.length} languages · Open free education
              </p>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Learn and communicate across languages
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Welcome, {profile.name}. WorldsLanguages is an online language learning platform designed to
              help people build practical language skills and communicate across languages. Choose
              your language pair and explore learning activities that support your goals.
            </p>
          </div>

          {/* Language Pair + Level Controls */}
          <div className="space-y-3">
            <div className="grid items-center gap-2.5 sm:grid-cols-[1fr_auto_1fr]">
              <button
                type="button"
                onClick={onOpenNativePicker}
                className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600"
              >
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Your native language
                </span>
                <span className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {nativeLang.name}{' '}
                  <span
                    dir={nativeLang.dir}
                    className="font-normal text-slate-500 dark:text-slate-400"
                  >
                    {nativeLang.nativeName}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={onSwapLanguages}
                aria-label="Swap native and target languages"
                className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onOpenTargetPicker}
                className="flex flex-col rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-left transition-colors hover:border-blue-300 hover:bg-blue-100/70 dark:border-blue-800/70 dark:bg-blue-950/40 dark:hover:border-blue-700"
              >
                <span className="text-[11px] text-blue-700 dark:text-blue-300">
                  Language you are learning
                </span>
                <span className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {targetLang.name}{' '}
                  <span
                    dir={targetLang.dir}
                    className="font-normal text-blue-700/80 dark:text-blue-300/80"
                  >
                    {targetLang.nativeName}
                  </span>
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="home-level-select"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Level:
                </label>
                <select
                  id="home-level-select"
                  value={level}
                  onChange={(e) => onChangeLevel(e.target.value as ProficiencyLevel)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  · {getSupportTierLabel(targetLang.supportTier)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="home-start-speaking-btn"
                  onClick={() => onNavigate('speaking')}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-blue-800 sm:text-sm dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Start Speaking</span>
                </button>
                <button
                  type="button"
                  data-testid="home-global-live-btn"
                  onClick={() => onNavigate('global-chat')}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-800 whitespace-nowrap transition-colors hover:bg-blue-100 dark:border-blue-800/80 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/50"
                >
                  <Video className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Global Live Call &amp; Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('chat')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AI Chat</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right visual: Live Animated LingoBot Stage + Interactive Expression Demo */}
        <div className="flex flex-col gap-3 lg:col-span-6">
          <RobotTutorStage
            tutorState={previewState}
            visemesRef={previewVisemesRef}
            isAudioSpeaking={previewAudioSpeaking}
            targetLangName={targetLang.name}
            compact
            onStartSpeaking={() => onNavigate('speaking')}
          />
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Preview tutor expressions">
            <span className="mr-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Preview reaction:
            </span>
            {ALL_ROBOT_TUTOR_STATES.map((st) => {
              const active = previewState === st;
              return (
                <button
                  key={st}
                  type="button"
                  data-testid={`home-robot-state-${st}`}
                  onClick={() => triggerPreviewState(st)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {PREVIEW_LABELS[st]}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Truthful 4-Column Activity Strip */}
      <section
        aria-label="Your real learning activity"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {[
          {
            label: 'Active streak',
            value: `${streakDays} ${streakDays === 1 ? 'day' : 'days'}`,
            sub: streakDays === 0 ? 'Complete 1 turn today to start' : 'Consecutive recorded days',
          },
          {
            label: 'Spoken today',
            value: `${todaySpeakingMinutes.toFixed(1)} min`,
            sub: `Daily goal: ${profile.dailyGoalMinutes} min`,
          },
          {
            label: 'Saved vocabulary',
            value: `${savedVocabCount}`,
            sub: savedVocabCount === 0 ? 'Save words from any session' : 'Ready for flashcards & quiz',
          },
          {
            label: 'Grammar completed',
            value: `${grammarCompletedCount}`,
            sub: 'Exercises answered in studio',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-[#111827]"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {stat.value}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{stat.sub}</p>
          </div>
        ))}
      </section>

      {/* Keep the homepage focused; detailed module information lives on /features/. */}
      <section
        aria-labelledby="home-explore-features"
        className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#111827]"
      >
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-400">
            One platform, many ways to learn
          </p>
          <h2
            id="home-explore-features"
            className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white"
          >
            Find the right way to practise
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Explore the learning areas available on WorldsLanguages, compare what each one is
            designed to help with, and open the activity that matches your current goal.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <a
              href="/features/"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Explore Platform Features
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href="/?view=profile"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              Sign in / Create account
            </a>
          </div>
        </div>
      </section>

      {/* Recent Real Sessions */}
      {recentSessions.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Recent speaking sessions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              View full progress
            </button>
          </div>
          <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
            {recentSessions.slice(0, 3).map((sess) => (
              <div
                key={sess.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {sess.scenarioTitle}
                  </p>
                  <p className="mt-0.5 truncate text-slate-500 dark:text-slate-400">
                    {sess.preview}
                  </p>
                </div>
                <div className="flex items-center gap-2 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  <span>{sess.turnCount} turns</span>
                  <span aria-hidden="true">·</span>
                  <span>{Math.max(1, Math.round(sess.durationSeconds / 60))}m</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(sess.endedAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* About Sajid Khan & WorldsLanguages.com Directly on Home */}
      <section
        data-testid="home-about-creator-section"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#111827]"
      >
        <div className="grid items-center gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-blue-700 uppercase dark:text-blue-400">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>About the Creator</span>
            </p>
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Sajid Khan
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                Class 10 Student · ~5 Years Coding Experience · Founder of WorldsLanguages.com
              </p>
            </div>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Hello everyone! My name is Sajid Khan. I am currently a Class 10 student, and my
              coding journey began around five years ago. I created WorldsLanguages.com with the
              vision of making speaking, grammar, vocabulary, and live global conversation free and
              accessible for learners around the world.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-900">
                <Award className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span>~5 Years Coding Experience</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-900">
                <BookOpen className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span>Free Global Education</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={WHATSAPP_CHANNEL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Follow WhatsApp Channel</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                data-testid="home-read-about-btn"
                onClick={() => onNavigate('about')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <span>Read Full Creator Story</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-xs dark:border-slate-700 dark:bg-slate-900">
              <img
                src={ABOUT_CREATOR_IMAGE_URL}
                alt="Sajid Khan — Creator of WorldsLanguages.com"
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] w-full object-cover object-top"
              />
            </div>
          </div>
        </div>
      </section>
<AdBanner />
      {/* Subtle Platform Attribution Bar */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span>WorldsLanguages.com · Built by Sajid Khan · Free multilingual speaking education</span>
        <button
          type="button"
          onClick={() => onNavigate('about')}
          className="font-medium text-blue-700 hover:underline dark:text-blue-400"
        >
          About &amp; Official Social Links
        </button>
      </footer>
    </div>
  );
}
