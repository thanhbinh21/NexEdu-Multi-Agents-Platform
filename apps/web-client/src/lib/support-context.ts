import type { ContributionSupportContext, CreatorContributionMetadata } from '@lms/types';

export type SupportLearningContextRequest =
  | { kind: 'goal'; goalPlanId: string }
  | { kind: 'foundation-unit'; unitId: string; packVersionId?: string; unitKey?: string; goalPlanId?: string; attemptId?: string }
  | { kind: 'foundation-attempt'; unitId: string; packVersionId: string; unitKey: string; attemptId: string; goalPlanId?: string }
  | ({ kind: 'contribution-unit' } & ContributionSupportContext);

export type ParsedSupportLearningContext =
  | { status: 'none' }
  | { status: 'invalid'; message: string }
  | { status: 'request'; request: SupportLearningContextRequest };

export type VerifiedSupportLearningContext =
  | {
      kind: 'goal';
      goalPlanId: string;
      goalId: string;
      status: string;
      packVersionId: string | null;
    }
  | {
      kind: 'foundation-unit' | 'foundation-attempt';
      unitId: string;
      unitKey: string;
      unitTitle: string;
      packKey: string;
      packVersion: number;
      packVersionId: string | null;
      contentAvailable: boolean;
      goalPlan: { id: string; goalId: string; status: string; relation: 'same-pack-version' | 'separate' } | null;
      attempt: { id: string; practiceKey: string; attemptedAt: string } | null;
      attemptsRead: 'available' | 'unavailable';
      attemptsMessage?: string;
    }
  | {
      kind: 'contribution-unit';
      unitId: string;
      unitKey: string;
      unitTitle: string;
      packKey: string;
      packTitle: string;
      packVersion: number;
      packVersionId: string;
      classification: ContributionSupportContext['classification'];
      contentAvailable: boolean;
      metadata: CreatorContributionMetadata;
    };

const SAFE_CONTEXT_ID = /^[A-Za-z0-9_-]{1,120}$/;
const CONTRIBUTION_CLASSIFICATIONS: ContributionSupportContext['classification'][] = [
  'CONTENT_CORRECTION', 'RIGHTS_DISPUTE', 'RELATION_DISPUTE', 'CREATOR_EXIT',
];

function isSafeContextId(value: string | null): value is string {
  return Boolean(value && SAFE_CONTEXT_ID.test(value));
}

export function normalizeSupportSourceRoute(value: string | null | undefined): string | undefined {
  if (!value || value.length > 2048 || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return undefined;
  try {
    const parsed = new URL(value, 'https://nexedu.invalid');
    if (parsed.origin !== 'https://nexedu.invalid' || parsed.hash || parsed.pathname.includes('%') || parsed.pathname.includes('..')) return undefined;
    if (!/^\/(dashboard|learn|courses|qa|support|profile|settings)(?:\/[A-Za-z0-9_-]+)*$/.test(parsed.pathname)) return undefined;
    return parsed.pathname.length <= 200 ? parsed.pathname : undefined;
  } catch {
    return undefined;
  }
}

export function parseSupportLearningContext(params: URLSearchParams): ParsedSupportLearningContext {
  const keys = ['learningContext', 'lc', 'unitId', 'u', 'packVersionId', 'v', 'unitKey', 'k', 'attemptId', 'a', 'goalPlanId', 'g', 'classification', 'c', 'sourceRoute'];
  if (keys.some((key) => params.getAll(key).length > 1) || ['unitId:u', 'packVersionId:v', 'unitKey:k', 'attemptId:a', 'goalPlanId:g', 'classification:c', 'learningContext:lc'].some((pair) => pair.split(':').every((key) => params.has(key)))) {
    return { status: 'invalid', message: 'Support context has duplicate or conflicting parameters.' };
  }
  if (params.has('lc')) {
    if (['learningContext', 'unitId', 'packVersionId', 'unitKey', 'attemptId', 'goalPlanId', 'classification'].some((key) => params.has(key))) return { status: 'invalid', message: 'Support context mixes query formats.' };
    const aliasKind = params.get('lc');
    if (aliasKind === 'contribution') {
      if (['k', 'a', 'g'].some((key) => params.has(key))) return { status: 'invalid', message: 'Contribution context cannot include Foundation-only fields.' };
      const unitId = params.get('u');
      const packVersionId = params.get('v');
      const classification = params.get('c') ?? 'CONTENT_CORRECTION';
      if (!isSafeContextId(unitId) || !isSafeContextId(packVersionId) || !CONTRIBUTION_CLASSIFICATIONS.includes(classification as ContributionSupportContext['classification'])) {
        return { status: 'invalid', message: 'Contribution context needs valid exact Unit, version, and classification IDs.' };
      }
      return { status: 'request', request: { kind: 'contribution-unit', unitId, packVersionId, classification: classification as ContributionSupportContext['classification'] } };
    }
    if (aliasKind !== 'foundation') return { status: 'invalid', message: 'Unsupported learning context.' };
    if (params.has('c')) return { status: 'invalid', message: 'Contribution classification does not apply to Foundation context.' };
    const unitId = params.get('u');
    const optional = { packVersionId: params.get('v'), unitKey: params.get('k'), attemptId: params.get('a'), goalPlanId: params.get('g') };
    if (!isSafeContextId(unitId) || Object.values(optional).some((value) => value !== null && !isSafeContextId(value))) return { status: 'invalid', message: 'Foundation context needs valid IDs.' };
    return { status: 'request', request: { kind: 'foundation-unit', unitId, ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== null)) } };
  }
  const requestedKind = params.get('learningContext');
  if (requestedKind && ['u', 'v', 'k', 'a', 'g', 'c'].some((key) => params.has(key))) return { status: 'invalid', message: 'Support context mixes query formats.' };
  if (!requestedKind && (params.has('c') || params.has('classification'))) return { status: 'invalid', message: 'A contribution classification requires an explicit contribution context.' };
  if (requestedKind !== 'contribution-unit' && params.has('classification')) return { status: 'invalid', message: 'Classification only applies to Creator contribution context.' };
  if (requestedKind === 'contribution-unit') {
    const unitId = params.get('unitId');
    const packVersionId = params.get('packVersionId');
    const classification = params.get('classification') ?? 'CONTENT_CORRECTION';
    if (['unitKey', 'attemptId', 'goalPlanId'].some((key) => params.has(key)) || !isSafeContextId(unitId) || !isSafeContextId(packVersionId)
      || !CONTRIBUTION_CLASSIFICATIONS.includes(classification as ContributionSupportContext['classification'])) {
      return { status: 'invalid', message: 'Contribution context needs valid exact Unit, version, and classification IDs.' };
    }
    return { status: 'request', request: { kind: 'contribution-unit', unitId, packVersionId, classification: classification as ContributionSupportContext['classification'] } };
  }
  if (requestedKind === 'goal') {
    const goalPlanId = params.get('goalPlanId');
    return isSafeContextId(goalPlanId)
      ? { status: 'request', request: { kind: 'goal', goalPlanId } }
      : { status: 'invalid', message: 'Goal context needs a valid ID to verify.' };
  }
  if (requestedKind === 'foundation-attempt') {
    const packVersionId = params.get('packVersionId');
    const unitKey = params.get('unitKey');
    const attemptId = params.get('attemptId');
    const unitId = params.get('unitId');
    const goalPlanId = params.get('goalPlanId');
    return isSafeContextId(unitId) && isSafeContextId(packVersionId) && isSafeContextId(unitKey) && isSafeContextId(attemptId)
      && (goalPlanId === null || isSafeContextId(goalPlanId))
      ? { status: 'request', request: { kind: 'foundation-attempt', unitId, packVersionId, unitKey, attemptId, ...(goalPlanId ? { goalPlanId } : {}) } }
      : { status: 'invalid', message: 'Attempt context needs valid version, Unit, and attempt IDs to verify.' };
  }
  if (requestedKind === 'foundation-unit') {
    const unitId = params.get('unitId');
    const goalPlanId = params.get('goalPlanId');
    const optional = { packVersionId: params.get('packVersionId'), unitKey: params.get('unitKey'), attemptId: params.get('attemptId') };
    if (Object.values(optional).some((value) => value !== null && !isSafeContextId(value))) return { status: 'invalid', message: 'Version or attempt ID is invalid.' };
    return isSafeContextId(unitId) && (goalPlanId === null || isSafeContextId(goalPlanId))
      ? { status: 'request', request: { kind: 'foundation-unit', unitId, ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== null)), ...(goalPlanId ? { goalPlanId } : {}) } }
      : { status: 'invalid', message: 'Foundation context needs a valid Unit ID to verify.' };
  }
  if (requestedKind) return { status: 'invalid', message: 'Unsupported learning context.' };

  const sourceRoute = params.get('sourceRoute');
  if (!sourceRoute) return { status: 'none' };
  if (sourceRoute.length > 500) return { status: 'invalid', message: 'Source route is too long to verify.' };

  let source: URL;
  try {
    source = new URL(sourceRoute, 'https://nexedu.invalid');
  } catch {
    return { status: 'none' };
  }
  if (source.origin !== 'https://nexedu.invalid' || source.hash) return { status: 'none' };
  const unitMatch = /^\/learn\/unit\/([A-Za-z0-9_-]{1,120})$/.exec(source.pathname);
  if (!unitMatch) return { status: 'none' };
  const goalPlanId = params.get('goalPlanId');
  return isSafeContextId(goalPlanId) || goalPlanId === null
    ? { status: 'request', request: { kind: 'foundation-unit', unitId: unitMatch[1], ...(goalPlanId ? { goalPlanId } : {}) } }
    : { status: 'invalid', message: 'Goal context needs a valid ID to verify.' };
}
export function supportLearningContextSourceRoute(context: VerifiedSupportLearningContext): string {
  if (context.kind === 'goal') {
    const route = `/support?learningContext=goal&goalPlanId=${encodeURIComponent(context.goalPlanId)}`;
    if (route.length > 200) throw new Error('Support context route exceeds owner limit');
    return route;
  }

  if (context.kind === 'contribution-unit') {
    const compact = new URLSearchParams({ lc: 'contribution', u: context.unitId, v: context.packVersionId, c: context.classification });
    const route = `/support?${compact.toString()}`;
    if (route.length > 200) throw new Error('Support context route exceeds owner limit');
    return route;
  }

  const compact = new URLSearchParams({ lc: 'foundation', u: context.unitId });
  if (context.attempt) compact.set('a', context.attempt.id);
  else if (context.packVersionId) compact.set('v', context.packVersionId);
  if (context.goalPlan) compact.set('g', context.goalPlan.id);
  const compactRoute = `/support?${compact.toString()}`;
  if (compactRoute.length > 200) throw new Error('Support context route exceeds owner limit');
  return compactRoute;
}

export function formatVerifiedSupportContext(context: VerifiedSupportLearningContext): string {
  if (context.kind === 'goal') {
    return [
      'Ngữ cảnh Goal được xác minh bằng lịch sử của tài khoản đang đăng nhập:',
      `Goal plan ID: ${context.goalPlanId}`,
      `Goal: ${context.goalId}`,
      `Trạng thái plan: ${context.status}`,
      `Pack version ID: ${context.packVersionId ?? 'không có'}`,
    ].join('\n');
  }

  if (context.kind === 'contribution-unit') {
    return [
      'Ngữ cảnh đóng góp được xác minh bằng Unit và phiên bản Creator của Course owner:',
      `Unit ID: ${context.unitId}`,
      `Unit key: ${context.unitKey}`,
      `Unit: ${context.unitTitle}`,
      `Pack: ${context.packKey} v${context.packVersion}`,
      `Pack version ID: ${context.packVersionId}`,
      `Author: ${context.metadata.author.displayName}`,
      `Report classification: ${context.classification}`,
      `Content available: ${context.contentAvailable}`,
      'Đây là đóng góp bổ sung; không phải Foundation, mastery hoặc evidence.',
    ].join('\n');
  }

  const lines = [
    'Ngữ cảnh Foundation được xác minh bằng Unit của Course owner và lịch sử tự luyện của tài khoản đang đăng nhập:',
    `Unit ID: ${context.unitId}`,
    `Unit key: ${context.unitKey}`,
    `Unit: ${context.unitTitle}`,
    `Pack: ${context.packKey} v${context.packVersion}`,
    `Pack version ID: ${context.packVersionId}`,
    `Content available: ${context.contentAvailable}`,
    `Goal plan ID: ${context.goalPlan?.id ?? 'không gắn Goal'}`,
    `Goal relation: ${context.goalPlan?.relation ?? 'không có'}`,
  ];
  if (context.attempt) {
    lines.push(`Attempt ID: ${context.attempt.id}`, `Practice key: ${context.attempt.practiceKey}`, `Attempted at: ${context.attempt.attemptedAt}`);
  } else if (context.attemptsRead === 'available') {
    lines.push('Attempt ID: chưa có lượt tự luyện đã lưu cho Unit này trong owner read.');
  } else {
    lines.push(`Attempt status: chưa xác minh được (${context.attemptsMessage || 'Learning owner hiện không khả dụng'}).`);
  }
  return lines.join('\n');
}
