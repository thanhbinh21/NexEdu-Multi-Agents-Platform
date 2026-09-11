/**
 * HISTORICAL ARCHIVED COLLECTOR (Phase 7)
 * NOTICE: Do not use this script for current research evaluation or technical gates.
 * Use canonical CLI: pnpm --filter @lms/learning-service metrics:learning
 */
import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';

const prisma = new PrismaClient();
const RETENTION_WINDOW_DAYS = 13;

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

function parseDate(value: string | undefined, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function percent(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 10_000) / 100 : null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 === 0
    ? Math.round((ordered[middle - 1] + ordered[middle]) / 2)
    : ordered[middle];
}

function snapshot(key: string, rule: string, numerator: number, denominator: number, capturedAt: string, value?: number | null) {
  return denominator > 0
    ? { key, status: 'AVAILABLE', value: value ?? percent(numerator, denominator), numerator, denominator, rule, capturedAt }
    : { key, status: 'NOT_AVAILABLE', value: null, numerator: null, denominator: 0, rule, capturedAt };
}

async function main() {
  const capturedAtDate = new Date();
  const from = parseDate(option('from'), new Date(capturedAtDate.getTime() - 30 * 24 * 60 * 60 * 1000));
  const requestedTo = parseDate(option('to'), capturedAtDate);
  const to = requestedTo.getTime() < capturedAtDate.getTime() ? requestedTo : capturedAtDate;
  if (from.getTime() > to.getTime()) throw new Error('--from must be before or equal to --to');
  const capturedAt = capturedAtDate.toISOString();
  const enrollments = await prisma.enrollment.findMany({
    where: { enrolledAt: { gte: from, lte: to }, revokedAt: null },
    select: { id: true, enrolledAt: true },
  });
  const enrollmentIds = new Set(enrollments.map((enrollment) => enrollment.id));
  const enrollmentById = new Map(enrollments.map((enrollment) => [enrollment.id, enrollment]));
  const events = enrollments.length === 0
    ? []
    : await prisma.learningJourneyEvent.findMany({
      where: { occurredAt: { gte: from, lte: to }, eventType: { in: ['ENROLLMENT_ACTIVATED', 'PRACTICE_STARTED', 'LEARNING_DAY_ACTIVE'] } },
      select: { eventType: true, entityId: true, occurredAt: true, metadata: true },
    });
  const activationAt = new Map<string, Date>();
  for (const event of events) {
    if (event.eventType !== 'ENROLLMENT_ACTIVATED' || !event.entityId || !enrollmentIds.has(event.entityId)) continue;
    const current = activationAt.get(event.entityId);
    if (!current || event.occurredAt < current) activationAt.set(event.entityId, event.occurredAt);
  }
  const activatedWithin24h = new Set([...activationAt.entries()].filter(([id, occurredAt]) => {
    const enrollment = enrollmentById.get(id);
    return enrollment
      && occurredAt.getTime() >= enrollment.enrolledAt.getTime()
      && occurredAt.getTime() <= enrollment.enrolledAt.getTime() + 24 * 60 * 60 * 1000;
  }).map(([id]) => id));
  const firstPracticeAt = new Map<string, Date>();
  for (const event of events) {
    if (event.eventType !== 'PRACTICE_STARTED') continue;
    const metadata = event.metadata && typeof event.metadata === 'object' ? event.metadata as Record<string, unknown> : {};
    const enrollmentId = typeof metadata.enrollmentId === 'string' ? metadata.enrollmentId : null;
    if (!enrollmentId || !enrollmentIds.has(enrollmentId) || metadata.requiresAssessment !== true) continue;
    if (!firstPracticeAt.has(enrollmentId) || event.occurredAt < firstPracticeAt.get(enrollmentId)!) firstPracticeAt.set(enrollmentId, event.occurredAt);
  }
  const completionDecisions = enrollments.length === 0
    ? []
    : await prisma.completionDecision.findMany({
      where: { enrollmentId: { in: [...enrollmentIds] }, evaluatedAt: { lte: to } },
      orderBy: { evaluatedAt: 'desc' },
      select: { enrollmentId: true, outcome: true },
    });
  const latestDecision = new Map<string, { outcome: string }>();
  for (const decision of completionDecisions) if (!latestDecision.has(decision.enrollmentId)) latestDecision.set(decision.enrollmentId, decision);
  const retentionReady = enrollments.filter((enrollment) => {
    const activatedAt = activationAt.get(enrollment.id);
    return activatedAt && to.getTime() - activatedAt.getTime() >= RETENTION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  });
  const retained = new Set(events.filter((event) => event.eventType === 'LEARNING_DAY_ACTIVE' && enrollmentIds.has(event.entityId || '')).flatMap((event) => {
    const enrollment = enrollmentById.get(event.entityId || '');
    if (!enrollment || !retentionReady.some((item) => item.id === enrollment.id)) return [];
    const activatedAt = activationAt.get(enrollment.id);
    if (!activatedAt) return [];
    const day = (event.occurredAt.getTime() - activatedAt.getTime()) / (24 * 60 * 60 * 1000);
    return day >= 7 && day <= 13 ? [event.entityId] : [];
  }));
  console.log(JSON.stringify({
    capturedAt,
    cohort: { from: from.toISOString(), to: to.toISOString(), eligibleEnrollments: enrollments.length },
    metrics: [
      snapshot('activation_24h', 'canonical ENROLLMENT_ACTIVATED within 24h / eligible enrollments', activatedWithin24h.size, enrollments.length, capturedAt),
      snapshot(
        'median_time_to_practice_minutes',
        'median enrolledAt → first PRACTICE_STARTED for assessment-required versions',
        firstPracticeAt.size,
        firstPracticeAt.size,
        capturedAt,
        median([...firstPracticeAt.entries()].flatMap(([id, practiceAt]) => {
          const enrollment = enrollmentById.get(id);
          return enrollment ? [Math.max(0, Math.round((practiceAt.getTime() - enrollment.enrolledAt.getTime()) / 60_000))] : [];
        })),
      ),
      snapshot(
        'completion',
        'latest canonical COMPLETED decision / eligible enrollments',
        enrollments.filter((enrollment) => latestDecision.get(enrollment.id)?.outcome === 'COMPLETED').length,
        enrollments.length,
        capturedAt,
      ),
      snapshot('retention_day_7_13', 'active day 7–13 / activated cohort with a 13-day observation window', [...retained].length, retentionReady.length, capturedAt),
    ],
  }, null, 2));
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
