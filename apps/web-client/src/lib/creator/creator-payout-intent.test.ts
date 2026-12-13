import { describe, expect, it } from 'vitest';
import { creatorPayoutIntentStorageKey, parseCreatorPayoutIntent, serializeCreatorPayoutIntent } from './creator-payout-intent';

describe('Creator payout intent persistence', () => {
  it('persists only the stable request identity and exact non-sensitive payload', () => {
    const intent = {
      idempotencyKey: 'creator-payout:key-1',
      amount: 50_000,
      profileVersion: 'opaque/version-1',
      payoutId: 'payout-1',
    };

    const serialized = serializeCreatorPayoutIntent(intent);

    expect(parseCreatorPayoutIntent(serialized)).toEqual(intent);
    expect(serialized).not.toMatch(/bank|account|proof/i);
  });

  it('fails closed on malformed or incomplete stored request data', () => {
    expect(parseCreatorPayoutIntent('{')).toBeNull();
    expect(parseCreatorPayoutIntent(JSON.stringify({ amount: 50_000, idempotencyKey: 'key' }))).toBeNull();
    expect(parseCreatorPayoutIntent(JSON.stringify({
      amount: 50_000.5,
      idempotencyKey: 'creator-payout:key-1',
      profileVersion: 'opaque/version-1',
    }))).toBeNull();
  });

  it('scopes persisted intents to the signed-in owner', () => {
    expect(creatorPayoutIntentStorageKey('creator-a')).not.toBe(creatorPayoutIntentStorageKey('creator-b'));
    expect(creatorPayoutIntentStorageKey('')).toBeNull();
  });
});
