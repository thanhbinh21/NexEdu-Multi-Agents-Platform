import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAdminEmailAllowed } from '../../src/auth/admin-email-allowlist';

describe('Admin email allowlist', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('preserves Admin access when no allowlist is configured', () => {
    expect(isAdminEmailAllowed('admin@example.test', undefined)).toBe(true);
  });

  it('matches configured emails case-insensitively after trimming whitespace', () => {
    expect(isAdminEmailAllowed(' ADMIN@example.test ', 'other@example.test, admin@example.test')).toBe(true);
  });

  it('denies all Admin emails for an explicitly empty allowlist', () => {
    expect(isAdminEmailAllowed('admin@example.test', '')).toBe(false);
    expect(isAdminEmailAllowed('admin@example.test', '   ')).toBe(false);
  });

  it('denies all Admin emails when any configured entry is malformed', () => {
    expect(isAdminEmailAllowed('admin@example.test', 'admin@example.test, malformed-entry')).toBe(false);
  });

  it('denies an Admin email that is not listed', () => {
    expect(isAdminEmailAllowed('other@example.test', 'admin@example.test')).toBe(false);
  });
});
