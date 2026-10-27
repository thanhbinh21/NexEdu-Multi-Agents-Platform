import { describe, expect, it } from 'vitest';
import { isRetryableImageTurnResponse, ownsActiveImageSend, shouldRevokeLateAllocation } from './image-send-lifecycle';

describe('image send lifecycle', () => {
  it('does not retain image send ownership after unmount', () => {
    expect(ownsActiveImageSend(false, { requestId: 'request-1' }, 'request-1')).toBe(false);
  });

  it('revokes a validated allocation that arrives after unmount', () => {
    expect(shouldRevokeLateAllocation(false, true, true)).toBe(true);
    expect(shouldRevokeLateAllocation(true, true, true)).toBe(false);
    expect(shouldRevokeLateAllocation(false, false, true)).toBe(false);
    expect(shouldRevokeLateAllocation(false, true, false)).toBe(false);
  });

  it('keeps image turn state for retryable busy and quota responses only', () => {
    expect(isRetryableImageTurnResponse(429, '')).toBe(true);
    expect(isRetryableImageTurnResponse(409, 'BUSY')).toBe(true);
    expect(isRetryableImageTurnResponse(429, 'QUOTA_EXCEEDED')).toBe(true);
    expect(isRetryableImageTurnResponse(400, 'BUSY')).toBe(false);
    expect(isRetryableImageTurnResponse(403, 'PROVIDER_POLICY_REQUIRED')).toBe(false);
    expect(isRetryableImageTurnResponse(409, 'CONSENT_STALE')).toBe(false);
  });
});
