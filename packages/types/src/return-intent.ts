const MAX_RETURN_INTENT_LENGTH = 2048;
const MAX_RETURN_INTENT_DEPTH = 3;
const aiPrimaryKeys = ['conversation', 'task', 'requestId'];
const aiFocusKeys = ['session', 'artifact', 'job', 'workflow'];
const aiId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const aiCatalogId = /^[a-z0-9][a-z0-9._-]{1,119}$/;

const routeRules: Array<{ path: RegExp; query: ReadonlySet<string> }> = [
  { path: /^\/$/, query: new Set() },
  { path: /^\/ai$/, query: new Set([...aiPrimaryKeys, ...aiFocusKeys, 'view', 'contextKind', 'id', 'roadmapId', 'courseId', 'lessonId', 'returnTo']) },
  { path: /^\/roadmaps$/, query: new Set(['kind', 'q']) },
  { path: /^\/creator\/studio(?:\/[a-z0-9._-]+)*$/i, query: new Set(['step', 'courseId', 'questionId']) },
  { path: /^\/admin\/roadmaps$/, query: new Set() },
  { path: /^\/admin\/courses$/, query: new Set() },
  { path: /^\/admin\/courses\/submissions\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, query: new Set() },
  { path: /^\/instructor\/courses$/, query: new Set() },
  { path: /^\/instructor\/courses\/create$/, query: new Set() },
  { path: /^\/instructor\/courses\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, query: new Set(['step']) },
  { path: /^\/roadmaps\/[a-z0-9._-]+(?:\/items\/[a-z0-9._-]+)?$/i, query: new Set() },
  { path: /^\/my-roadmaps$/, query: new Set(['status', 'page']) },
  { path: /^\/my-roadmaps\/intelligence$/, query: new Set() },
  { path: /^\/my-roadmaps\/operator$/, query: new Set(['task']) },
  { path: /^\/my-roadmaps\/new$/, query: new Set(['source', 'returnTo']) },
  { path: /^\/my-roadmaps\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, query: new Set(['view', 'item']) },
  { path: /^\/my-roadmaps\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/items\/[a-z0-9][a-z0-9._:-]{0,159}$/i, query: new Set() },
  { path: /^\/search$/, query: new Set(['q', 'kind', 'technology', 'level', 'price', 'availability', 'prerequisite', 'page', 'mode', 'topic', 'role']) },
  { path: /^\/courses$/, query: new Set(['q', 'category', 'sortBy', 'minPrice', 'maxPrice', 'minRating', 'level', 'page']) },
  { path: /^\/creator-content$/, query: new Set(['q', 'creatorId', 'price', 'sortBy', 'page']) },
  { path: /^\/courses\/[a-z0-9_-]+$/i, query: new Set(['resourceVersionId', 'resourceKey', 'returnTo']) },
  { path: /^\/courses\/[a-z0-9_-]+\/resources\/[a-z0-9][a-z0-9._:-]{0,159}$/i, query: new Set(['lessonId', 'sectionId', 'resourceKey', 'returnTo']) },
  { path: /^\/learn\/[0-9a-f-]{36}(?:\/lesson\/[a-z0-9_-]{1,160})?$/i, query: new Set(['returnTo', 'creatorResourceKey', 'creatorVersionId', 'creatorPathId', 'creatorPathRevision', 'resourceVersionId', 'questionId', 'creatorQaPreview']) },
  { path: /^\/instructors$/, query: new Set(['page', 'q', 'returnTo']) },
  { path: /^\/instructors\/[a-z0-9_-]+$/i, query: new Set(['returnTo']) },
  { path: /^\/creators$/, query: new Set(['page', 'q', 'returnTo']) },
  { path: /^\/creators\/[a-z0-9_-]+$/i, query: new Set(['returnTo']) },
  { path: /^\/creator-paths\/[a-z0-9._~-]{1,160}$/i, query: new Set(['view', 'entry', 'pathId', 'revision']) },
  { path: /^\/community$/, query: new Set(['search', 'topic', 'type', 'sort', 'contextType', 'contextId', 'page', 'returnTo']) },
  { path: /^\/community\/new$/, query: new Set(['returnTo']) },
  { path: /^\/community\/threads\/[a-z0-9_-]+$/i, query: new Set(['reply', 'returnTo']) },
  { path: /^\/creator\/apply$/, query: new Set() },
  { path: /^\/creator\/application$/, query: new Set() },
  { path: /^\/contribute$/, query: new Set() },
  { path: /^\/contribute\/status$/, query: new Set() },
  { path: /^\/creator\/status$/, query: new Set() },
  { path: /^\/admin\/instructor-requests(?:\/[a-z0-9_-]{1,128})?$/i, query: new Set() },
  { path: /^\/admin\/creator-applications(?:\/[a-z0-9_-]{1,128})?$/i, query: new Set() },
  { path: /^\/admin(?:\/[a-z0-9._-]+)*$/i, query: new Set(['tab', 'search', 'q', 'status', 'role', 'page', 'id', 'ticketId', 'orderId', 'collection', 'from', 'to', 'currency', 'type', 'owner', 'priority', 'cursor']) },
  { path: /^\/dashboard$/, query: new Set(['resume', 'returnTo']) },
  { path: /^\/dashboard\/courses$/, query: new Set(['tab', 'page', 'returnTo']) },
  { path: /^\/dashboard\/support$/, query: new Set(['ticketId', 'courseId', 'orderId', 'returnTo']) },
  { path: /^\/dashboard\/qa$/, query: new Set(['ticketId', 'courseId', 'orderId', 'page', 'returnTo']) },
  { path: /^\/dashboard\/(?:overview|creator-paths|community|certificates|activity)$/, query: new Set(['tab', 'page', 'returnTo']) },
  { path: /^\/dashboard\/orders(?:\/[0-9a-f-]{36})?$/i, query: new Set(['returnTo']) },
  { path: /^\/support$/, query: new Set(['subject', 'message', 'sourceRoute', 'returnTo']) },
  { path: /^\/profile$/, query: new Set(['tab', 'requestId', 'oauthError', 'oauthStatus', 'returnTo']) },
];

/** Validate and preserve a same-origin learner route used to continue after authentication. */
export function normalizeReturnIntent(value: string | null | undefined): string | null {
  return normalizeContinuation(value, 0);
}

function validAiSelection(params: URLSearchParams): boolean {
  const has = (key: string) => params.has(key);
  const get = (key: string) => params.get(key) ?? '';
  const primary = aiPrimaryKeys.filter(has);
  const focus = aiFocusKeys.filter(has);
  if (primary.length > 1 || focus.length > 1 || (focus.length && !has('conversation'))) return false;
  if ([...primary, ...focus].some((key) => !aiId.test(get(key)))) return false;
  if (has('view') && !['history', 'tasks', 'preferences'].includes(get('view'))) return false;

  const contextKeys = ['contextKind', 'id', 'roadmapId', 'courseId', 'lessonId'];
  if (!contextKeys.some(has)) return true;
  if (primary.length) return false;
  const kind = get('contextKind');
  if (kind === 'LESSON') {
    return !has('id') && !has('roadmapId') && aiId.test(get('courseId')) && /^[a-z0-9][a-z0-9._:-]{0,139}$/i.test(get('lessonId'));
  }
  if (has('courseId') || has('lessonId') || (has('roadmapId') && (kind !== 'ITEM' || !aiId.test(get('roadmapId'))))) return false;
  if (kind === 'MY_ROADMAP') return aiId.test(get('id'));
  return ['PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM'].includes(kind) && aiCatalogId.test(get('id'));
}

function normalizeContinuation(value: string | null | undefined, depth: number): string | null {
  if (!value || value.length > MAX_RETURN_INTENT_LENGTH || depth > MAX_RETURN_INTENT_DEPTH) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('#') || value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return null;

  const rawPath = value.split(/[?#]/, 1)[0] || '/';
  if (/%(?:2f|5c|2e)/i.test(rawPath) || rawPath.split('/').some((part) => part === '.' || part === '..')) return null;

  let parsed: URL;
  try {
    parsed = new URL(value, 'https://nexedu.invalid');
  } catch {
    return null;
  }
  if (parsed.origin !== 'https://nexedu.invalid' || parsed.hash || parsed.pathname.includes('%')) return null;
  if (/[\u0000-\u001f\u007f]/.test(parsed.pathname)) return null;

  if (/^\/(?:admin\/(?:archive|knowledge|learning-foundation|learning-path-catalog|technology)|creator\/studio\/(?:learning-packs|knowledge-mappings|technology))(?:\/|$)/i.test(parsed.pathname)) return null;
  const rule = routeRules.find((candidate) => candidate.path.test(parsed.pathname));
  if (!rule) return null;
  if (parsed.pathname.startsWith('/admin/courses/submissions/')
    && !/^\/admin\/courses\/submissions\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parsed.pathname)) return null;

  const rawQuery = value.includes('?') ? value.slice(value.indexOf('?') + 1) : '';
  for (const segment of rawQuery.split('&')) {
    if (!segment) continue;
    const separator = segment.indexOf('=');
    let rawKey: string;
    try {
      rawKey = decodeURIComponent((separator < 0 ? segment : segment.slice(0, separator)).replace(/\+/g, ' '));
    } catch {
      return null;
    }
    const rawValue = separator < 0 ? '' : segment.slice(separator + 1);
    const isCreatorResourceKey = rawKey === 'resourceKey' || rawKey === 'creatorResourceKey';
    const isSearchQuery = rawKey === 'q' && parsed.pathname === '/search';
    if (isSearchQuery ? /%(?:5c|2e)/i.test(rawValue) : rawKey !== 'returnTo' && !isCreatorResourceKey && /%(?:2f|5c|2e)/i.test(rawValue)) return null;
  }

  const counts = new Map<string, number>();
  const isVersionedCourseResourceRoute = /^\/courses\/[a-z0-9_-]+\/resources\//i.test(parsed.pathname);
  const resourceSelectorKeys = new Set(['lessonId', 'sectionId', 'resourceKey']);
  let resourceSelectorCount = 0;
  for (const [key, queryValue] of parsed.searchParams) {
    const isRoadmapContext = /^\/roadmaps\/[a-z0-9._-]+(?:\/items\/[a-z0-9._-]+)?$/i.test(parsed.pathname);
    const isRoadmapChoice = isRoadmapContext && /^choice\.[a-z0-9][a-z0-9._-]{0,119}$/i.test(key);
    if (!(rule.query.has(key) || isRoadmapContext && ['view', 'item'].includes(key) || isRoadmapChoice) || queryValue.length > MAX_RETURN_INTENT_LENGTH || /[\u0000-\u001f\u007f]/.test(queryValue)) return null;
    const isCreatorResourceKey = key === 'resourceKey' || key === 'creatorResourceKey';
    if (isVersionedCourseResourceRoute && resourceSelectorKeys.has(key)) resourceSelectorCount += 1;
    if (!isCreatorResourceKey && (queryValue.includes('\\') || queryValue.includes('..') || queryValue.startsWith('//'))) return null;
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    if (key !== 'ticketId' && count > 1) return null;
    if (isRoadmapContext && key === 'view' && !['graph', 'sections'].includes(queryValue)) return null;
    if (/^\/creator-paths\/[a-z0-9._~-]{1,160}$/i.test(parsed.pathname) && key === 'view' && !['graph', 'sections'].includes(queryValue)) return null;
    if (/^\/creator-paths\/[a-z0-9._~-]{1,160}$/i.test(parsed.pathname) && key === 'entry' && !/^[A-Za-z0-9._~-]{1,160}$/.test(queryValue)) return null;
    if (/^\/creator-paths\/[a-z0-9._~-]{1,160}$/i.test(parsed.pathname) && key === 'pathId'
      && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queryValue)) return null;
    if (/^\/creator-paths\/[a-z0-9._~-]{1,160}$/i.test(parsed.pathname) && key === 'revision'
      && (!/^(0|[1-9]\d{0,15})$/.test(queryValue) || !Number.isSafeInteger(Number(queryValue)))) return null;
    if (/^\/learn\/[0-9a-f-]{36}(?:\/lesson\/[a-z0-9_-]{1,160})?$/i.test(parsed.pathname) && key === 'creatorPathId'
      && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queryValue)) return null;
    if (/^\/learn\/[0-9a-f-]{36}(?:\/lesson\/[a-z0-9_-]{1,160})?$/i.test(parsed.pathname) && key === 'creatorPathRevision'
      && (!/^(0|[1-9]\d{0,15})$/.test(queryValue) || !Number.isSafeInteger(Number(queryValue)))) return null;
    if (/^\/learn\/[0-9a-f-]{36}(?:\/lesson\/[a-z0-9_-]{1,160})?$/i.test(parsed.pathname) && key === 'questionId'
      && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(queryValue)) return null;
    if (/^\/learn\/[0-9a-f-]{36}(?:\/lesson\/[a-z0-9_-]{1,160})?$/i.test(parsed.pathname) && key === 'creatorQaPreview'
      && queryValue !== '1') return null;
    if (isRoadmapContext && (key === 'item' || isRoadmapChoice) && !/^[a-z0-9][a-z0-9._-]{0,119}$/i.test(queryValue)) return null;
    if (parsed.pathname === '/my-roadmaps' && key === 'status' && !['ACTIVE', 'ARCHIVED'].includes(queryValue)) return null;
    if (parsed.pathname === '/my-roadmaps' && key === 'page' && !/^[1-9]\d{0,8}$/.test(queryValue)) return null;
    if (parsed.pathname === '/my-roadmaps/operator' && key === 'task' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queryValue)) return null;
    if (parsed.pathname.startsWith('/my-roadmaps/') && /^\/my-roadmaps\/[0-9a-f-]{36}$/i.test(parsed.pathname)
      && key === 'view' && !['graph', 'sections'].includes(queryValue)) return null;
    if (parsed.pathname.startsWith('/my-roadmaps/') && /^\/my-roadmaps\/[0-9a-f-]{36}$/i.test(parsed.pathname)
      && key === 'item' && !/^[a-z0-9][a-z0-9._:-]{0,159}$/i.test(queryValue)) return null;
    if (parsed.pathname === '/my-roadmaps/new' && key === 'source' && !/^[a-z0-9][a-z0-9._:-]{0,159}$/i.test(queryValue)) return null;
    if (key === 'returnTo' && !normalizeContinuation(queryValue, depth + 1)) return null;
    if (key === 'tab' && parsed.pathname === '/profile' && !['personal', 'security', 'notifications', 'payments', 'display'].includes(queryValue)) return null;
    if (key === 'reply' && (!/^\/community\/threads\/[a-z0-9_-]+$/i.test(parsed.pathname) || queryValue !== '1')) return null;
    if (key === 'resume' && (parsed.pathname !== '/dashboard' || queryValue !== 'goal')) return null;
    if (key === 'kind' && parsed.pathname === '/search' && queryValue !== '' && !['COURSE', 'CREATOR'].includes(queryValue)) return null;
    if (key === 'kind' && parsed.pathname === '/roadmaps' && !['ROLE_BASED', 'SKILL_BASED'].includes(queryValue)) return null;
    if (key === 'level' && parsed.pathname === '/search' && queryValue !== '' && !['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(queryValue)) return null;
    if (key === 'price' && parsed.pathname === '/search' && queryValue !== '' && !['FREE', 'PAID'].includes(queryValue)) return null;
    if (key === 'availability' && parsed.pathname === '/search' && queryValue !== '' && !['SUPPORTED', 'EXPLORATION'].includes(queryValue)) return null;
    if (key === 'mode' && queryValue !== '' && !['KNOWLEDGE', 'INTERVIEW'].includes(queryValue)) return null;
    if (key === 'role' && queryValue !== '' && !/^[a-z0-9][a-z0-9-]{0,79}$/.test(queryValue)) return null;
    if (isCreatorResourceKey && (queryValue.trim() !== queryValue || queryValue.length < 1 || queryValue.length > 120)) return null;
    if (key === 'creatorVersionId' && !/^[A-Za-z0-9._:-]{1,160}$/.test(queryValue)) return null;
    if (/^\/courses\/[a-z0-9_-]+\/resources\//i.test(parsed.pathname)
      && ['lessonId', 'sectionId'].includes(key)
      && !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(queryValue)) return null;
    if (key === 'step' && (!/^\/(?:instructor\/courses|creator\/studio\/courses)\/[0-9a-f-]{36}$/i.test(parsed.pathname) || !/^[1-5]$/.test(queryValue))) return null;
    if (key === 'topic' && (parsed.pathname === '/search') && queryValue !== '' && !/^[a-z0-9][a-z0-9-]{0,79}$/.test(queryValue)) return null;
    if (key === 'oauthStatus' && (parsed.pathname !== '/profile' || queryValue !== 'google_linked')) return null;
    if (key === 'oauthError' && parsed.pathname === '/profile' && !['google_link_cancelled', 'google_link_failed', 'google_link_conflict'].includes(queryValue)) return null;
  }

  if (isVersionedCourseResourceRoute && resourceSelectorCount !== 1) return null;
  if (/^\/learn\/[0-9a-f-]{36}(?:\/lesson\/[a-z0-9_-]{1,160})?$/i.test(parsed.pathname)
    && counts.has('creatorQaPreview') && !counts.has('questionId')) return null;
  if (/^\/(?:instructor\/courses|creator\/studio\/courses)\/[0-9a-f-]{36}$/i.test(parsed.pathname) && !counts.has('step')) return null;
  if (parsed.pathname === '/ai' && !validAiSelection(parsed.searchParams)) return null;

  return value;
}

/** Select the validated continuation before applying the signed-in role's default destination. */
export function loginDestination(role: string | undefined, returnTo: string | null | undefined): string {
  const normalizedRole = role?.toUpperCase();
  const safeReturnTo = normalizeReturnIntent(returnTo);
  const isAdminDestination = safeReturnTo !== null && /^\/admin(?:\/|$)/i.test(safeReturnTo);
  const isSupportedAdminContinuation = safeReturnTo !== null && /^\/admin(?:\/[a-z0-9._-]+)*(?:\?.*)?$/i.test(safeReturnTo);
  const isCreatorContinuation = safeReturnTo !== null && /^\/(?:creator\/studio\/courses|instructor\/courses)(?:\/|$)/i.test(safeReturnTo);
  const isCreatorRole = normalizedRole === 'CREATOR';
  const isCreatorApplicationDestination = safeReturnTo !== null
    && ['/contribute', '/contribute/status', '/creator/apply', '/creator/application', '/creator/status'].includes(safeReturnTo.split(/[?#]/, 1)[0]);
  if (isCreatorRole && isCreatorApplicationDestination) return '/creator/studio';
  if (safeReturnTo && (!isAdminDestination || normalizedRole === 'ADMIN' && isSupportedAdminContinuation)
    && (!isCreatorContinuation || isCreatorRole)) return safeReturnTo;
  if (normalizedRole === 'ADMIN') return '/admin';
  if (normalizedRole === 'CREATOR') return '/creator/studio';
  return '/dashboard';
}

export function withReturnIntent(path: '/login' | '/register', returnTo: string): string {
  const safe = normalizeReturnIntent(returnTo);
  return safe ? `${path}?returnTo=${encodeURIComponent(safe)}` : path;
}

/** Add a validated continuation to an internal destination without losing its query state. */
export function withNestedReturnIntent(path: string, returnTo: string | null | undefined): string {
  const safePath = normalizeReturnIntent(path);
  if (!safePath) return '/';

  const safeReturnTo = normalizeReturnIntent(returnTo);
  if (!safeReturnTo) return safePath;

  const destination = new URL(safePath, 'https://nexedu.invalid');
  destination.searchParams.set('returnTo', safeReturnTo);
  return `${destination.pathname}${destination.search}`;
}
