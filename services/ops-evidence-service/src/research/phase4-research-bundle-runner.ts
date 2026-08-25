import { PHASE4_COMPLETION_CERTIFICATE_MANIFEST } from './phase4-completion-certificate-manifest.js';
import { PHASE4_PAYMENT_ENROLLMENT_MANIFEST } from './phase4-payment-enrollment-manifest.js';
import { createResearchBundle } from './research-bundle.js';

export function createPhase4ResearchBundle(sourceRevision: string, frozenAt: string) {
  return createResearchBundle({
    sourceRevision,
    frozenAt,
    manifests: [
      { name: 'payment-enrollment', manifest: PHASE4_PAYMENT_ENROLLMENT_MANIFEST },
      { name: 'completion-certificate', manifest: PHASE4_COMPLETION_CERTIFICATE_MANIFEST },
    ],
  });
}

if (process.argv[1]?.endsWith('phase4-research-bundle-runner.ts')) {
  const sourceRevision = process.env.P4_SOURCE_REVISION;
  const frozenAt = process.env.P4_FROZEN_AT;
  if (!sourceRevision || !frozenAt) throw new Error('P4_SOURCE_REVISION and P4_FROZEN_AT are required');
  process.stdout.write(`${JSON.stringify(createPhase4ResearchBundle(sourceRevision, frozenAt), null, 2)}\n`);
}
