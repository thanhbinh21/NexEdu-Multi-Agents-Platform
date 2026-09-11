const COURSE_DETAIL_PATTERN = /^\/courses\/[a-z0-9-]+$/i;
const LEARN_PATTERN = /^\/learn\/[0-9a-f-]{36}(?:\/lesson\/[0-9a-f-]{36})?$/i;
const PAYMENT_CONTINUATION_PATTERN = /^\/dashboard\/orders(?:\/[0-9a-f-]{36})?$/i;

/** Accept only a relative, known learner destination. Never reflect arbitrary URLs. */
export function normalizeReturnIntent(value: string | null | undefined): string | null {
  if (!value || value.length > 300 || !value.startsWith('/') || value.startsWith('//')) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (decoded !== value || decoded.includes('\\') || decoded.includes('..') || decoded.startsWith('//')) return null;
  if (COURSE_DETAIL_PATTERN.test(value) || LEARN_PATTERN.test(value) || PAYMENT_CONTINUATION_PATTERN.test(value)) return value;
  return null;
}

export function loginDestination(role: string | undefined, returnTo: string | null | undefined): string {
  if (role?.toUpperCase() === 'ADMIN') return '/admin';
  if (role?.toUpperCase() === 'INSTRUCTOR' || role?.toUpperCase() === 'CREATOR') return '/studio';
  return normalizeReturnIntent(returnTo) || '/dashboard';
}

export function withReturnIntent(path: '/login' | '/register', returnTo: string): string {
  const safe = normalizeReturnIntent(returnTo);
  return safe ? `${path}?returnTo=${encodeURIComponent(safe)}` : path;
}
