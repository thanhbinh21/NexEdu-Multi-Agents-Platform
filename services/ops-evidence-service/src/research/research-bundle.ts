import { createHash } from 'node:crypto';
import { freezeFaultManifest, scoreFaultManifest, type FaultManifest } from './fault-manifest.js';

type ResearchBundleInput = {
  sourceRevision: string;
  frozenAt: string;
  manifests: Array<{ name: string; manifest: FaultManifest }>;
};

function checksum(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/**
 * Produces a research artifact from pre-pseudonymized manifests only. Raw evidence
 * payloads are intentionally not accepted at this boundary.
 */
export function createResearchBundle(input: ResearchBundleInput): {
  schemaVersion: 1;
  scorerVersion: 'p4-fault-scorer-v1';
  sourceRevision: string;
  frozenAt: string;
  manifests: Array<{
    name: string;
    manifestChecksum: string;
    caseCount: number;
    passed: boolean;
    cases: Array<{ id: string; expectedCodes: string[]; actualCodes: string[]; passed: boolean }>;
  }>;
  bundleChecksum: string;
} {
  if (!/^[a-f0-9]{7,64}$/i.test(input.sourceRevision)) throw new Error('Research bundle requires a commit SHA sourceRevision');
  if (Number.isNaN(new Date(input.frozenAt).getTime())) throw new Error('Research bundle requires a valid frozenAt timestamp');

  const names = new Set<string>();
  const manifests = [...input.manifests]
    .sort((left, right) => left.name.localeCompare(right.name))
    .map(({ name, manifest }) => {
      if (!/^[a-z0-9-]{3,80}$/.test(name) || names.has(name)) throw new Error('Research bundle manifest names must be unique kebab-case identifiers');
      names.add(name);
      const frozen = freezeFaultManifest(manifest);
      const score = scoreFaultManifest(manifest);
      return { name, manifestChecksum: frozen.manifestChecksum, caseCount: frozen.caseCount, passed: score.passed, cases: score.cases };
    });
  const bundle = {
    schemaVersion: 1 as const,
    scorerVersion: 'p4-fault-scorer-v1' as const,
    sourceRevision: input.sourceRevision,
    frozenAt: new Date(input.frozenAt).toISOString(),
    manifests,
  };
  return { ...bundle, bundleChecksum: checksum(bundle) };
}
