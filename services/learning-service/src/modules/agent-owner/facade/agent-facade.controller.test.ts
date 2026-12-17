import { describe, expect, it, vi } from 'vitest';
import { buildUnifiedQueryString, LearningCompanionFacadeController } from './agent-facade.controller';

it('restores the original append target from the prepared action on recovery', async () => {
  const requestId = '11111111-1111-4111-8111-111111111111';
  const planId = '22222222-2222-4222-8222-222222222222';
  const admit = vi.fn(async () => ({}));
  const request = vi.fn().mockResolvedValueOnce({ requestId, taskId: requestId, taskRequestHash: 'a'.repeat(64),
    consent: { profileVersion: 'profile', termsVersion: 'terms' }, append: { planId } }).mockResolvedValueOnce({});
  const controller = new LearningCompanionFacadeController({ request } as never, { admit } as never);
  const res = { status: () => res, json: (body: unknown) => body };
  await controller.roadmapAction(requestId, { headers: { 'x-user-id': 'owner', 'x-user-role': 'learner' } } as never,
    res as never, { recovery: true, requestId });
  expect(admit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ nativeOperation: 'APPEND', targetPlanId: planId }));
});

describe('buildUnifiedQueryString', () => {
  it('preserves the opt-in activity projection through the Learning facade', () => {
    expect(buildUnifiedQueryString({ kind: 'CONVERSATION', includeActivity: 'true', limit: '25' }))
      .toBe('?limit=25&kind=CONVERSATION&includeActivity=true');
  });

  it('keeps activity projection opt-in for legacy history callers', () => {
    expect(buildUnifiedQueryString({ kind: 'CONVERSATION', limit: '25' }))
      .toBe('?limit=25&kind=CONVERSATION');
  });
});
