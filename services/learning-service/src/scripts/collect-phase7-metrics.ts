import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';

const prisma = new PrismaClient();

function percent(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 10_000) / 100 : null;
}

function snapshot(key: string, rule: string, numerator: number, denominator: number, capturedAt: string) {
  return denominator > 0
    ? { key, status: 'AVAILABLE', value: percent(numerator, denominator), numerator, denominator, rule, capturedAt }
    : { key, status: 'NOT_AVAILABLE', value: null, numerator: null, denominator: 0, rule, capturedAt };
}

async function main() {
  const capturedAt = new Date().toISOString();
  const enrollments = await prisma.enrollment.findMany({ select: { id: true, enrolledAt: true } });
  const enrollmentIds = new Set(enrollments.map((enrollment) => enrollment.id));
  const enrollmentById = new Map(enrollments.map((enrollment) => [enrollment.id, enrollment]));
  const events = enrollments.length === 0
    ? []
    : await prisma.learningJourneyEvent.findMany({
      where: { eventType: { in: ['ENROLLMENT_ACTIVATED', 'LEARNING_DAY_ACTIVE'] } },
      select: { eventType: true, entityId: true, occurredAt: true },
    });
  const activationAt = new Map(events
    .filter((event) => event.eventType === 'ENROLLMENT_ACTIVATED' && enrollmentIds.has(event.entityId || ''))
    .map((event) => [event.entityId!, event.occurredAt]));
  const activated = new Set(activationAt.keys());
  const retentionReady = enrollments.filter((enrollment) => {
    const activatedAt = activationAt.get(enrollment.id);
    return activatedAt && Date.now() - activatedAt.getTime() >= 13 * 24 * 60 * 60 * 1000;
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
    cohort: { eligibleEnrollments: enrollments.length },
    metrics: [
      snapshot('activation_24h', 'canonical ENROLLMENT_ACTIVATED within 24h / eligible enrollments', activated.size, enrollments.length, capturedAt),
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
