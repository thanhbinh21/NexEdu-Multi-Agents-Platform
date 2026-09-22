const COURSE_LIST_PATTERN = /^\/courses(?:\?[^#\\]{0,240})?$/i;
const COURSE_DETAIL_PATTERN = /^\/courses\/[a-z0-9-]+$/i;
const LEARN_PATTERN = /^\/learn\/[0-9a-f-]{36}(?:\/lesson\/[0-9a-f-]{36})?$/i;
const LEARNING_UNIT_PATTERN = /^\/learn\/unit\/[0-9a-f-]{36}(?:\?[^#\\]{0,240})?$/i;
const LEARNING_PACK_PATTERN = /^\/learning-packs(?:\/[a-z0-9-]+)?(?:\?[^#\\]{0,240})?$/i;
const TECHNOLOGY_PATTERN = /^\/technology(?:\?[^#\\]{0,240})?$/i;
const INSTRUCTOR_PATTERN = /^\/instructors(?:\/[a-z0-9-]+)?(?:\?[^#\\]{0,240})?$/i;
const PAYMENT_CONTINUATION_PATTERN = /^\/dashboard\/orders(?:\/[0-9a-f-]{36})?$/i;
const COMMUNITY_CONTINUATION_PATTERN = /^\/community(?:\/new|\/threads\/[a-z0-9_-]+)?(?:\?[^#\\]{0,200})?$/i;
const GOAL_CONTINUATION_PATTERN = /^\/dashboard\?resume=goal$/i;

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
  if (COURSE_LIST_PATTERN.test(value) || COURSE_DETAIL_PATTERN.test(value) || LEARN_PATTERN.test(value) || LEARNING_UNIT_PATTERN.test(value) || LEARNING_PACK_PATTERN.test(value) || TECHNOLOGY_PATTERN.test(value) || INSTRUCTOR_PATTERN.test(value) || PAYMENT_CONTINUATION_PATTERN.test(value) || COMMUNITY_CONTINUATION_PATTERN.test(value) || GOAL_CONTINUATION_PATTERN.test(value)) return value;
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
