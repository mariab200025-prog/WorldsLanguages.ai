export interface EmailDispatchResult {
  sent: boolean;
  configured: boolean;
  error?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isEmailDeliveryConfigured(): boolean {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  return apiKey.length >= 10 && !apiKey.startsWith('MY_');
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailDispatchResult> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!isEmailDeliveryConfigured()) {
    return {
      sent: false,
      configured: false,
      error:
        'Email delivery is not configured yet (missing RESEND_API_KEY on server). Please ask the administrator to configure RESEND_API_KEY and EMAIL_FROM.',
    };
  }

  const from = (process.env.EMAIL_FROM || 'WorldsLanguages.com <onboarding@resend.dev>').trim();

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        sent: false,
        configured: true,
        error: `Email service returned HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`,
      };
    }

    return { sent: true, configured: true };
  } catch (err) {
    return {
      sent: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Unable to reach email service.',
    };
  }
}

export function buildVerificationEmailContent(params: {
  userName: string;
  verifyUrl: string;
  tokenCode: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.userName || 'Learner');
  const safeUrl = escapeHtml(params.verifyUrl);
  const safeCode = escapeHtml(params.tokenCode.trim().toUpperCase());

  return {
    subject: `${safeCode} is your WorldsLanguages.com verification code`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff;">
        <h2 style="margin: 0 0 12px; color: #1d4ed8;">Verify your WorldsLanguages.com account</h2>
        <p style="line-height: 1.6;">Hi ${safeName},</p>
        <p style="line-height: 1.6;">Enter this 6-character verification code in your WorldsLanguages.com Profile page to confirm your email address:</p>
        <div style="margin: 22px 0; padding: 18px 20px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; text-align: center;">
          <div style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 30px; font-weight: 700; letter-spacing: 0.28em; color: #1e3a8a;">
            ${safeCode}
          </div>
          <p style="margin: 8px 0 0; font-size: 12px; color: #475569;">Valid for 10 minutes · Single-use code</p>
        </div>
        <p style="margin: 18px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 11px 20px; border-radius: 10px; font-weight: 600;">
            Or Click to Verify Automatically
          </a>
        </p>
        <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
          This verification code expires in 10 minutes. If you did not create a WorldsLanguages.com account, you can safely ignore this email.
        </p>
      </div>
    `,
    text: `Hi ${params.userName || 'Learner'},\n\nYour WorldsLanguages.com verification code is: ${params.tokenCode.trim().toUpperCase()}\n\nThis 6-character code expires in 10 minutes.\nOr click this link to verify automatically:\n${params.verifyUrl}\n`,
  };
}

export async function sendVerificationEmail(params: {
  to: string;
  userName: string;
  verifyUrl: string;
  tokenCode: string;
}): Promise<EmailDispatchResult> {
  const content = buildVerificationEmailContent(params);
  return sendTransactionalEmail({
    to: params.to,
    ...content,
  });
}

export function buildWelcomeEmailContent(params: {
  userName: string;
  appUrl?: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.userName || 'Learner');
  const safeAppUrl = escapeHtml((params.appUrl || 'https://worldslanguages.com').trim());

  return {
    subject: 'Welcome to WorldsLanguages.com!',
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff;">
        <h2 style="margin: 0 0 12px; color: #1d4ed8;">Welcome to WorldsLanguages.com!</h2>
        <p style="line-height: 1.6;">Hi ${safeName},</p>
        <p style="line-height: 1.6;">
          Thank you for joining <strong>WorldsLanguages.com</strong>—a global AI-powered language learning platform built to make language learning accessible, clear, and practical for learners worldwide.
        </p>
        <p style="line-height: 1.6; margin-bottom: 8px;">Here is what you can practice right away:</p>
        <ul style="line-height: 1.7; color: #334155; padding-left: 20px; margin: 0 0 18px;">
          <li><strong>AI Speaking Practice:</strong> Real-time voice conversations with our interactive tutor and selectable voices.</li>
          <li><strong>Grammar Studio:</strong> Structured rules, examples, common mistakes, and interactive practice across 15 core grammar topics.</li>
          <li><strong>Vocabulary Generator:</strong> Custom word sets with pronunciations, example sentences, native translations, and flashcards.</li>
          <li><strong>Interactive Quizzes:</strong> Custom-length quizzes with instant feedback and spoken audio replay.</li>
          <li><strong>Multilingual Chat &amp; Global Community:</strong> Practice writing, translations, and connect with fellow learners.</li>
        </ul>
        <p style="margin: 20px 0;">
          <a href="${safeAppUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 11px 20px; border-radius: 10px; font-weight: 600;">
            Start Learning on WorldsLanguages.com
          </a>
        </p>
        <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
          Your preferences, saved vocabulary, and quiz progress stay synced to your WorldsLanguages.com account.
        </p>
      </div>
    `,
    text: `Welcome to WorldsLanguages.com!\n\nHi ${params.userName || 'Learner'},\n\nThank you for joining WorldsLanguages.com—our global AI-powered platform for accessible language learning.\n\nStart exploring:\n- AI Speaking Practice with selectable voices\n- Grammar Studio with rules, mistakes, and exercises\n- Vocabulary Generator with native translations & flashcards\n- Interactive Quizzes with score tracking & audio\n- Multilingual AI Chat and Global Live Chat\n\nVisit: ${params.appUrl || 'https://worldslanguages.com'}\n`,
  };
}

export async function sendWelcomeEmail(params: {
  to: string;
  userName: string;
  appUrl?: string;
}): Promise<EmailDispatchResult> {
  const content = buildWelcomeEmailContent(params);
  return sendTransactionalEmail({
    to: params.to,
    ...content,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  userName: string;
  resetUrl: string;
  tokenCode: string;
}): Promise<EmailDispatchResult> {
  const safeName = escapeHtml(params.userName || 'Learner');
  const safeUrl = escapeHtml(params.resetUrl);
  const safeCode = escapeHtml(params.tokenCode);

  return sendTransactionalEmail({
    to: params.to,
    subject: 'Reset your WorldsLanguages.com password',
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="margin: 0 0 12px; color: #1e40af;">WorldsLanguages.com Password Reset</h2>
        <p>Hi ${safeName},</p>
        <p>We received a request to reset the password for your WorldsLanguages.com account.</p>
        <p style="margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 10px; font-weight: 600;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 13px; color: #475569;">Or paste this reset token in the Reset Password screen:</p>
        <pre style="background: #f1f5f9; padding: 12px; border-radius: 8px; font-size: 13px; word-break: break-all;">${safeCode}</pre>
        <p style="font-size: 12px; color: #64748b;">This reset token expires in 60 minutes. If you did not request a password reset, ignore this email.</p>
      </div>
    `,
    text: `Hi ${params.userName || 'Learner'},\n\nReset your WorldsLanguages.com password:\n${params.resetUrl}\n\nOr enter reset token:\n${params.tokenCode}\n\nThis token expires in 60 minutes.`,
  });
}
