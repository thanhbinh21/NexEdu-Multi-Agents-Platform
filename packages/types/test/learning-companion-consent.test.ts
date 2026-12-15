import { describe, expect, it } from 'vitest';
import {
  acceptCompanionAccountConsentRequestSchema,
  companionAccountConsentSchema,
} from '../src/learning-companion.js';

describe('account-level companion consent contract', () => {
  it('represents accepted consent and a revocation tombstone', () => {
    expect(companionAccountConsentSchema.safeParse({
      accepted: true,
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v1',
      acceptedAt: '2026-12-16T00:00:00.000Z',
      revokedAt: null,
    }).success).toBe(true);
    expect(companionAccountConsentSchema.safeParse({
      accepted: false,
      termsVersion: null,
      profileVersion: null,
      acceptedAt: null,
      revokedAt: '2026-12-16T00:00:00.000Z',
    }).success).toBe(true);
  });

  it('rejects accepted states without current versions or with a revocation timestamp', () => {
    const accepted = {
      accepted: true,
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v1',
      acceptedAt: '2026-12-16T00:00:00.000Z',
      revokedAt: null,
    };
    expect(companionAccountConsentSchema.safeParse({ ...accepted, termsVersion: null }).success).toBe(false);
    expect(companionAccountConsentSchema.safeParse({ ...accepted, acceptedAt: null }).success).toBe(false);
    expect(companionAccountConsentSchema.safeParse({ ...accepted, revokedAt: '2026-12-16T00:00:00.000Z' }).success).toBe(false);
  });

  it('accepts only explicit bounded account consent input', () => {
    expect(acceptCompanionAccountConsentRequestSchema.safeParse({
      termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true,
    }).success).toBe(true);
    expect(acceptCompanionAccountConsentRequestSchema.safeParse({
      termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: false,
    }).success).toBe(false);
    expect(acceptCompanionAccountConsentRequestSchema.safeParse({
      termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true, extra: 'not allowed',
    }).success).toBe(false);
  });
});
