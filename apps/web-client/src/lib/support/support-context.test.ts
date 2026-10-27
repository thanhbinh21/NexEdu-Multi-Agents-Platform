import { describe, expect, it } from 'vitest';
import { formatVerifiedSupportContext, parseSupportLearningContext, supportLearningContextSourceRoute, type VerifiedSupportLearningContext } from './support-context';

const context: Extract<VerifiedSupportLearningContext, { unitId: string }> = {
  kind: 'foundation-attempt', unitId: 'f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a',
  unitKey: 'WEB_HTTP_BOUNDARY', unitTitle: 'HTTP', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION',
  packVersion: 6, packVersionId: '0b4a8f5d-b0c4-4abc-a481-3574fe930b5b', contentAvailable: true,
  goalPlan: { id: 'd8b4d890-bb74-4473-905d-ff4189ae3c24', goalId: 'WEB', status: 'ACTIVE', relation: 'same-pack-version' },
  attempt: { id: 'a82208a4-0b79-4a00-9376-9d254c164378', practiceKey: 'http', attemptedAt: '2026-10-01T16:00:00Z' }, attemptsRead: 'available',
};

describe('owner-resolvable support context', () => {
  it('keeps exact attempt, Unit and Goal within the owner route limit', () => {
    const route = supportLearningContextSourceRoute(context);
    expect(route.length).toBeLessThanOrEqual(200);
    expect(parseSupportLearningContext(new URL(route, 'https://nexedu.invalid').searchParams)).toEqual({ status: 'request', request: { kind: 'foundation-unit', unitId: context.unitId, attemptId: context.attempt!.id, goalPlanId: context.goalPlan!.id } });
  });
  it('rejects duplicate or conflicting context parameters', () => {
    for (const query of ['lc=foundation&u=one&u=two', 'lc=foundation&u=one&unitId=two', 'lc=foundation&u=one&packVersionId=other', 'learningContext=foundation-unit&unitId=one&a=other', 'learningContext=goal&goalPlanId=one&goalPlanId=two', 'lc=foundation&u=one&a=https://other']) {
      expect(parseSupportLearningContext(new URLSearchParams(query)).status).toBe('invalid');
    }
  });
  it('retains exact version when no attempt is selected and never silently drops long context', () => {
    const unit = { ...context, kind: 'foundation-unit' as const, attempt: null };
    const parsed = parseSupportLearningContext(new URL(supportLearningContextSourceRoute(unit), 'https://nexedu.invalid').searchParams);
    expect(parsed).toMatchObject({ status: 'request', request: { packVersionId: context.packVersionId } });
    expect(() => supportLearningContextSourceRoute({ ...unit, unitId: 'u'.repeat(120), packVersionId: 'v'.repeat(120) })).toThrow();
  });
  it('formats sanitized metadata and labels separate Goal without claiming a match', () => {
    const text = formatVerifiedSupportContext({ ...context, contentAvailable: false, goalPlan: { ...context.goalPlan!, relation: 'separate' } });
    expect(text).toContain('Goal relation: separate');
    expect(text).toContain('Content available: false');
    expect(text).not.toMatch(/response:|expectedAnswer:|Matching Goal/);
  });
  it('round-trips a typed correction report for one exact contribution revision and Unit', () => {
    const parsed = parseSupportLearningContext(new URLSearchParams('learningContext=contribution-unit&unitId=unit-17&packVersionId=version-6&classification=CONTENT_CORRECTION'));
    expect(parsed).toEqual({
      status: 'request',
      request: { kind: 'contribution-unit', unitId: 'unit-17', packVersionId: 'version-6', classification: 'CONTENT_CORRECTION' },
    });
    if (parsed.status !== 'request') throw new Error('Contribution report should be owner-verifiable');
    const route = supportLearningContextSourceRoute({
      kind: 'contribution-unit', unitId: 'unit-17', packVersionId: 'version-6', packKey: 'CREATOR_WEB_HTTP',
      packTitle: 'Web HTTP', packVersion: 6, unitKey: 'HTTP_RETRIES', unitTitle: 'Retry rules',
      classification: 'CONTENT_CORRECTION', contentAvailable: false,
      metadata: {
        schemaVersion: 1,
        author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Example Creator' },
        scopeSummary: 'HTTP retry guidance',
        rights: {
          basis: 'UNKNOWN', evidenceReference: '', hostingGranted: false,
          retainPublishedVersions: false, maintenanceAllowed: false, terms: '',
        },
        relations: [],
      },
    });
    expect(route).toBe('/support?lc=contribution&u=unit-17&v=version-6&c=CONTENT_CORRECTION');
    expect(parseSupportLearningContext(new URL(route, 'https://nexedu.invalid').searchParams)).toEqual({
      status: 'request',
      request: { kind: 'contribution-unit', unitId: 'unit-17', packVersionId: 'version-6', classification: 'CONTENT_CORRECTION' },
    });
  });
  it('rejects contribution reports with mixed or invalid typed identifiers and classifications', () => {
    for (const query of [
      'learningContext=contribution-unit&unitId=unit-17&packVersionId=version-6&classification=UNKNOWN',
      'learningContext=contribution-unit&unitId=unit-17&packVersionId=version-6&unitKey=other',
      'lc=contribution&u=unit-17&v=version-6&c=CONTENT_CORRECTION&unitId=foreign-unit',
      'lc=contribution&u=unit-17&v=version-6&c=CONTENT_CORRECTION&c=RIGHTS_DISPUTE',
    ]) {
      expect(parseSupportLearningContext(new URLSearchParams(query)).status).toBe('invalid');
    }
  });
});
