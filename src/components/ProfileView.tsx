import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Mail,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { normalizeOtpCodeInput } from '../utils/learningUtils';
import {
  fetchAuthSession,
  fetchGoogleAuthUrl,
  loginUserAccount,
  logoutUserAccount,
  recoverUserAccountPassword,
  registerUserAccount,
  requestPasswordResetEmail,
  resendVerificationEmail,
  resetPasswordWithEmailToken,
  setClientSessionToken,
  updateServerUserProfile,
  verifyUserEmail,
} from '../services/apiClient';
import type {
  AuthUserSummary,
  LanguageConfig,
  NavView,
  ProficiencyLevel,
  UserProfile,
  UserProvidersSnapshot,
} from '../types';

const LEVELS: ProficiencyLevel[] = [
  'Beginner',
  'Elementary',
  'Intermediate',
  'Upper Intermediate',
  'Advanced',
];

interface ProfileViewProps {
  profile: UserProfile;
  isSignedIn: boolean;
  authUser: AuthUserSummary | null;
  nativeLang: LanguageConfig;
  targetLang: LanguageConfig;
  googleOAuthConfigured?: boolean;
  emailDeliveryConfigured?: boolean;
  initialResetToken?: string | null;
  initialAuthNotice?: { type: 'ok' | 'error'; text: string } | null;
  onClearInitialAuthNotice?: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onAuthSessionChanged: (
    user: AuthUserSummary | null,
    snapshot: UserProvidersSnapshot
  ) => void;
  onOpenNativePicker: () => void;
  onOpenTargetPicker: () => void;
  onNavigate?: (view: NavView) => void;
}

export function ProfileView({
  profile,
  isSignedIn,
  authUser,
  nativeLang,
  targetLang,
  googleOAuthConfigured = false,
  emailDeliveryConfigured = false,
  initialResetToken = null,
  initialAuthNotice = null,
  onClearInitialAuthNotice,
  onUpdateProfile,
  onAuthSessionChanged,
  onOpenNativePicker,
  onOpenTargetPicker,
  onNavigate,
}: ProfileViewProps) {
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'recover'>(
    initialResetToken ? 'recover' : 'login'
  );
  const [recoverMode, setRecoverMode] = useState<'email' | 'code'>('email');
  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio);
  const [goal, setGoal] = useState(profile.dailyGoalMinutes);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Auth form fields
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [resetTokenInput, setResetTokenInput] = useState(initialResetToken || '');
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [authMsg, setAuthMsg] = useState<{ type: 'error' | 'ok'; text: string } | null>(
    initialAuthNotice
  );
  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState<string | null>(null);

  const popupPollRef = useRef<number | null>(null);

  useEffect(() => {
    setName(profile.name);
    setBio(profile.bio);
    setGoal(profile.dailyGoalMinutes);
  }, [profile.name, profile.bio, profile.dailyGoalMinutes]);

  useEffect(() => {
    if (initialResetToken) {
      setAuthTab('recover');
      setRecoverMode('email');
      setResetTokenInput(initialResetToken);
    }
  }, [initialResetToken]);

  useEffect(() => {
    if (initialAuthNotice) {
      setAuthMsg(initialAuthNotice);
    }
  }, [initialAuthNotice]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | {
            type?: string;
            ok?: boolean;
            error?: string;
            sessionToken?: string;
            userName?: string;
          }
        | undefined;
      if (!data || data.type !== 'LINGOWORLD_GOOGLE_OAUTH_RESULT') return;

      if (popupPollRef.current !== null) {
        window.clearInterval(popupPollRef.current);
        popupPollRef.current = null;
      }
      setGoogleBusy(false);

      if (!data.ok) {
        setAuthMsg({
          type: 'error',
          text: data.error || 'Google sign-in did not complete.',
        });
        return;
      }

      if (data.sessionToken) {
        setClientSessionToken(data.sessionToken);
      }

      void fetchAuthSession()
        .then((res) => {
          if (res.authenticated && res.user) {
            onAuthSessionChanged(res.user, res.snapshot);
            setName(res.user.name);
            setAuthMsg({
              type: 'ok',
              text: `Signed in with Google as ${res.user.name}.`,
            });
          } else {
            setAuthMsg({
              type: 'error',
              text: 'Google sign-in completed, but session could not be restored.',
            });
          }
        })
        .catch(() => {
          setAuthMsg({
            type: 'error',
            text: 'Could not refresh session after Google sign-in.',
          });
        });
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      if (popupPollRef.current !== null) {
        window.clearInterval(popupPollRef.current);
        popupPollRef.current = null;
      }
    };
  }, [onAuthSessionChanged]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;
    setSavingProfile(true);
    try {
      onUpdateProfile({
        name: trimmedName,
        bio: bio.trim(),
        dailyGoalMinutes: Math.max(5, Math.min(180, Number(goal) || 15)),
      });
      if (isSignedIn) {
        await updateServerUserProfile({
          name: trimmedName,
          nativeLangCode: profile.nativeLangCode,
          targetLangCode: profile.targetLangCode,
          level: profile.level,
        });
      }
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2200);
    } catch {
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2200);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthMsg(null);
    onClearInitialAuthNotice?.();
    setGoogleBusy(true);
    try {
      const { url } = await fetchGoogleAuthUrl();
      const popup = window.open(url, 'lingoworld_google_oauth', 'width=520,height=640,popup=yes');
      if (!popup) {
        setGoogleBusy(false);
        setAuthMsg({
          type: 'error',
          text: 'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.',
        });
        return;
      }
      if (popupPollRef.current !== null) {
        window.clearInterval(popupPollRef.current);
      }
      popupPollRef.current = window.setInterval(() => {
        if (popup.closed) {
          if (popupPollRef.current !== null) {
            window.clearInterval(popupPollRef.current);
            popupPollRef.current = null;
          }
          setGoogleBusy(false);
        }
      }, 450);
    } catch (err) {
      setGoogleBusy(false);
      setAuthMsg({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Google Sign-In is currently unavailable on this server.',
      });
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    onClearInitialAuthNotice?.();
    const cleanEmail = authEmail.trim().toLowerCase();
    const cleanName = authName.trim();
    if (!cleanName || !cleanEmail || authPassword.length < 6) {
      setAuthMsg({
        type: 'error',
        text: 'Enter your full name, a valid email, and a password of at least 6 characters.',
      });
      return;
    }

    setAuthBusy(true);
    try {
      const res = await registerUserAccount({
        name: cleanName,
        email: cleanEmail,
        password: authPassword,
        nativeLangCode: profile.nativeLangCode,
        targetLangCode: profile.targetLangCode,
        level: profile.level,
      });
      if (res.user) {
        onAuthSessionChanged(res.user, res.snapshot);
        setName(res.user.name);
      }
      if (res.recoveryCode) {
        setIssuedRecoveryCode(res.recoveryCode);
      }
      setAuthPassword('');
      setAuthMsg({
        type: 'ok',
        text: res.verificationEmailSent
          ? 'Account created and signed in! Check your inbox for your 6-character verification code.'
          : 'Account created and signed in cleanly. Your progress syncs automatically.',
      });
    } catch (err) {
      setAuthMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not create account.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    onClearInitialAuthNotice?.();
    const cleanEmail = authEmail.trim().toLowerCase();
    if (!cleanEmail || !authPassword) {
      setAuthMsg({ type: 'error', text: 'Enter both your email and password.' });
      return;
    }

    setAuthBusy(true);
    try {
      const res = await loginUserAccount({
        email: cleanEmail,
        password: authPassword,
      });
      if (res.user) {
        onAuthSessionChanged(res.user, res.snapshot);
        setName(res.user.name);
      }
      setAuthPassword('');
      setIssuedRecoveryCode(null);
      setAuthMsg({ type: 'ok', text: `Signed in as ${res.user?.name || cleanEmail}.` });
    } catch (err) {
      setAuthMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Invalid email or password.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRecoverWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    const cleanEmail = authEmail.trim().toLowerCase();
    if (!cleanEmail || !recoveryInput.trim() || newPassword.length < 6) {
      setAuthMsg({
        type: 'error',
        text: 'Enter your email, recovery code, and a new password (min 6 chars).',
      });
      return;
    }

    setAuthBusy(true);
    try {
      const res = await recoverUserAccountPassword({
        email: cleanEmail,
        recoveryCode: recoveryInput.trim().toUpperCase(),
        newPassword,
      });
      if (res.newRecoveryCode) {
        setIssuedRecoveryCode(res.newRecoveryCode);
      }
      setNewPassword('');
      setRecoveryInput('');
      setAuthTab('login');
      setAuthMsg({ type: 'ok', text: 'Password updated. Sign in with your new password.' });
    } catch (err) {
      setAuthMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Email or recovery code did not match.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    const cleanEmail = authEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setAuthMsg({ type: 'error', text: 'Enter the email address for your account.' });
      return;
    }

    setAuthBusy(true);
    try {
      const res = await requestPasswordResetEmail(cleanEmail);
      if (res.configured === false) {
        setAuthMsg({
          type: 'error',
          text:
            res.error ||
            'Email delivery is not configured on this server yet. Use your backup recovery code instead.',
        });
      } else {
        setAuthMsg({
          type: 'ok',
          text:
            res.message ||
            'If an account exists for that email, a password reset link has been sent.',
        });
      }
    } catch (err) {
      setAuthMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not request password reset email.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleConfirmResetToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    if (!resetTokenInput.trim() || newPassword.length < 6) {
      setAuthMsg({
        type: 'error',
        text: 'Enter the reset token from your email and a new password (min 6 chars).',
      });
      return;
    }

    setAuthBusy(true);
    try {
      const res = await resetPasswordWithEmailToken({
        token: resetTokenInput.trim(),
        newPassword,
      });
      if (res.user) {
        onAuthSessionChanged(res.user, res.snapshot);
        setName(res.user.name);
      }
      setResetTokenInput('');
      setNewPassword('');
      onClearInitialAuthNotice?.();
      setAuthTab('login');
      setAuthMsg({ type: 'ok', text: 'Password reset and signed in cleanly.' });
    } catch (err) {
      setAuthMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Reset token is invalid or expired.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setAuthMsg(null);
    setVerifyBusy(true);
    try {
      const res = await resendVerificationEmail();
      if (res.alreadyVerified) {
        const refreshed = await fetchAuthSession();
        if (refreshed.user) onAuthSessionChanged(refreshed.user, refreshed.snapshot);
        setAuthMsg({ type: 'ok', text: 'Your email address is already verified.' });
      } else if (res.sent) {
        setAuthMsg({ type: 'ok', text: 'Verification email sent. Check your inbox.' });
      } else {
        setAuthMsg({
          type: 'error',
          text:
            res.error ||
            'Email delivery is not configured on this server yet.',
        });
      }
    } catch (err) {
      setAuthMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not resend verification email.',
      });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleVerifyWithToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTokenInput.trim()) return;
    setVerifyBusy(true);
    setAuthMsg(null);
    try {
      const res = await verifyUserEmail(verifyTokenInput.trim());
      if (res.user) {
        const refreshed = await fetchAuthSession();
        onAuthSessionChanged(res.user, refreshed.snapshot);
      }
      setVerifyTokenInput('');
      setAuthMsg({ type: 'ok', text: 'Email verified successfully.' });
    } catch (err) {
      setAuthMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Verification token is invalid or expired.',
      });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      const res = await logoutUserAccount();
      onAuthSessionChanged(null, res.snapshot);
      setIssuedRecoveryCode(null);
      setAuthMsg({ type: 'ok', text: 'Signed out cleanly.' });
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div data-testid="profile-page" className="mx-auto max-w-4xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Profile &amp; Account
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Manage your learning profile, Google Sign-In, email verification, and progress sync.
          </p>
        </div>
        {isSignedIn && (
          <button
            type="button"
            data-testid="profile-signout-btn"
            disabled={authBusy}
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        )}
      </div>

      {/* Account Privacy Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
        <p>
          Sign in with email or Google to keep your saved vocabulary, speaking history, and Global
          Live Chat identity synced safely across sessions.
        </p>
      </div>

      {issuedRecoveryCode && (
        <div
          data-testid="issued-recovery-code"
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-200"
        >
          Save your backup recovery code safely:{' '}
          <strong className="font-mono">{issuedRecoveryCode}</strong>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Profile Preferences Editor */}
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-[#111827]"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Learner profile</h2>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-name"
              className="text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              Display name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-bio"
              className="text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              Learning goal or note
            </label>
            <textarea
              id="profile-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g. Preparing for travel, university interview, or daily speaking confidence..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onOpenNativePicker}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900"
            >
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Native language
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {nativeLang.name}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenTargetPicker}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900"
            >
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Target language
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {targetLang.name}
              </span>
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="profile-level"
                className="text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Proficiency level
              </label>
              <select
                id="profile-level"
                value={profile.level}
                onChange={(e) => onUpdateProfile({ level: e.target.value as ProficiencyLevel })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="profile-goal"
                className="text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Daily goal (minutes)
              </label>
              <input
                id="profile-goal"
                type="number"
                min={5}
                max={180}
                value={goal}
                onChange={(e) => setGoal(parseInt(e.target.value, 10) || 15)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {savingProfile ? 'Saving...' : 'Save profile'}
            </button>
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                Saved
              </span>
            )}
          </div>
        </form>

        {/* Server Account Authentication Card */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-[#111827]">
          {isSignedIn && authUser ? (
            <div data-testid="active-account-card" className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Signed in {authUser.authProvider === 'google' ? 'with Google' : ''}
                  </p>
                  <span
                    data-testid="email-verification-badge"
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                      authUser.emailVerified
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                  >
                    {authUser.emailVerified ? (
                      <>
                        <MailCheck className="h-3 w-3" aria-hidden="true" />
                        <span>Email verified</span>
                      </>
                    ) : (
                      <>
                        <Mail className="h-3 w-3" aria-hidden="true" />
                        <span>Email unverified</span>
                      </>
                    )}
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {authUser.name}
                </h2>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {authUser.email}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Member since {new Date(authUser.createdAt).toLocaleDateString()}
                </p>
              </div>

              {authMsg && (
                <p
                  role="alert"
                  data-testid="auth-status-message"
                  className={`rounded-lg px-3 py-2 text-xs ${
                    authMsg.type === 'error'
                      ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                      : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  }`}
                >
                  {authMsg.text}
                </p>
              )}

              {!authUser.emailVerified && (
                <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/25">
                  <div>
                    <p className="font-medium text-amber-950 dark:text-amber-200">
                      Verify your email address
                    </p>
                    <p className="mt-0.5 text-[11px] text-amber-900/80 dark:text-amber-200/80">
                      Enter the 6-character code sent to your email (valid for 10 minutes, up to 5 attempts).
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="resend-verification-btn"
                    disabled={verifyBusy}
                    onClick={() => void handleResendVerification()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50 dark:bg-amber-600 dark:hover:bg-amber-500"
                  >
                    {verifyBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                    <span>
                      {emailDeliveryConfigured ? 'Resend verification code' : 'Send verification code'}
                    </span>
                  </button>
                  <form onSubmit={(e) => void handleVerifyWithToken(e)} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="text"
                      autoCapitalize="characters"
                      maxLength={6}
                      value={verifyTokenInput}
                      onChange={(e) => setVerifyTokenInput(normalizeOtpCodeInput(e.target.value))}
                      placeholder="6-CHAR CODE"
                      aria-label="6-character verification code"
                      data-testid="email-otp-input"
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tracking-widest uppercase text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={!verifyTokenInput.trim()}
                      onClick={() => {
                        if (!verifyTokenInput.trim() || typeof navigator === 'undefined' || !navigator.clipboard) return;
                        void navigator.clipboard.writeText(verifyTokenInput.trim()).then(() => {
                          setCopiedOtp(true);
                          window.setTimeout(() => setCopiedOtp(false), 1800);
                        }).catch(() => {});
                      }}
                      title="Copy entered verification code"
                      aria-label="Copy verification code"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {copiedOtp ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                      <span className="hidden sm:inline">{copiedOtp ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="submit"
                      disabled={verifyBusy || !verifyTokenInput.trim()}
                      className="h-8 rounded-lg bg-slate-900 px-3 text-[11px] font-semibold text-white disabled:opacity-50 dark:bg-slate-700"
                    >
                      Verify
                    </button>
                  </form>
                </div>
              )}

              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('speaking')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Go to Live Speaking Room</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div
                className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900"
                role="tablist"
              >
                {[
                  { id: 'login' as const, label: 'Sign in' },
                  { id: 'register' as const, label: 'Create account' },
                  { id: 'recover' as const, label: 'Recover' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    data-testid={`auth-tab-${t.id}`}
                    aria-selected={authTab === t.id}
                    onClick={() => {
                      setAuthTab(t.id);
                      setAuthMsg(null);
                    }}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                      authTab === t.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Google OAuth Button */}
              {authTab !== 'recover' && (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    data-testid="google-signin-btn"
                    disabled={googleBusy || authBusy}
                    onClick={() => void handleGoogleSignIn()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    {googleBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.22 7.21 24 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.02 14.03c-.25-.74-.39-1.53-.39-2.34s.14-1.6.39-2.34V6.21H1.01C.37 7.49 0 8.95 0 11.69s.37 4.2 1.01 5.48l4.01-3.14z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.79 0 3.4.62 4.67 1.82l3.5-3.5C18.07 1.19 15.29 0 12 0 7.21 0 3.05 2.78 1.01 6.21l4.01 3.14C6 6.94 8.75 4.75 12 4.75z"
                        />
                      </svg>
                    )}
                    <span>Continue with Google</span>
                  </button>
                  {!googleOAuthConfigured && (
                    <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
                      Google Sign-In activates once Google OAuth credentials are configured.
                    </p>
                  )}
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                    <span className="px-2.5 text-[11px] text-slate-400">or with email</span>
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                  </div>
                </div>
              )}

              {authMsg && (
                <p
                  role="alert"
                  data-testid="auth-status-message"
                  className={`rounded-lg px-3 py-2 text-xs ${
                    authMsg.type === 'error'
                      ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                      : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  }`}
                >
                  {authMsg.text}
                </p>
              )}

              {authTab === 'login' && (
                <form onSubmit={(e) => void handleLogin(e)} className="space-y-3">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      Email
                    </label>
                    <input
                      id="login-email"
                      data-testid="login-email-input"
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="login-pass"
                      className="text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      Password
                    </label>
                    <div className="relative mt-1 flex items-center">
                      <input
                        id="login-pass"
                        data-testid="login-password-input"
                        type={showAuthPassword ? 'text' : 'password'}
                        required
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-10 pl-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowAuthPassword((v) => !v)}
                        className="absolute right-2 flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        {showAuthPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('recover');
                        setRecoverMode('email');
                        setAuthMsg(null);
                      }}
                      className="text-[11px] font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <button
                    type="submit"
                    data-testid="login-submit-btn"
                    disabled={authBusy}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    {authBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    <span>Sign in</span>
                  </button>
                </form>
              )}

              {authTab === 'register' && (
                <form onSubmit={(e) => void handleRegister(e)} className="space-y-3">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      Full name
                    </label>
                    <input
                      id="reg-name"
                      data-testid="register-name-input"
                      type="text"
                      required
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-email"
                      className="text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      Email
                    </label>
                    <input
                      id="reg-email"
                      data-testid="register-email-input"
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-pass"
                      className="text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      Password (min 6 chars)
                    </label>
                    <div className="relative mt-1 flex items-center">
                      <input
                        id="reg-pass"
                        data-testid="register-password-input"
                        type={showAuthPassword ? 'text' : 'password'}
                        minLength={6}
                        required
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-10 pl-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowAuthPassword((v) => !v)}
                        className="absolute right-2 flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        {showAuthPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    data-testid="register-submit-btn"
                    disabled={authBusy}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    {authBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    <span>Create free account</span>
                  </button>
                </form>
              )}

              {authTab === 'recover' && (
                <div className="space-y-3">
                  <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setRecoverMode('email')}
                      className={`flex-1 rounded-md py-1 font-medium ${
                        recoverMode === 'email'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Email Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecoverMode('code')}
                      className={`flex-1 rounded-md py-1 font-medium ${
                        recoverMode === 'code'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Recovery Code
                    </button>
                  </div>

                  {recoverMode === 'email' ? (
                    <div className="space-y-4">
                      <form onSubmit={(e) => void handleSendResetEmail(e)} className="space-y-2.5">
                        <div>
                          <label
                            htmlFor="forgot-email"
                            className="text-xs font-medium text-slate-700 dark:text-slate-200"
                          >
                            Account email
                          </label>
                          <input
                            id="forgot-email"
                            data-testid="forgot-password-email-input"
                            type="email"
                            required
                            value={authEmail}
                            onChange={(e) => setAuthEmail(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          data-testid="send-reset-email-btn"
                          disabled={authBusy}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                        >
                          {authBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          <span>Send password reset link</span>
                        </button>
                      </form>

                      <form
                        onSubmit={(e) => void handleConfirmResetToken(e)}
                        className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800"
                      >
                        <div>
                          <label
                            htmlFor="reset-token-input"
                            className="text-xs font-medium text-slate-700 dark:text-slate-200"
                          >
                            Reset token (from email link)
                          </label>
                          <input
                            id="reset-token-input"
                            data-testid="reset-token-input"
                            type="text"
                            required
                            value={resetTokenInput}
                            onChange={(e) => setResetTokenInput(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="reset-new-pass"
                            className="text-xs font-medium text-slate-700 dark:text-slate-200"
                          >
                            New password (min 6 chars)
                          </label>
                          <input
                            id="reset-new-pass"
                            data-testid="reset-new-password-input"
                            type="password"
                            minLength={6}
                            required
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          data-testid="confirm-reset-token-btn"
                          disabled={authBusy}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600"
                        >
                          <span>Update password</span>
                        </button>
                      </form>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleRecoverWithCode(e)} className="space-y-3">
                      <div>
                        <label
                          htmlFor="rec-email"
                          className="text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          Account email
                        </label>
                        <input
                          id="rec-email"
                          type="email"
                          required
                          value={authEmail}
                          onChange={(e) => setAuthEmail(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="rec-code"
                          className="text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          Recovery code (e.g. LW-XXXX-XXXX)
                        </label>
                        <input
                          id="rec-code"
                          type="text"
                          required
                          value={recoveryInput}
                          onChange={(e) => setRecoveryInput(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="rec-pass"
                          className="text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          New password
                        </label>
                        <input
                          id="rec-pass"
                          type="password"
                          minLength={6}
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        {authBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        <span>Reset password</span>
                      </button>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
