
import { normalizeReturnIntent } from './return-intent.js';

/** Bind PKCE cookies to their state so separate OAuth tabs cannot overwrite each other. */
export function googleOAuthPkceCookieName(state: string | null | undefined): string | null {
  if (!state || !/^[A-Za-z0-9_-]{1,128}$/.test(state)) return null;
  return `oauth_google_pkce_${state}`;
}

export type GoogleOAuthOrigin = 'LOGIN' | 'REGISTER';

/** OAuth origin only selects a safe recovery surface; callback URLs never supply it. */
export function normalizeGoogleOAuthOrigin(value: unknown): GoogleOAuthOrigin {
  return value === 'REGISTER' ? 'REGISTER' : 'LOGIN';
}

export interface GoogleSignupDraft {
  name: string;
  email: string;
}

/** Keep only bounded, non-secret registration fields across a Google redirect. */
export function sanitizeGoogleSignupDraft(value: unknown): GoogleSignupDraft | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.name !== 'string' || typeof candidate.email !== 'string') return null;
  const name = candidate.name;
  const email = candidate.email.trim().toLowerCase();
  if (name.length > 200 || email.length > 320) return null;
  return { name, email };
}

export function googleOAuthFailureHref(
  origin: unknown,
  reason: 'cancelled' | 'callback_failed',
  returnTo: string | null,
  link = false,
): string {
  const safeReturnTo = normalizeReturnIntent(returnTo);
  if (link) {
    const url = new URL(safeReturnTo || '/profile?tab=security', 'https://nexedu.invalid');
    url.searchParams.set('oauthError', reason === 'cancelled' ? 'google_link_cancelled' : 'google_link_failed');
    return `${url.pathname}${url.search}`;
  }

  const url = new URL(normalizeGoogleOAuthOrigin(origin) === 'REGISTER' ? '/register' : '/login', 'https://nexedu.invalid');
  url.searchParams.set('oauthError', reason);
  if (safeReturnTo) url.searchParams.set('returnTo', safeReturnTo);
  return `${url.pathname}${url.search}`;
}
