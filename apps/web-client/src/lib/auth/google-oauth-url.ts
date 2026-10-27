import { normalizeReturnIntent } from '@lms/types';

export function buildGoogleOAuthAuthorizationUrl(
  gateway: string,
  mode: 'login' | 'register',
  returnTo: string | null | undefined,
  rememberMe = false,
): string {
  const url = new URL('/auth/google', gateway);
  const safeReturnTo = normalizeReturnIntent(returnTo);
  if (safeReturnTo) url.searchParams.set('returnTo', safeReturnTo);
  if (mode === 'register') url.searchParams.set('origin', 'REGISTER');
  if (mode === 'login') url.searchParams.set('rememberMe', String(rememberMe));
  return url.toString();
}
