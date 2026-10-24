import { describe, expect, it, vi } from 'vitest';
import { clearGoogleRegisterDraft, readGoogleRegisterDraft, saveGoogleRegisterDraft } from './google-register-draft';

function createStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
    removeItem: vi.fn((key: string) => { values.delete(key); }),
  };
}

describe('Google Register draft recovery', () => {
  it('persists only name and email and restores them for retry', () => {
    const storage = createStorage();
    expect(saveGoogleRegisterDraft(storage, { name: 'Linh Nguyen', email: 'LINH@example.test', password: 'do-not-store' })).toBe(true);
    expect(readGoogleRegisterDraft(storage)).toEqual({ name: 'Linh Nguyen', email: 'linh@example.test' });
    expect([...storage.values.values()].join('')).not.toContain('do-not-store');
  });

  it('clears a restored draft after successful credential registration', () => {
    const storage = createStorage();
    saveGoogleRegisterDraft(storage, { name: 'Linh Nguyen', email: 'linh@example.test' });
    clearGoogleRegisterDraft(storage);
    expect(readGoogleRegisterDraft(storage)).toBeNull();
  });

  it('reports storage failures so Google navigation can preserve the form', () => {
    const storage = createStorage();
    storage.setItem.mockImplementation(() => { throw new Error('storage disabled'); });
    expect(saveGoogleRegisterDraft(storage, { name: 'Linh Nguyen', email: 'linh@example.test' })).toBe(false);
  });
});
