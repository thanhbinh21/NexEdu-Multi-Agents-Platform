import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchMedia: vi.fn(),
  requestTranscript: vi.fn(),
  deleteProviderFile: vi.fn(),
  extractAudio: vi.fn(),
  readAudio: vi.fn(),
  withDraftLock: vi.fn(),
}));

vi.mock('../../src/infrastructure/clients/media-client.js', () => ({ fetchInternalMediaReadiness: mocks.fetchMedia }));
vi.mock('../../src/infrastructure/clients/ai-transcription-client.js', () => ({
  AiTranscriptionClientError: class AiTranscriptionClientError extends Error { code = 'PROVIDER_ERROR'; },
  deleteAiTranscriptionProviderFile: mocks.deleteProviderFile,
  requestAiTranscription: mocks.requestTranscript,
}));
vi.mock('../../src/modules/transcription/transcription-audio.js', () => ({ extractTranscriptionAudio: mocks.extractAudio }));
vi.mock('../../src/modules/curriculum/application/course-authoring-command.js', () => ({ withCourseDraftLock: mocks.withDraftLock }));
vi.mock('node:fs', () => ({ openAsBlob: mocks.readAudio }));
vi.mock('node:fs/promises', () => ({
  mkdtemp: vi.fn().mockResolvedValue('worker-test-dir'),
  open: vi.fn().mockResolvedValue({ writeFile: vi.fn(), close: vi.fn() }),
  rm: vi.fn(),
}));

import { TranscriptionWorker } from '../../src/modules/transcription/transcription.worker.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

function job() {
  return {
    id: 'job-1', actorId: 'creator-1', lessonId: 'lesson-1', mediaAssetId: 'asset-1', provider: 'groq',
    model: 'model-1', language: 'en', videoHash: crypto.createHash('sha256').update('x').digest('hex'),
    leaseToken: 'lease-1',
  };
}

describe('transcription worker stop and drain', () => {
  it.each([['en', 'vi'], ['vi', 'en'], ['en', 'en'], ['vi', 'vi']] as const)
    ('persists %s audio targeting %s with accurate caption provenance', async (sourceLanguage, targetLanguage) => {
      vi.stubEnv('NODE_ENV', 'test'); vi.stubEnv('COURSE_TRANSCRIPTION_ENABLED', 'true'); vi.stubEnv('COURSE_TRANSCRIPTION_MODE', 'gemini');
      const current = { id: 'lesson-1', mediaAssetId: 'asset-1', draftRemovedAt: null,
        chapter: { courseId: 'course-1', draftRemovedAt: null, course: { status: 'PUBLISHED', instructorId: 'creator-1' } } };
      const tx = { $executeRaw: vi.fn(), $queryRaw: vi.fn(),
        transcriptJob: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        transcriptQuotaUsage: { aggregate: vi.fn().mockResolvedValue({ _sum: { seconds: 0 } }), create: vi.fn() },
        lesson: { findUnique: vi.fn().mockResolvedValue(current) }, lessonTranscript: { create: vi.fn() } };
      const prisma = { transcriptJob: tx.transcriptJob, $transaction: vi.fn(async work => work(tx)) };
      const worker = new TranscriptionWorker(prisma as never, {} as never) as any;
      worker.current = vi.fn().mockResolvedValue(current);
      mocks.fetchMedia.mockResolvedValue(new Map([['asset-1', { contentSha256: job().videoHash, uploaderId: 'creator-1',
        courseId: 'course-1', lessonId: 'lesson-1', type: 'VIDEO', status: 'PROCESSED' }]]));
      mocks.withDraftLock.mockResolvedValue({ course: { status: 'PUBLISHED' } });
      mocks.extractAudio.mockResolvedValue(5); mocks.readAudio.mockResolvedValue(new Blob(['audio']));
      const segments = [{ start: 1, end: 2, text: targetLanguage === 'vi' ? 'Xin chào.' : 'Hello.' }];
      mocks.requestTranscript.mockResolvedValue({ model: 'model-1', provider: 'gemini', sourceLanguage,
        fullText: segments[0].text, segments });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x')));
      await worker.process({ ...job(), provider: 'gemini', language: 'auto', targetLanguage });
      expect(mocks.requestTranscript).toHaveBeenCalledWith(expect.objectContaining({ language: 'auto', targetLanguage }));
      expect(tx.lessonTranscript.create).toHaveBeenCalledWith({ data: expect.objectContaining({
        language: targetLanguage, sourceLanguage, segments, reviewStatus: 'PENDING',
        contentKind: sourceLanguage === targetLanguage ? 'VERBATIM_TRANSCRIPT' : 'TRANSLATED_TRANSCRIPT',
      }) });
    });
  it('stops admission immediately and exposes an awaitable drain before resource closure', async () => {
    const worker = new TranscriptionWorker({} as never, {} as never) as any;
    const active = new AbortController(); worker.active = active;
    const claim = vi.spyOn(worker, 'claim');
    worker.stopAcceptingWork();
    expect(active.signal.aborted).toBe(true);
    await worker.tick();
    await worker.drain();
    expect(claim).not.toHaveBeenCalled();
  });
  it('releases a claimed but undispatched job when shutdown starts during claim', async () => {
    const claimGate = deferred();
    const tx = { transcriptJob: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) } };
    const worker = new TranscriptionWorker({ transcriptJob: tx.transcriptJob } as never, {} as never) as any;
    worker.cleanup = vi.fn().mockResolvedValue(undefined);
    worker.claim = vi.fn(async () => { await claimGate.promise; return job(); });
    const process = vi.fn();
    worker.process = process;

    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('COURSE_TRANSCRIPTION_ENABLED', 'true');
    vi.stubEnv('COURSE_TRANSCRIPTION_MODE', 'mock');
    const tick = worker.tick();
    await vi.waitFor(() => expect(worker.claim).toHaveBeenCalledOnce());
    const shutdown = worker.onModuleDestroy();
    claimGate.resolve();
    await Promise.all([tick, shutdown]);

    expect(process).not.toHaveBeenCalled();
    expect(tx.transcriptJob.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'job-1', status: 'PROCESSING', dispatchedAt: null }),
      data: expect.objectContaining({ status: 'QUEUED', leaseToken: null }),
    }));
  });

  it('does not retry retained Gemini provider-file cleanup rows', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const worker = new TranscriptionWorker({ transcriptJob: { findMany } } as never, {} as never) as any;
    await worker.cleanup();

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      provider: 'groq', cleanupFile: { not: null }, status: { notIn: ['PROCESSING', 'QUEUED'] },
    }) }));
    expect(mocks.deleteProviderFile).not.toHaveBeenCalled();
  });

  it('does not dispatch after shutdown aborts a pending dispatch-intent transaction', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('COURSE_TRANSCRIPTION_ENABLED', 'true');
    vi.stubEnv('COURSE_TRANSCRIPTION_MODE', 'openai-compatible');
    const readGate = deferred();
    let readStarted!: () => void;
    const audioReadStarted = new Promise<void>((resolve) => { readStarted = resolve; });
    const tx = {
      $executeRaw: vi.fn(),
      transcriptJob: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      transcriptQuotaUsage: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { seconds: 0 } }),
        create: vi.fn(),
      },
      lesson: { findUnique: vi.fn().mockResolvedValue({ mediaAssetId: 'asset-1', draftRemovedAt: null }) },
    };
    const prisma = {
      transcriptJob: tx.transcriptJob,
      $transaction: vi.fn(async (work: (transaction: typeof tx) => Promise<unknown>) => work(tx)),
    };
    const worker = new TranscriptionWorker(prisma as never, {} as never) as any;
    worker.cleanup = vi.fn().mockResolvedValue(undefined);
    worker.claim = vi.fn().mockResolvedValue(job());
    worker.current = vi.fn().mockResolvedValue({ id: 'lesson-1', mediaAssetId: 'asset-1', chapter: { courseId: 'course-1', course: { status: 'PUBLISHED' } } });
    mocks.fetchMedia.mockResolvedValue(new Map([['asset-1', {
      contentSha256: crypto.createHash('sha256').update('x').digest('hex'), uploaderId: 'creator-1', courseId: 'course-1',
      lessonId: 'lesson-1', type: 'VIDEO', status: 'PROCESSED',
    }]]));
    mocks.withDraftLock.mockResolvedValue({ course: { status: 'PUBLISHED' } });
    mocks.extractAudio.mockResolvedValue(5);
    mocks.readAudio.mockImplementation(async () => {
      readStarted();
      await readGate.promise;
      return new Blob(['audio']);
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x')));

    const tick = worker.tick();
    await audioReadStarted;
    const shutdown = worker.onModuleDestroy();
    readGate.resolve();
    await Promise.all([tick, shutdown]);

    expect(mocks.requestTranscript).not.toHaveBeenCalled();
    expect(tx.transcriptJob.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'job-1', status: 'PROCESSING', leaseToken: 'lease-1' }),
      data: expect.objectContaining({ status: 'FAILED', lastError: 'TRANSCRIPTION_DISABLED' }),
    }));
  });
});
