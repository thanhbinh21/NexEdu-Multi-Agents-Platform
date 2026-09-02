import { describe, expect, it } from 'vitest';
import { isQuarantineExpiryEnabled } from '../../src/evidence/quarantine-expiry.worker.js';

describe('isQuarantineExpiryEnabled', () => {
  it('is safe-off unless explicitly enabled on an evidence database', () => {
    expect(isQuarantineExpiryEnabled({ DATABASE_URL: 'postgres://local' })).toBe(false);
    expect(isQuarantineExpiryEnabled({ ENABLE_EVIDENCE_QUARANTINE_EXPIRY: 'true' })).toBe(false);
    expect(isQuarantineExpiryEnabled({ ENABLE_EVIDENCE_QUARANTINE_EXPIRY: 'true', DATABASE_URL: 'postgres://local' })).toBe(true);
  });
});
