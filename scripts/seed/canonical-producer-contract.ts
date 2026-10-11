import { createHash } from 'node:crypto';
import type { CanonicalGoalPack, CanonicalLearningUnit } from './canonical-content.js';

const PRODUCER_CONTRACT_VERSION = 3;

export interface CanonicalProducerIdentity {
  fingerprint: string;
  definitionVersion: string;
  assessmentRoot: string;
  assessment: string;
  item: string;
  practical: string;
  retrieval: string;
  retrievalKey: string;
  retrievalVersion: string;
}

function slug(value: string): string {
  return value.toLowerCase().replaceAll('_', '-');
}

export function getCanonicalProducerIdentity(pack: CanonicalGoalPack, unit: CanonicalLearningUnit): CanonicalProducerIdentity {
  const packSlug = slug(pack.key);
  const unitSlug = slug(unit.key);
  const fingerprint = createHash('sha256').update(JSON.stringify({
    contractVersion: PRODUCER_CONTRACT_VERSION,
    goalId: pack.goalId,
    packKey: pack.key,
    unitKey: unit.key,
    conceptKey: unit.conceptKey,
    claimKey: unit.claimKey,
    summary: unit.summary,
    references: [pack.source, unit.source, ...(unit.additionalSources ?? [])],
    prerequisites: { pack: pack.prerequisites ?? [], unit: unit.prerequisiteKeys },
    examples: unit.examples,
    workedExample: unit.workedExample,
    practiceItems: unit.practiceItems ?? [],
    objective: unit.objective,
    practical: unit.practical,
    retrieval: unit.retrieval,
  })).digest('hex').slice(0, 12);
  const prefix = `canonical-${packSlug}-${unitSlug}-${fingerprint}-v${PRODUCER_CONTRACT_VERSION}`;
  const definitionVersion = prefix;

  return {
    fingerprint,
    definitionVersion,
    assessmentRoot: `${prefix}-assessment`,
    assessment: `${prefix}-assessment-version`,
    item: `${prefix}-item`,
    practical: `${prefix}-practical`,
    retrieval: `${prefix}-retrieval`,
    retrievalKey: unit.retrieval.definitionKey,
    retrievalVersion: definitionVersion,
  };
}
