import { describe, expect, it } from 'vitest';
import { createPhase4ResearchBundle } from '../../src/research/phase4-research-bundle-runner.js';

describe('createPhase4ResearchBundle', () => {
  it('exports both frozen journeys through the research-safe bundle contract', () => {
    const bundle = createPhase4ResearchBundle('a1b2c3d4e5f6a7b8', '2026-08-20T12:00:00.000Z');

    expect(bundle).toMatchObject({
      sourceRevision: 'a1b2c3d4e5f6a7b8', frozenAt: '2026-08-20T12:00:00.000Z',
      manifests: [{ name: 'completion-certificate' }, { name: 'payment-enrollment' }],
    });
    expect(JSON.stringify(bundle)).not.toContain('paymentEnrollmentSnapshots');
  });
});
