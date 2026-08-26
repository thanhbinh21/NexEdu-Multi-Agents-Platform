import { describe, expect, it } from 'vitest';
import { signLocalDelivery, verifyLocalDelivery } from '../../src/media/delivery-signature.js';

describe('local media delivery signature', () => {
  const secret = 'test-delivery-secret';
  const expiresAtEpochSec = 2_000_000_000;

  it('accepts the exact unexpired storage key', () => {
    const signature = signLocalDelivery('courses/c1/video.mp4', expiresAtEpochSec, secret);
    expect(verifyLocalDelivery({ storageKey: 'courses/c1/video.mp4', expiresAtEpochSec, signature, secret, nowEpochSec: 1_900_000_000 })).toBe(true);
  });

  it('rejects tampering and expiration', () => {
    const signature = signLocalDelivery('courses/c1/video.mp4', expiresAtEpochSec, secret);
    expect(verifyLocalDelivery({ storageKey: 'courses/c2/video.mp4', expiresAtEpochSec, signature, secret, nowEpochSec: 1_900_000_000 })).toBe(false);
    expect(verifyLocalDelivery({ storageKey: 'courses/c1/video.mp4', expiresAtEpochSec, signature, secret, nowEpochSec: expiresAtEpochSec })).toBe(false);
  });
});
