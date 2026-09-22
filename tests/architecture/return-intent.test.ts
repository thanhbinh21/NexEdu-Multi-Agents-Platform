import { describe, expect, it } from 'vitest';
import { loginDestination, normalizeReturnIntent, withReturnIntent } from '../../apps/web-client/src/lib/return-intent';

describe('safe authentication return intent', () => {
  it('accepts only known relative course, learning, and order destinations', () => {
    expect(normalizeReturnIntent('/courses/react-fundamentals')).toBe('/courses/react-fundamentals');
    expect(normalizeReturnIntent('/learn/12345678-1234-1234-1234-123456789012')).toBe('/learn/12345678-1234-1234-1234-123456789012');
    expect(normalizeReturnIntent('/dashboard/orders')).toBe('/dashboard/orders');
    expect(normalizeReturnIntent('/community/new')).toBe('/community/new');
    expect(normalizeReturnIntent('/community/threads/thread-123?reply=1')).toBe('/community/threads/thread-123?reply=1');
    expect(normalizeReturnIntent('/technology?window=24h')).toBe('/technology?window=24h');
    expect(normalizeReturnIntent('/learning-packs/foundation-pack')).toBe('/learning-packs/foundation-pack');
    expect(normalizeReturnIntent('/learn/unit/12345678-1234-1234-1234-123456789012?returnTo=%2Ftechnology')).toBeNull();
  });

  it('rejects external, protocol-relative, encoded traversal, and non-allowlisted paths', () => {
    expect(normalizeReturnIntent('https://attacker.example')).toBeNull();
    expect(normalizeReturnIntent('//attacker.example')).toBeNull();
    expect(normalizeReturnIntent('/courses/%2e%2e/admin')).toBeNull();
    expect(normalizeReturnIntent('/profile')).toBeNull();
  });

  it('does not send an administrator to a learner return path', () => {
    expect(loginDestination('ADMIN', '/learn/12345678-1234-1234-1234-123456789012')).toBe('/learn/12345678-1234-1234-1234-123456789012');
    expect(loginDestination('INSTRUCTOR', '/community/threads/thread-123?reply=1')).toBe('/community/threads/thread-123?reply=1');
    expect(loginDestination('STUDENT', '/profile')).toBe('/dashboard');
    expect(withReturnIntent('/login', '/learn/12345678-1234-1234-1234-123456789012')).toContain('returnTo=');
  });
});
