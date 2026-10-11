import { normalizeReturnIntent } from '@lms/types';

export function buildGoogleOAuthAuthorizationUrl(
  gateway: string,
  mode: 'login' | 'register',
  returnTo: string | null | undefined,
): string {
  const url = new URL('/auth/google', gateway);
  const safeReturnTo = normalizeReturnIntent(returnTo);
  if (safeReturnTo) url.searchParams.set('returnTo', safeReturnTo);
  if (mode === 'register') url.searchParams.set('origin', 'REGISTER');
  return url.toString();
}
