import crypto from 'crypto';
import type { Request, Response } from 'express';

export const OAUTH_NONCE_COOKIE_NAME = 'lw_oauth_nonce';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 200;

interface PendingOAuthStateEntry {
  nonceHash: string;
  redirectUri: string;
  createdAt: number;
}

const g = globalThis as typeof globalThis & {
  __lwOAuthPendingStates?: Map<string, PendingOAuthStateEntry>;
};
if (!g.__lwOAuthPendingStates) {
  g.__lwOAuthPendingStates = new Map<string, PendingOAuthStateEntry>();
}

function getPendingStatesMap(): Map<string, PendingOAuthStateEntry> {
  if (!g.__lwOAuthPendingStates) {
    g.__lwOAuthPendingStates = new Map<string, PendingOAuthStateEntry>();
  }
  return g.__lwOAuthPendingStates;
}

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

export function isGoogleOAuthConfigured(): boolean {
  const id = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const secret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  return Boolean(
    id &&
      secret &&
      id !== 'MY_GOOGLE_CLIENT_ID' &&
      secret !== 'MY_GOOGLE_CLIENT_SECRET' &&
      id.length >= 10 &&
      secret.length >= 10
  );
}

export function resolveCanonicalAppUrl(req?: Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // Ignore malformed env APP_URL and check request headers
    }
  }
  if (req) {
    const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = xfProto || (req.secure ? 'https' : 'http');
    const xfHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const host = xfHost || req.header('host') || 'localhost:3000';
    return `${proto}://${host}`;
  }
  return 'http://localhost:3000';
}

export function getGoogleRedirectUri(req?: Request): string {
  return `${resolveCanonicalAppUrl(req)}/auth/callback`;
}

function pruneExpiredStates(map: Map<string, PendingOAuthStateEntry>, now: number): void {
  for (const [key, entry] of map.entries()) {
    if (now - entry.createdAt > OAUTH_STATE_TTL_MS) {
      map.delete(key);
    }
  }
  if (map.size > MAX_PENDING_STATES) {
    const keys = Array.from(map.keys());
    for (let i = 0; i < keys.length - MAX_PENDING_STATES; i += 1) {
      map.delete(keys[i]);
    }
  }
}

export function createOAuthState(redirectUri: string): { state: string; nonce: string } {
  const map = getPendingStatesMap();
  const now = Date.now();
  pruneExpiredStates(map, now);

  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');
  map.set(state, {
    nonceHash: sha256Hex(nonce),
    redirectUri,
    createdAt: now,
  });

  return { state, nonce };
}

export function consumeOAuthState(
  state: string,
  cookieNonce: string
): { valid: true; redirectUri: string } | { valid: false; reason: string } {
  const map = getPendingStatesMap();
  const cleanState = (state || '').trim();
  const cleanNonce = (cookieNonce || '').trim();
  if (!cleanState) {
    return { valid: false, reason: 'Missing OAuth state parameter.' };
  }

  const entry = map.get(cleanState);
  // Single-use delete immediately
  map.delete(cleanState);

  if (!entry) {
    return { valid: false, reason: 'OAuth state is expired or already used.' };
  }
  if (Date.now() - entry.createdAt > OAUTH_STATE_TTL_MS) {
    return { valid: false, reason: 'OAuth sign-in timed out. Please try again.' };
  }
  if (!cleanNonce || !timingSafeHexEqual(sha256Hex(cleanNonce), entry.nonceHash)) {
    return { valid: false, reason: 'OAuth browser session verification failed.' };
  }
  return { valid: true, redirectUri: entry.redirectUri };
}

export function setOAuthNonceCookie(res: Response, req: Request, nonce: string): void {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = req.secure || forwardedProto === 'https';
  // CRITICAL: No Partitioned flag so popup and cross-site preview iframe share the nonce cleanly
  const attrs = [
    `${OAUTH_NONCE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=600',
    ...(isHttps ? ['SameSite=None', 'Secure'] : ['SameSite=Lax']),
  ];
  res.append('Set-Cookie', attrs.join('; '));
}

export function clearOAuthNonceCookie(res: Response, req: Request): void {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = req.secure || forwardedProto === 'https';
  const attrs = [
    `${OAUTH_NONCE_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    ...(isHttps ? ['SameSite=None', 'Secure'] : ['SameSite=Lax']),
  ];
  res.append('Set-Cookie', attrs.join('; '));
}

export interface GoogleUserInfo {
  sub: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export async function exchangeGoogleCodeForUser(params: {
  code: string;
  redirectUri: string;
}): Promise<GoogleUserInfo> {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    throw new Error('Google Sign-In credentials are not configured on the server.');
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: params.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
    signal: AbortSignal.timeout(12_000),
  });

  if (!tokenRes.ok) {
    const errBody = await tokenRes.text().catch(() => '');
    throw new Error(`Google token exchange failed (${tokenRes.status})${errBody ? `: ${errBody.slice(0, 140)}` : ''}`);
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error('Google did not return an access token.');
  }

  const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    signal: AbortSignal.timeout(12_000),
  });

  if (!profileRes.ok) {
    throw new Error(`Failed to fetch Google user profile (${profileRes.status}).`);
  }

  const info = (await profileRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (!info.sub || !info.email) {
    throw new Error('Google profile did not include a verified email identity.');
  }

  return {
    sub: String(info.sub),
    email: String(info.email).trim().toLowerCase(),
    name: String(info.name || info.email.split('@')[0] || 'Learner').trim().slice(0, 80),
    emailVerified: Boolean(info.email_verified),
  };
}

export function renderOAuthCallbackHtml(params: {
  ok: boolean;
  error?: string;
  sessionToken?: string;
  userName?: string;
}): string {
  const safePayload = JSON.stringify({
    type: 'LINGOWORLD_GOOGLE_OAUTH_RESULT',
    ok: params.ok,
    error: params.error || null,
    sessionToken: params.sessionToken || null,
    userName: params.userName || null,
  }).replace(/</g, '\\u003c');

  const safeHeading = params.ok ? 'Google Sign-In Successful' : 'Google Sign-In Failed';
  const safeSubtitle = params.ok
    ? 'Returning you to WorldsLanguages.com...'
    : String(params.error || 'Authentication failed.')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeHeading} — WorldsLanguages.com</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      display: flex;
      min-height: 100vh;
      margin: 0;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 28px;
      max-width: 420px;
      text-align: center;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
    }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 14px; color: #475569; margin: 0 0 16px; line-height: 1.5; }
    button {
      background: #2563eb;
      color: #fff;
      border: 0;
      border-radius: 10px;
      padding: 10px 18px;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>${safeHeading}</h1>
    <p>${safeSubtitle}</p>
    <button type="button" onclick="window.close()">Close Window</button>
  </div>
  <script>
    (function () {
      var payload = ${safePayload};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, window.location.origin);
        }
      } catch (e) {}
      setTimeout(function () {
        try { window.close(); } catch (e) {}
      }, ${params.ok ? 250 : 2500});
    })();
  </script>
</body>
</html>`;
}
