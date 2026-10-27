import { describe, expect, it, vi } from 'vitest';
import { readRegistrationPending, saveRegistrationPending, type RegistrationPending } from './registration-pending';

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
    values,
  };
}

describe('registration verification draft', () => {
  it('persists only safe verification details and a normalized return intent', () => {
    const storage = createStorage();
    const input = {
      maskedEmail: 'n***@example.com',
      accountType: 'CREATOR' as const,
      returnTo: '/learning-packs/java?catalogVersion=2',
      expiresAt: '2026-10-27T12:00:00.000Z',
      resendAvailableAt: '2026-10-27T11:59:00.000Z',
      challengeTicket: 'never-store-this',
      password: 'never-store-this-either',
    };

    expect(saveRegistrationPending(storage, input)).toBe(true);
    const saved = JSON.parse(storage.values.values().next().value as string) as RegistrationPending;
    expect(saved).toEqual({
      maskedEmail: input.maskedEmail,
      accountType: 'CREATOR',
      returnTo: input.returnTo,
      expiresAt: input.expiresAt,
      resendAvailableAt: input.resendAvailableAt,
    });
    expect(readRegistrationPending(storage)).toEqual(saved);
  });

  it('drops invalid saved data instead of exposing it to the form', () => {
    const storage = createStorage();
    storage.setItem('nexedu.auth.registration-pending.v1', JSON.stringify({ maskedEmail: 'x@example.com', accountType: 'ADMIN' }));

    expect(readRegistrationPending(storage)).toBeNull();
    expect(storage.values.size).toBe(0);
  });

  it('returns false if storage is unavailable', () => {
    const storage = { getItem: vi.fn(() => null), setItem: vi.fn(() => { throw new Error('blocked'); }), removeItem: vi.fn() };
    expect(saveRegistrationPending(storage, { maskedEmail: 'n***@example.com', accountType: 'LEARNER' })).toBe(false);
  });
});
