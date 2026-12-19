import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
const auth = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => auth);
vi.mock('../../src/infrastructure/clients/media-client.js', () => ({ fetchInternalMediaReadiness: vi.fn() }));
vi.mock('../../src/infrastructure/clients/ai-transcription-client.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/infrastructure/clients/ai-transcription-client.js')>(),
  getAiTranscriptionProfile: vi.fn(),
}));
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { TranscriptionService } from '../../src/modules/transcription/transcription.service.js';
import { TranscriptionWorker } from '../../src/modules/transcription/transcription.worker.js';
import { TranscriptCommandService } from '../../src/modules/transcription/application/transcript-command.service.js';
import { fetchInternalMediaReadiness } from '../../src/infrastructure/clients/media-client.js';
import { getAiTranscriptionProfile } from '../../src/infrastructure/clients/ai-transcription-client.js';

describe('Transcription commands on the normal development Course database', () => {
  const db = new PrismaService(), service = new TranscriptionService(db);
  const actor = { userId: crypto.randomUUID(), userRole: 'CREATOR' }, courseId = crypto.randomUUID(), chapterId = crypto.randomUUID(), lessonId = crypto.randomUUID(), mediaId = crypto.randomUUID();
  const revision = async () => (await db.course.findUniqueOrThrow({ where: { id: courseId } })).draftRevision;
  const command = async () => ({ commandId: crypto.randomUUID(), expectedRevision: await revision() });
  beforeAll(async () => {
    await db.course.create({ data: { id: courseId, title: 'Transcription database fixture', slug: `transcription-${courseId}`, instructorId: actor.userId } });
    await db.chapter.create({ data: { id: chapterId, courseId, title: 'Technical fixture' } });
    await db.lesson.create({ data: { id: lessonId, chapterId, title: 'Upload fixture', mediaAssetId: mediaId, duration: 10 } });
  });
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'test'); vi.stubEnv('COURSE_TRANSCRIPTION_ENABLED', 'true'); vi.stubEnv('COURSE_TRANSCRIPTION_MODE', 'mock');
    auth.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true, eligibility: { role: 'CREATOR', accountStatus: 'ACTIVE', eligible: true, credentialStatus: 'ACTIVE', credential: { status: 'ACTIVE' } } });
    vi.mocked(fetchInternalMediaReadiness).mockImplementation(async ids => new Map(ids.map(id => [id, {
      id, contentSha256: 'a'.repeat(64), uploaderId: actor.userId, courseId, lessonId, type: 'VIDEO', status: 'UPLOADED',
    }])));
  });
  afterAll(async () => {
    await db.creatorWorkflowCommand.deleteMany({ where: { courseId } });
    await db.transcriptJob.deleteMany({ where: { actorId: actor.userId } });
    await db.transcriptQuotaUsage.deleteMany({ where: { actorId: actor.userId } });
    await db.lessonTranscript.deleteMany({ where: { lessonId } });
    await db.lesson.deleteMany({ where: { chapterId } });
    await db.chapter.deleteMany({ where: { courseId } });
    await db.course.deleteMany({ where: { id: courseId } });
    await db.$disconnect(); vi.unstubAllEnvs();
  });
  it('commits one job/receipt for concurrent exact replay; rejects a second active job', async () => {
    const input = { ...await command(), language: 'vi' as const, providerConsent: true as const };
    const [a, b] = await Promise.all([service.create(courseId, lessonId, input, actor), service.create(courseId, lessonId, input, actor)]);
    expect(a.jobId).toBe(b.jobId);
    expect(await db.transcriptJob.findUnique({ where: { id: a.jobId } })).toMatchObject({ mediaAssetId: mediaId, videoHash: 'a'.repeat(64) });
    expect(await db.transcriptJob.count({ where: { lessonId } })).toBe(1);
    await expect(service.create(courseId, lessonId, { ...input, commandId: crypto.randomUUID() }, actor)).rejects.toThrow('đang có job');
    await expect(service.create(courseId, lessonId, { ...input, language: 'en' }, actor)).rejects.toThrow('COMMAND_REUSED');
    await db.transcriptJob.update({ where: { id: a.jobId }, data: { status: 'FAILED' } });
  });
  it('does not advertise or enqueue Cloudflare when the AI service advertises another provider', async () => {
    vi.stubEnv('COURSE_TRANSCRIPTION_MODE', 'cloudflare');
    vi.mocked(getAiTranscriptionProfile).mockResolvedValue({ enabled: true, configured: true, mode: 'openai-compatible',
      provider: 'groq', model: 'whisper-large-v3', qualified: true, unqualifiedTest: false, message: '' });
    expect((await service.capability(courseId, lessonId, actor)).enabled).toBe(false);
    await expect(service.create(courseId, lessonId, { ...await command(), language: 'en', providerConsent: true }, actor))
      .rejects.toThrow('AI transcript chưa khả dụng.');
  });
  it('keeps replay readable with flag off and forbids new jobs', async () => {
    const input = { ...await command(), language: 'en' as const, providerConsent: true as const };
    const first = await service.create(courseId, lessonId, input, actor);
    vi.stubEnv('COURSE_TRANSCRIPTION_ENABLED', 'false');
    expect((await service.create(courseId, lessonId, input, actor)).replayed).toBe(true);
    await expect(service.create(courseId, lessonId, { ...input, commandId: crypto.randomUUID() }, actor)).rejects.toThrow('chưa khả dụng');
    const worker = new TranscriptionWorker(db, service), process = vi.spyOn(worker, 'process');
    await worker.tick();
    expect(process).not.toHaveBeenCalled();
    expect(await db.transcriptJob.findUnique({ where: { id: first.jobId } })).toMatchObject({ status: 'QUEUED', dispatchedAt: null });
    await db.transcriptJob.update({ where: { id: first.jobId }, data: { status: 'FAILED' } });
  });
  it('selects and reviews an exact artifact; editing creates an immutable pending child with CAS/replay', async () => {
    const original = await db.lessonTranscript.create({ data: { lessonId, sourceType: 'AUTO_STT', status: 'READY', reviewStatus: 'PENDING',
      mediaAssetId: mediaId, videoHash: 'a'.repeat(64), durationSec: 10, durationExactSec: 9.25, fullText: 'React', segments: [{ start: 0, end: 2, text: 'React' }] } });
    await service.mutate(courseId, lessonId, original.id, 'select', await command(), actor);
    await service.mutate(courseId, lessonId, original.id, 'review', { ...await command(), decision: 'APPROVED' }, actor);
    const save = { ...await command(), segments: [{ start: 0, end: 2, text: 'React hooks' }] };
    const child = await service.mutate(courseId, lessonId, original.id, 'save', save, actor);
    expect((await service.mutate(courseId, lessonId, original.id, 'save', save, actor)).transcriptId).toBe(child.transcriptId);
    expect(await db.lessonTranscript.findUnique({ where: { id: original.id } })).toMatchObject({ fullText: 'React', reviewStatus: 'APPROVED' });
    expect(await db.lessonTranscript.findUnique({ where: { id: child.transcriptId } })).toMatchObject({ parentTranscriptId: original.id, fullText: 'React hooks', reviewStatus: 'PENDING' });
    await expect(service.mutate(courseId, lessonId, original.id, 'save', { ...save, commandId: crypto.randomUUID() }, actor)).rejects.toThrow('DRAFT_REVISION_CONFLICT');
    await expect(service.mutate(courseId, lessonId, original.id, 'save', { ...save, segments: [{ start: 0, end: 2, text: 'changed intent' }] }, actor)).rejects.toThrow('COMMAND_REUSED');
    const list = await service.list(courseId, lessonId, actor);
    expect(list.transcripts.find(row => row.id === child.transcriptId)?.selected).toBe(true);
  });
  it('rolls back draft selection when the approval write fails inside the real database transaction', async () => {
    const row = await db.lessonTranscript.create({ data: { lessonId, sourceType: 'MANUAL', status: 'READY', reviewStatus: 'PENDING',
      language: 'en', fullText: 'Approval rollback fixture', durationSec: 10, durationExactSec: 9.25, segments: [] } });
    await db.lesson.update({ where: { id: lessonId }, data: { transcriptSelections: { en: 'previous-selection' } } });
    const commandId = crypto.randomUUID();
    const expectedRevision = await revision();
    const originalTransaction = db.$transaction.bind(db);
    let selectionWritten = false, approvalWritten = false;
    const transactionSpy = vi.spyOn(db, '$transaction').mockImplementation(async (...args: any[]) => {
      const [callback, options] = args;
      if (typeof callback !== 'function') return originalTransaction(...args as [any, any]);
      return originalTransaction((tx: any) => callback(new Proxy(tx, {
        get(target, property) {
          if (property === 'lesson') {
            const delegate = Reflect.get(target, property, target);
            return new Proxy(delegate, {
              get(model, method) {
                if (method === 'update') return async (input: any) => {
                  const updated = await model.update(input);
                  if (input.data.transcriptSelections) selectionWritten = true;
                  return updated;
                };
                const value = Reflect.get(model, method, model);
                return typeof value === 'function' ? value.bind(model) : value;
              },
            });
          }
          if (property === 'lessonTranscript') {
            const delegate = Reflect.get(target, property, target);
            return new Proxy(delegate, {
              get(model, method) {
                if (method === 'update') return async (input: any) => {
                  const updated = await model.update(input);
                  if (input.data.reviewStatus === 'APPROVED') {
                    approvalWritten = true;
                    throw new Error('injected approval write failure');
                  }
                  return updated;
                };
                const value = Reflect.get(model, method, model);
                return typeof value === 'function' ? value.bind(model) : value;
              },
            });
          }
          const value = Reflect.get(target, property, target);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      })), options);
    });
    try {
      await expect(service.mutate(courseId, lessonId, row.id, 'review', {
        commandId, expectedRevision, decision: 'APPROVED',
      }, actor)).rejects.toThrow('injected approval write failure');
      expect({ selectionWritten, approvalWritten }).toEqual({ selectionWritten: true, approvalWritten: true });
      expect(await db.lesson.findUniqueOrThrow({ where: { id: lessonId } })).toMatchObject({
        transcriptSelections: { en: 'previous-selection' },
      });
      expect(await db.lessonTranscript.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ reviewStatus: 'PENDING', reviewedBy: null });
      expect(await db.course.findUniqueOrThrow({ where: { id: courseId } })).toMatchObject({ draftRevision: expectedRevision });
      expect(await db.creatorWorkflowCommand.count({ where: { actorId: actor.userId, commandId } })).toBe(0);
    } finally {
      transactionSpy.mockRestore();
    }
  });
  it('keeps legacy transcript review and draft selection in one version-bound command', async () => {
    const row = await db.lessonTranscript.create({ data: { lessonId, sourceType: 'MANUAL', status: 'READY', reviewStatus: 'PENDING',
      language: 'vi', mediaAssetId: mediaId, videoHash: 'a'.repeat(64), fullText: 'Legacy approval fixture', segments: [] } });
    await db.lesson.update({ where: { id: lessonId }, data: { transcriptSelections: { vi: 'previous-selection' } } });
    const expectedRevision = await revision(), commandId = crypto.randomUUID();
    const command = { transcriptId: row.id, decision: 'APPROVED', commandId, expectedRevision };
    const legacy = new TranscriptCommandService(db);

    const result = await legacy.review(lessonId, actor.userId, actor.userRole, '', command);
    const replay = await legacy.review(lessonId, actor.userId, actor.userRole, '', command);

    expect(result).toMatchObject({ statusCode: 200, data: { id: row.id, reviewStatus: 'APPROVED' } });
    expect(replay).toMatchObject({ statusCode: 200, data: { id: row.id, reviewStatus: 'APPROVED' } });
    expect((await db.lesson.findUniqueOrThrow({ where: { id: lessonId } })).transcriptSelections).toEqual({ vi: row.id });
    expect(await revision()).toBe(expectedRevision + 1);
  });
  it('rejects malformed timestamps, foreign owners, suspended credentials and frozen artifacts', async () => {
    const row = await db.lessonTranscript.findFirstOrThrow({ where: { lessonId } });
    await expect(service.mutate(courseId, lessonId, row.id, 'save', { ...await command(), segments: [{ start: 4, end: 3, text: 'bad' }] }, actor)).rejects.toThrow('Mốc thời gian');
    await expect(service.mutate(courseId, lessonId, row.id, 'save', { ...await command(), segments: [{ start: 0, end: 9.9, text: 'Past the actual video end' }] }, actor)).rejects.toThrow('Mốc thời gian');
    await expect(service.list(courseId, lessonId, { ...actor, userId: crypto.randomUUID() })).rejects.toThrow('Không tìm thấy');
    auth.checkCreatorMutationEligibility.mockResolvedValueOnce({ allowed: false, statusCode: 403 });
    await expect(service.list(courseId, lessonId, actor)).rejects.toThrow('không hoạt động');
    const frozen = await db.lessonTranscript.create({ data: { lessonId, lessonVersionId: crypto.randomUUID(), sourceType: 'MANUAL', status: 'READY', reviewStatus: 'APPROVED', fullText: 'Frozen' } });
    await expect(service.mutate(courseId, lessonId, frozen.id, 'review', { ...await command(), decision: 'REJECTED' }, actor)).rejects.toThrow('Không có bản');
  });
  it('recovers a pre-dispatch lease but fails an uncertain dispatch and enforces one global worker', async () => {
    // This test uses the normal queue; never claim a user's development job.
    const foreignActive = await db.transcriptJob.count({ where: { actorId: { not: actor.userId }, status: { in: ['QUEUED', 'PROCESSING'] } } });
    if (foreignActive) throw new Error('Run lease acceptance when the normal development transcription queue is idle.');
    const otherLessonId = crypto.randomUUID();
    await db.lesson.create({ data: { id: otherLessonId, chapterId, title: 'Expired dispatch fixture', mediaAssetId: mediaId } });
    const old = new Date(Date.now() - 120_000);
    const dispatched = await db.transcriptJob.create({ data: { lessonId: otherLessonId, actorId: actor.userId, sourceType: 'UPLOAD', status: 'PROCESSING', lockedAt: old, dispatchedAt: old, leaseToken: crypto.randomUUID() } });
    const beforeDispatch = await db.transcriptJob.create({ data: { lessonId, actorId: actor.userId, sourceType: 'UPLOAD', status: 'PROCESSING', lockedAt: old, leaseToken: crypto.randomUUID() } });
    const worker = new TranscriptionWorker(db, service), second = new TranscriptionWorker(db, service);
    const process = vi.spyOn(worker, 'process').mockResolvedValue(undefined), secondProcess = vi.spyOn(second, 'process').mockResolvedValue(undefined);
    await worker.tick(); await second.tick();
    expect(await db.transcriptJob.findUnique({ where: { id: dispatched.id } })).toMatchObject({ status: 'FAILED', lastError: 'DISPATCH_OUTCOME_UNKNOWN' });
    expect(await db.transcriptJob.findUnique({ where: { id: beforeDispatch.id } })).toMatchObject({ status: 'PROCESSING', attempts: 1 });
    expect(process).toHaveBeenCalledTimes(1); expect(secondProcess).not.toHaveBeenCalled();
    await db.transcriptJob.update({ where: { id: beforeDispatch.id }, data: { status: 'FAILED' } });
  });
  it('retains dispatched quota usage independently of a deleted job', async () => {
    const jobId = crypto.randomUUID();
    await db.transcriptQuotaUsage.create({ data: { jobId, actorId: actor.userId, provider: 'mock', quotaDate: '2026-10-24', seconds: 30 } });
    await db.transcriptJob.deleteMany({ where: { lessonId } });
    expect(await db.transcriptQuotaUsage.findUnique({ where: { jobId } })).toMatchObject({ seconds: 30 });
  });
  it('marks a changed content digest stale before dispatch or quota reservation', async () => {
    const job = await db.transcriptJob.create({ data: { lessonId, actorId: actor.userId, mediaAssetId: mediaId,
      sourceType: 'UPLOAD', videoHash: 'b'.repeat(64), provider: 'mock', model: 'mock:transcription-v1', status: 'PROCESSING', leaseToken: crypto.randomUUID() } });
    vi.mocked(fetchInternalMediaReadiness).mockResolvedValueOnce(new Map([[mediaId, {
      id: mediaId, contentSha256: 'a'.repeat(64), uploaderId: actor.userId, courseId, lessonId, type: 'VIDEO', status: 'UPLOADED',
    }]]) as Awaited<ReturnType<typeof fetchInternalMediaReadiness>>);
    await new TranscriptionWorker(db, service).process(job);
    expect(await db.transcriptJob.findUnique({ where: { id: job.id } })).toMatchObject({ status: 'STALE', lastError: 'STALE_MEDIA', dispatchedAt: null });
    expect(await db.transcriptQuotaUsage.count({ where: { jobId: job.id } })).toBe(0);
  });
  it('edits a legacy timed manual transcript when lesson duration is still unknown', async () => {
    await db.lesson.update({ where: { id: lessonId }, data: { duration: 0 } });
    const manual = await db.lessonTranscript.create({ data: { lessonId, sourceType: 'MANUAL', status: 'READY',
      fullText: 'Manual legacy fixture', segments: [{ start: 0, end: 5, text: 'Manual legacy fixture' }] } });
    const saved = await service.mutate(courseId, lessonId, manual.id, 'save', {
      ...await command(), segments: [{ start: 0, end: 4.5, text: 'Updated manual fixture' }],
    }, actor);
    expect(await db.lessonTranscript.findUnique({ where: { id: saved.transcriptId } })).toMatchObject({ reviewStatus: 'PENDING', parentTranscriptId: manual.id });
  });
  it('rejects a foreign media owner before creating a job', async () => {
    vi.mocked(fetchInternalMediaReadiness).mockResolvedValueOnce(new Map([[mediaId, {
      id: mediaId, contentSha256: 'a'.repeat(64), uploaderId: crypto.randomUUID(), courseId, lessonId, type: 'VIDEO', status: 'UPLOADED',
    }]]));
    const before = await db.transcriptJob.count({ where: { lessonId } });
    await expect(service.create(courseId, lessonId, { ...await command(), language: 'vi', providerConsent: true }, actor)).rejects.toThrow('Video không thuộc Creator');
    expect(await db.transcriptJob.count({ where: { lessonId } })).toBe(before);
  });

  it('reuses only the requested output language and preserves translation provenance during edits', async () => {
    const original = await db.lessonTranscript.create({ data: { lessonId, sourceType: 'AUTO_STT',
      contentKind: 'VERBATIM_TRANSCRIPT', provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', language: 'en',
      videoHash: 'd'.repeat(64), mediaAssetId: mediaId, status: 'READY', reviewStatus: 'APPROVED',
      durationExactSec: 10, fullText: 'Hello.', segments: [{ start: 1, end: 2, text: 'Hello.' }] } });
    const lookup = (target?: 'vi' | 'en') => (service as any).reusableCaption(db, actor.userId, 'd'.repeat(64), 'cloudflare', '@cf/openai/whisper-large-v3-turbo', target);
    expect(await lookup('vi')).toBeNull();
    expect(await lookup('en')).toBeNull(); // Old language hints are not detected source-language evidence.
    await db.lessonTranscript.update({ where: { id: original.id }, data: { sourceLanguage: 'en' } });
    expect(await lookup('en')).toMatchObject({ source: { id: original.id } });
    const translation = await db.lessonTranscript.create({ data: { lessonId, sourceType: 'AUTO_STT',
      contentKind: 'TRANSLATED_TRANSCRIPT', sourceLanguage: 'en', provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', language: 'vi',
      videoHash: 'd'.repeat(64), mediaAssetId: mediaId, status: 'READY', reviewStatus: 'APPROVED',
      durationExactSec: 10, fullText: 'Xin chào.', segments: [{ start: 1, end: 2, text: 'Xin chào.' }] } });
    expect(await lookup('vi')).toMatchObject({ source: { id: translation.id, sourceLanguage: 'en', contentKind: 'TRANSLATED_TRANSCRIPT' } });
    expect(await lookup()).toMatchObject({ source: { id: original.id } });
    // Use the owner edit command with its exact media digest; the reviewed source remains untouched.
    await db.lessonTranscript.update({ where: { id: translation.id }, data: { videoHash: 'a'.repeat(64) } });
    const saved = await service.mutate(courseId, lessonId, translation.id, 'save', { ...await command(),
      segments: [{ start: 1, end: 2, text: 'Xin chào bạn.' }] }, actor);
    expect(await db.lessonTranscript.findUnique({ where: { id: saved.transcriptId } }))
      .toMatchObject({ contentKind: 'TRANSLATED_TRANSCRIPT', sourceLanguage: 'en', language: 'vi', reviewStatus: 'PENDING' });
  });

  it('recovers an approved published caption after the mutable source becomes stale', async () => {
    vi.stubEnv('COURSE_TRANSCRIPTION_MODE', 'cloudflare');
    vi.mocked(getAiTranscriptionProfile).mockResolvedValue({ enabled: true, configured: true, mode: 'cloudflare',
      provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', qualified: false, unqualifiedTest: true, message: '' });
    const version = await db.courseVersion.create({ data: { courseId, versionNumber: 1, title: 'Caption snapshot fixture',
      status: 'PUBLISHED', publishedAt: new Date(), sourceFingerprint: crypto.randomUUID() } });
    const section = await db.sectionVersion.create({ data: { courseVersionId: version.id, stableSectionKey: chapterId, title: 'Source' } });
    const snapshotLesson = await db.lessonVersion.create({ data: { sectionVersionId: section.id,
      stableLessonKey: `lesson:${lessonId}`, title: 'Snapshot', mediaAssetId: mediaId } });
    const segments = [{ start: 1, end: 2, text: 'Approved speech.' }];
    const snapshot = await db.lessonTranscript.create({ data: { lessonId, lessonVersionId: snapshotLesson.id,
      sourceType: 'AUTO_STT', contentKind: 'VERBATIM_TRANSCRIPT', status: 'READY', reviewStatus: 'APPROVED',
      provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', language: 'en', videoHash: 'a'.repeat(64),
      mediaAssetId: mediaId, durationExactSec: 10, fullText: 'Approved speech.', segments } });
    const lookup = () => (service as any).reusableCaption(db, actor.userId, 'a'.repeat(64), 'cloudflare', '@cf/openai/whisper-large-v3-turbo');
    try {
      expect(await lookup()).toMatchObject({ source: { id: snapshot.id }, segments });
      const created = await service.create(courseId, lessonId, { ...await command(), language: 'en', providerConsent: true }, actor);
      const job = await db.transcriptJob.findUniqueOrThrow({ where: { id: created.jobId } });
      expect(job).toMatchObject({ status: 'COMPLETED', dispatchedAt: null, reservedSeconds: 0 });
      expect(await db.lessonTranscript.findUnique({ where: { id: job.transcriptId! } }))
        .toMatchObject({ parentTranscriptId: snapshot.id, lessonVersionId: null, reviewStatus: 'PENDING', segments });
      expect(await db.transcriptQuotaUsage.count({ where: { jobId: job.id } })).toBe(0);
      expect(await db.lessonTranscript.findUnique({ where: { id: snapshot.id } })).toEqual(snapshot);
      await db.courseVersion.update({ where: { id: version.id }, data: { status: 'DRAFT' } });
      expect(await lookup()).toBeNull();
      await db.courseVersion.update({ where: { id: version.id }, data: { status: 'PUBLISHED' } });
      await db.lessonVersion.update({ where: { id: snapshotLesson.id }, data: { mediaAssetId: crypto.randomUUID() } });
      expect(await lookup()).toBeNull();
      await db.lessonVersion.update({ where: { id: snapshotLesson.id }, data: { mediaAssetId: mediaId, stableLessonKey: crypto.randomUUID() } });
      expect(await lookup()).toBeNull();
      await db.lessonVersion.update({ where: { id: snapshotLesson.id }, data: { stableLessonKey: `lesson:${lessonId}` } });
      await db.lessonTranscript.update({ where: { id: snapshot.id }, data: { lessonVersionId: crypto.randomUUID() } });
      expect(await lookup()).toBeNull();
    } finally {
      await db.lessonTranscript.delete({ where: { id: snapshot.id } });
      await db.courseVersion.delete({ where: { id: version.id } });
    }
  });

  it('reuses only approved same-owner identical-media captions, preserving their language without dispatch or quota', async () => {
    vi.stubEnv('COURSE_TRANSCRIPTION_MODE', 'cloudflare');
    vi.mocked(getAiTranscriptionProfile).mockResolvedValue({ enabled: true, configured: true, mode: 'cloudflare',
      provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', qualified: false, unqualifiedTest: true, message: '' });
    await db.lesson.update({ where: { id: lessonId }, data: { sourceType: 'UPLOAD', duration: 10 } });
    await db.transcriptJob.updateMany({ where: { lessonId, status: { in: ['QUEUED', 'PROCESSING'] } }, data: { status: 'FAILED' } });
    const sourceCourse = await db.course.create({ data: { title: 'Caption reuse fixture', slug: `caption-reuse-${crypto.randomUUID()}`, instructorId: actor.userId } });
    const sourceChapter = await db.chapter.create({ data: { courseId: sourceCourse.id, title: 'Source' } });
    const sourceLesson = await db.lesson.create({ data: { chapterId: sourceChapter.id, title: 'Source', sourceType: 'UPLOAD' } });
    const segments = [{ start: 1, end: 2, text: 'Hello.' }, { start: 4, end: 5, text: 'Next.' }];
    const source = await db.lessonTranscript.create({ data: { lessonId: sourceLesson.id, sourceType: 'AUTO_STT',
      provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', language: 'en', videoHash: 'a'.repeat(64),
      mediaAssetId: crypto.randomUUID(), status: 'READY', reviewStatus: 'APPROVED', durationExactSec: 10,
      fullText: 'Hello. Next.', segments, generatedAt: new Date('2026-12-04T00:00:00Z') } });
    try {
      const input = { ...await command(), language: 'vi' as const, providerConsent: true as const };
      const result = await service.create(courseId, lessonId, input, actor);
      const createdJob = await db.transcriptJob.findUniqueOrThrow({ where: { id: result.jobId } });
      expect(createdJob).toMatchObject({ status: 'COMPLETED', dispatchedAt: null, reservedSeconds: 0 });
      expect(await db.transcriptQuotaUsage.count({ where: { jobId: result.jobId } })).toBe(0);
      expect(await db.lessonTranscript.findUnique({ where: { id: createdJob.transcriptId! } }))
        .toMatchObject({ lessonId, mediaAssetId: mediaId, parentTranscriptId: source.id, segments,
          fullText: source.fullText, generatedAt: source.generatedAt, reviewStatus: 'PENDING', language: 'en' });
      expect((await service.create(courseId, lessonId, input, actor)).jobId).toBe(result.jobId);
      expect(await db.lessonTranscript.findUnique({ where: { id: source.id } })).toEqual(source);

      const variants = [
        { videoHash: 'b'.repeat(64) }, { reviewStatus: 'PENDING' },
        { segments: [] }, { segments: [{ start: 1, end: 20, text: 'Hello. Next.' }] },
        { fullText: 'Different speech.' },
      ];
      for (const variant of variants) {
        await db.lessonTranscript.update({ where: { id: source.id }, data: { language: source.language,
          videoHash: source.videoHash, reviewStatus: source.reviewStatus, segments, fullText: source.fullText, ...variant } });
        const next = await service.create(courseId, lessonId, { ...await command(), language: 'en', providerConsent: true }, actor);
        expect(await db.transcriptJob.findUnique({ where: { id: next.jobId } })).toMatchObject({ status: 'QUEUED', transcriptId: null });
        await db.transcriptJob.update({ where: { id: next.jobId }, data: { status: 'FAILED' } });
      }
      await db.lessonTranscript.update({ where: { id: source.id }, data: { fullText: source.fullText, segments, reviewStatus: 'APPROVED' } });
      await db.course.update({ where: { id: sourceCourse.id }, data: { instructorId: crypto.randomUUID() } });
      const foreign = await service.create(courseId, lessonId, { ...await command(), language: 'en', providerConsent: true }, actor);
      expect(await db.transcriptJob.findUnique({ where: { id: foreign.jobId } })).toMatchObject({ status: 'QUEUED', transcriptId: null });
      await db.transcriptJob.update({ where: { id: foreign.jobId }, data: { status: 'FAILED' } });
    } finally {
      await db.lessonTranscript.deleteMany({ where: { lessonId: sourceLesson.id } });
      await db.lesson.delete({ where: { id: sourceLesson.id } });
      await db.chapter.delete({ where: { id: sourceChapter.id } });
      await db.course.delete({ where: { id: sourceCourse.id } });
    }
  });
});
