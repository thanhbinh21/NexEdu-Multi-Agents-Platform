import { ConflictException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/index.js';
import { checkCreatorMutationEligibility } from '../../infrastructure/clients/auth-client.js';
import { withCourseDraftLock } from '../../modules/curriculum/application/course-authoring-command.js';
import { fetchInternalMediaReadiness } from '../../infrastructure/clients/media-client.js';
import { runCreatorWorkflowCommand } from '../../modules/creator-path/application/creator-workflow-command.js';

/** Preserve legacy wire contracts while serializing every draft transcript mutation with publish. */
export async function writeLegacyTranscript(
  prisma: PrismaService, actor: { userId: string; userRole: string; traceId: string }, lessonId: string,
  command: { commandId?: string; expectedRevision?: number; operation: string; payload: Record<string, unknown> },
  work: (tx: Prisma.TransactionClient) => Promise<Prisma.LessonTranscriptGetPayload<Record<string, never>>>,
): Promise<Prisma.LessonTranscriptGetPayload<Record<string, never>>> {
  const decision = await checkCreatorMutationEligibility(actor.userId, actor.userRole, actor.traceId);
  if (!decision.allowed) {
    if (decision.statusCode === 503) throw new ServiceUnavailableException('Creator authorization unavailable');
    throw new ForbiddenException('Creator credential is not active');
  }
  const lesson = await prisma.lesson.findFirst({ where: { id: lessonId, draftRemovedAt: null, chapter: { draftRemovedAt: null } }, include: { chapter: { include: { course: true } } } });
  if (!lesson) throw new NotFoundException('Lesson not found');
  if (actor.userRole.toUpperCase() !== 'ADMIN' && lesson.chapter.course.instructorId !== actor.userId) throw new ForbiddenException('Forbidden');
  const asset = lesson.mediaAssetId ? (await fetchInternalMediaReadiness([lesson.mediaAssetId], actor.traceId)).get(lesson.mediaAssetId) : null;
  const execute = async (tx: Prisma.TransactionClient) => {
    const locked = await withCourseDraftLock(tx, lesson.chapter.courseId, command.expectedRevision, actor);
    if (locked.course.status === 'ARCHIVED') throw new ConflictException('Course archived');
    const current = await tx.lesson.findUnique({ where: { id: lessonId } });
    if (!current || current.mediaAssetId !== lesson.mediaAssetId || current.draftRemovedAt) throw new ConflictException('STALE_MEDIA');
    const row = await work(tx);
    if (row.lessonVersionId) throw new ConflictException('Published transcript is immutable');
    if (command.operation === 'LEGACY_TRANSCRIPT_REVIEW' && row.mediaAssetId
      && (row.mediaAssetId !== lesson.mediaAssetId || !asset?.contentSha256 || row.videoHash !== asset.contentSha256)) throw new ConflictException('STALE_MEDIA');
    const bound = await tx.lessonTranscript.update({ where: { id: row.id }, data: { mediaAssetId: lesson.mediaAssetId, videoHash: asset?.contentSha256 || null } });
    await tx.lesson.update({ where: { id: lessonId }, data: { transcriptSelections: { ...((current.transcriptSelections || {}) as Record<string, string>), [row.language]: row.id } } });
    await tx.course.update({ where: { id: lesson.chapter.courseId }, data: { draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds } });
    return bound;
  };
  if (!command.commandId) return prisma.$transaction(execute);
  const result = await runCreatorWorkflowCommand(prisma, { actorId: actor.userId, commandId: command.commandId, courseId: lesson.chapter.courseId,
    subjectId: lessonId, subjectType: 'LESSON_TRANSCRIPT', operation: command.operation, payload: command.payload, traceId: actor.traceId }, async tx => {
    const row = await execute(tx);
    return { result: { transcriptId: row.id }, fromState: {}, toState: { transcriptId: row.id } };
  });
  const row = await prisma.lessonTranscript.findUnique({ where: { id: result.transcriptId } });
  if (!row) throw new NotFoundException('Transcript not found');
  return row;
}
