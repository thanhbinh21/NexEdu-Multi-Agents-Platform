import { describe, expect, it } from 'vitest';
import { CANONICAL_GOAL_PACKS } from '../../scripts/seed/canonical-content.js';
import { getCanonicalProducerIdentity } from '../../scripts/seed/canonical-producer-contract.js';

describe('canonical producer contract', () => {
  it('keeps producer IDs stable for unchanged content and rotates them when published content changes', () => {
    const pack = CANONICAL_GOAL_PACKS[0]!;
    const unit = pack.units[0]!;
    const original = getCanonicalProducerIdentity(pack, unit);
    const repeated = getCanonicalProducerIdentity(pack, { ...unit });
    const revised = getCanonicalProducerIdentity(pack, {
      ...unit,
      objective: { ...unit.objective!, prompt: `${unit.objective!.prompt} (revised)` },
    });

    expect(repeated).toEqual(original);
    expect(revised.definitionVersion).not.toBe(original.definitionVersion);
    expect(revised.assessmentRoot).not.toBe(original.assessmentRoot);
    expect(revised.assessment).not.toBe(original.assessment);
    expect(revised.item).not.toBe(original.item);
    expect(revised.practical).not.toBe(original.practical);
    expect(revised.retrievalVersion).not.toBe(original.retrievalVersion);
  });

  it('seeds a standalone public pack with source-backed content and no Course access pin', () => {
    const pack = CANONICAL_GOAL_PACKS.find((candidate) => candidate.key === 'GOAL_PUBLIC_WEB_API_FOUNDATION');
    expect(pack).toBeDefined();
    expect(pack!.units).toHaveLength(4);
    expect(pack!.units.every((unit) => unit.publicStandalone && !unit.courseSlug && !unit.courseOutcome)).toBe(true);
    expect(pack!.units.every((unit) => unit.examples.length > 0 && unit.counterexamples.length > 0 && unit.source.version.startsWith('reviewed-2026-10-01'))).toBe(true);
    const recoverySource = pack!.units.find((unit) => unit.key === 'WEB_REQUEST_RECOVERY')?.additionalSources?.find((source) => source.uri === 'https://www.rfc-editor.org/rfc/rfc9110.html');
    expect(recoverySource?.locator).toContain('do not automatically retry a non-idempotent method without evidence');

    const requestRace = pack!.units.find((unit) => unit.key === 'WEB_API_REQUEST_RACE');
    expect(requestRace?.prerequisiteKeys).toContain('WEB_API_UI_STATES');
    expect(requestRace?.objective).toBeUndefined();
    expect(requestRace?.practical).toBeDefined();
    expect(requestRace?.retrieval).toBeDefined();
  });
});
