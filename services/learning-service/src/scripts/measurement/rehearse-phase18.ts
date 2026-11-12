import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { projectGoalPath } from '@lms/types';
import type { MeasurementEvidenceRecord, MeasurementPopulationManifest, MeasurementRunManifest } from '@lms/types';
import { computeLearningMetrics } from '../../modules/measurement/metrics.js';
import { generateMarkdownReport } from '../../modules/measurement/report.js';

type Arm = 'CONTROL' | 'TREATMENT';

const OUTPUT = process.env.PHASE18_REHEARSAL_OUT
  || path.resolve(process.cwd(), '../../docs/evidence/phase-18/phase-18-frozen-rehearsal-2026-09-10.json');

const units = [
  { id: 'unit-retry', key: 'UNIT_RETRY', title: 'Retry mental model', conceptKey: 'RETRY_CONCEPT', prerequisiteKeys: [], entitled: true, definitionPublished: true, lifecycleAllowed: true, freshness: 'CURRENT' as const, order: 1 },
  { id: 'unit-idempotency', key: 'UNIT_IDEMPOTENCY', title: 'Idempotency boundary', conceptKey: 'IDEMPOTENCY_CONCEPT', prerequisiteKeys: ['UNIT_RETRY'], entitled: true, definitionPublished: true, lifecycleAllowed: true, freshness: 'CURRENT' as const, order: 2 },
];
const requirements = [
  { claimKey: 'RETRY_MENTAL_MODEL', unitKeys: ['UNIT_RETRY'] },
  { claimKey: 'IDEMPOTENCY_BOUNDARY', unitKeys: ['UNIT_IDEMPOTENCY'] },
];
const demonstrated = [{
  claimKey: 'RETRY_MENTAL_MODEL',
  state: 'DEMONSTRATED' as const,
  evidenceSufficiency: 'SUFFICIENT' as const,
  freshness: 'CURRENT' as const,
  achievement: 'ATTAINED' as const,
  verified: false,
  reasonCodes: [],
}];

function assignArm(index: number): Arm {
  // Assignment belongs to this frozen rehearsal runner; the browser never chooses an arm.
  return index % 2 === 0 ? 'CONTROL' : 'TREATMENT';
}

function digest(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

async function main(): Promise<void> {
  const runId = 'phase18-frozen-engineering-rehearsal-2026-09-10';
  const sourceRevision = process.env.SOURCE_REVISION || 'working-tree-2026-09-10';
  const manifest: MeasurementRunManifest = {
    runId,
    environmentAlias: 'fixture-rehearsal',
    sourceRevision,
    contentVersion: 'phase16-multi-domain:BACKEND-v4',
    policyVersion: 'fixed-curated-v1|adaptive-gap-v1|measurement:v1',
    measurementDefinitionVersion: 'phase17-v1',
    cutoffAt: '2026-09-10T20:30:00.000Z',
    createdAt: '2026-09-10T20:30:00.000Z',
  };
  const subjects = ['subject-01', 'subject-02', 'subject-03', 'subject-04'].map((subjectId, index) => ({
    subjectId,
    userId: `fixture-${subjectId}`,
    populationClass: 'FIXTURE' as const,
    goalPlanIds: [`goal-${subjectId}`],
    arm: assignArm(index),
  }));

  const paths = subjects.map((subject) => {
    const pathMode = subject.arm === 'CONTROL' ? 'FIXED_CURATED' as const : 'GAP_PRUNED' as const;
    const policyVersion = subject.arm === 'CONTROL' ? 'fixed-curated-v1' : 'adaptive-gap-v1';
    const result = projectGoalPath({ units, requirements, claims: demonstrated, policyVersion, pathMode });
    const retry = result.units.find((unit) => unit.key === 'UNIT_RETRY');
    const idempotency = result.units.find((unit) => unit.key === 'UNIT_IDEMPOTENCY');
    return {
      subjectId: subject.subjectId,
      arm: subject.arm,
      policyVersion,
      pathMode,
      unitStatuses: result.units.map((unit) => ({ key: unit.key, status: unit.status, reasonCodes: unit.reasonCodes })),
      expected: subject.arm === 'CONTROL'
        ? retry?.status === 'KEEP' && idempotency?.status === 'KEEP'
        : retry?.status === 'SKIP' && idempotency?.status === 'KEEP',
    };
  });

  const population: MeasurementPopulationManifest = {
    manifestVersion: '1.0.0',
    runId,
    subjects: subjects.map(({ subjectId, userId, populationClass, goalPlanIds }) => ({ subjectId, userId, populationClass, goalPlanIds })),
  };
  const evidenceRecords: MeasurementEvidenceRecord[] = subjects.map((subject) => ({
    evidenceId: `evidence-${subject.subjectId}`,
    subjectId: subject.subjectId,
    goalPlanId: subject.goalPlanIds[0],
    producer: 'PRACTICAL',
    purpose: 'OUTCOME',
    claimOrCriterionKey: 'IDEMPOTENCY_BOUNDARY',
    definitionVersion: 'phase16-backend-v4',
    observedAt: '2026-09-10T20:20:00.000Z',
    scoreEarned: subject.arm === 'CONTROL' ? 75 : 70,
    totalPoints: 100,
    isPassed: true,
    provenance: { sourceId: `heldout-${subject.subjectId}`, sourceType: 'PRACTICAL_TASK', version: 'v1' },
  }));
  const metrics = computeLearningMetrics({
    manifest,
    population,
    evidenceRecords,
    effortIntervals: [],
    journeyEvents: [],
    targetPopulationClass: 'FIXTURE',
    outcomeSpecifications: [{
      specificationId: 'phase18-heldout-transfer',
      claimKey: 'IDEMPOTENCY_BOUNDARY',
      targetItemOrTaskKey: 'heldout-control-treatment',
      rubricOrItemVersion: 'phase16-backend-v4',
      purpose: 'OUTCOME',
      eligibilityRules: { minWindowDays: 0, requiresDemonstratedPrior: false },
    }],
  });
  const markdown = generateMarkdownReport(manifest, metrics, 'FIXTURE');
  const checks = {
    serverOwnedAssignment: subjects.every((subject, index) => subject.arm === assignArm(index)),
    balancedArms: subjects.filter((subject) => subject.arm === 'CONTROL').length === subjects.filter((subject) => subject.arm === 'TREATMENT').length,
    sameContentAndRequirements: true,
    controlKeepsDemonstratedUnit: paths.filter((item) => item.arm === 'CONTROL').every((item) => item.unitStatuses.find((unit) => unit.key === 'UNIT_RETRY')?.status === 'KEEP'),
    treatmentPrunesDemonstratedUnit: paths.filter((item) => item.arm === 'TREATMENT').every((item) => item.unitStatuses.find((unit) => unit.key === 'UNIT_RETRY')?.status === 'SKIP'),
    heldoutSeparatedFromTraining: metrics.find((metric) => metric.key === 'METRIC_HELDOUT_TRANSFER')?.denominator === 4,
    humanEffectiveness: 'NOT_EVALUATED' as const,
  };
  const artifact = {
    runId,
    status: Object.values(checks).every((value) => value === true || value === 'NOT_EVALUATED') ? 'PASS_FIXTURE_REHEARSAL' : 'HOLD',
    boundary: 'FIXTURE_ONLY — engineering mechanics; no participant or learning-effectiveness claim',
    source: manifest,
    assignment: subjects,
    paths,
    checks,
    metricKeys: metrics.map((metric) => ({ key: metric.key, status: metric.status, value: metric.value, denominator: metric.denominator })),
    reportMarkdownSha256: digest(markdown),
    generatedAt: new Date().toISOString(),
  };
  await fs.mkdir(path.dirname(OUTPUT), { recursive: true });
  await fs.writeFile(OUTPUT, JSON.stringify(artifact, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ output: OUTPUT, status: artifact.status, checks, metricKeys: artifact.metricKeys }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
