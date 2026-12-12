import type { Prisma } from '../../generated/prisma/index.js';

export async function lockAssessmentAttempt(tx: Prisma.TransactionClient, attemptId: string) {
  const reference = await tx.assessmentAttempt.findUnique({
    where: { id: attemptId },
    select: { enrollmentId: true },
  });
  if (!reference) return null;

  await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${reference.enrollmentId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "assessment_attempts" WHERE id = ${attemptId} FOR UPDATE`;
  return reference;
}
