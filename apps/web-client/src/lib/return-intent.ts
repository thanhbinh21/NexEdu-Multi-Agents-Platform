const COURSE_LIST_PATTERN = /^\/courses(?:\?[^#\\]{0,240})?$/i;
const COURSE_DETAIL_PATTERN = /^\/courses\/[a-z0-9-]+(?:\?returnTo=\/dashboard(?:\?resume=goal)?)?$/i;
const LEARN_PATTERN = /^\/learn\/[0-9a-f-]{36}(?:\/lesson\/[a-z0-9_-]{1,160})?$/i;
const LEARNING_UNIT_PATTERN = /^\/learn\/unit\/[0-9a-f-]{36}(?:\?[^#\\]{0,240})?$/i;
const LEARNING_PACK_PATTERN = /^\/learning-packs(?:\/[a-z0-9_-]+)?(?:\?[^#\\]{0,240})?$/i;
const TECHNOLOGY_PATTERN = /^\/technology(?:\?[^#\\]{0,240})?$/i;
const TECHNOLOGY_DETAIL_PATTERN = /^\/technology\/[a-z0-9-]+$/i;
const INSTRUCTOR_PATTERN = /^\/instructors(?:\/[a-z0-9-]+)?(?:\?[^#\\]{0,240})?$/i;
const PAYMENT_CONTINUATION_PATTERN = /^\/dashboard\/orders(?:\/[0-9a-f-]{36})?$/i;
const COMMUNITY_CONTINUATION_PATTERN = /^\/community(?:\/new|\/threads\/[a-z0-9_-]+)?(?:\?[^#\\]{0,200})?$/i;
const GOAL_CONTINUATION_PATTERN = /^\/dashboard\?resume=goal$/i;

/** Accept only a relative, known learner destination. Never reflect arbitrary URLs. */
export function normalizeReturnIntent(value: string | null | undefined): string | null {
  return normalizeContinuation(value, 0);
}

function normalizeContinuation(value: string | null | undefined, depth: number): string | null {
  if (depth > 3) return null;
  if (!value || value.length > 2048 || !value.startsWith('/') || value.startsWith('//')) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (decoded.includes('\\') || decoded.includes('..') || decoded.startsWith('//') || /[\u0000-\u001f]/.test(decoded)) return null;
  const parsed = new URL(value, 'https://nexedu.invalid');
  if (parsed.origin !== 'https://nexedu.invalid' || parsed.hash || parsed.pathname.includes('%')) return null;
  if (parsed.searchParams.getAll('returnTo').length > 1) return null;
  const nested = parsed.searchParams.get('returnTo');
  if (nested && !normalizeContinuation(nested, depth + 1)) return null;
  const route = parsed.pathname;
  const known = COURSE_LIST_PATTERN.test(route) || COURSE_DETAIL_PATTERN.test(route) || LEARN_PATTERN.test(route) || LEARNING_UNIT_PATTERN.test(route) || LEARNING_PACK_PATTERN.test(route) || TECHNOLOGY_PATTERN.test(route) || TECHNOLOGY_DETAIL_PATTERN.test(route) || INSTRUCTOR_PATTERN.test(route) || PAYMENT_CONTINUATION_PATTERN.test(route) || COMMUNITY_CONTINUATION_PATTERN.test(route) || route === '/dashboard' || route === '/support';
  if (known) return value;
  return null;
}

export function loginDestination(role: string | undefined, returnTo: string | null | undefined): string {
  const safeReturnTo = normalizeReturnIntent(returnTo);
  if (safeReturnTo) return safeReturnTo;
  if (role?.toUpperCase() === 'ADMIN') return '/admin';
  if (role?.toUpperCase() === 'INSTRUCTOR' || role?.toUpperCase() === 'CREATOR') return '/studio';
  return '/dashboard';
}

export function withReturnIntent(path: '/login' | '/register', returnTo: string): string {
  const safe = normalizeReturnIntent(returnTo);
  return safe ? `${path}?returnTo=${encodeURIComponent(safe)}` : path;
}

/** Add a validated continuation to a known internal destination without losing nested query state. */
export function withNestedReturnIntent(path: string, returnTo: string | null | undefined): string {
  const safePath = normalizeReturnIntent(path);
  if (!safePath) return '/';

  const safeReturnTo = normalizeReturnIntent(returnTo);
  if (!safeReturnTo) return safePath;

  const destination = new URL(safePath, 'https://nexedu.invalid');
  destination.searchParams.set('returnTo', safeReturnTo);
  return `${destination.pathname}${destination.search}`;
}
