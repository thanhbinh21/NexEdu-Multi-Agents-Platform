import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PassThrough, Readable } from 'node:stream';
import { MediaController } from '../../src/media/media.controller.js';
import { MediaService } from '../../src/media/media.service.js';
import { PrivateDeliveryService } from '../../src/media/private-delivery.service.js';
import { signLocalDelivery } from '../../src/media/delivery-signature.js';

const { mockFs, mockGetAbsolutePath } = vi.hoisted(() => {
  const fsMethods = {
    access: vi.fn(),
  };
  return {
    mockFs: {
      ...fsMethods,
      default: fsMethods,
    },
    mockGetAbsolutePath: vi.fn().mockReturnValue('/mock/uploads/path/file.mp4'),
  };
});

vi.mock('node:fs/promises', () => mockFs);
vi.mock('../../src/storage/local.storage.js', () => {
  return {
    LocalStorageProvider: class {
      getAbsolutePath = mockGetAbsolutePath;
    },
  };
});

describe('MediaController', () => {
  let mediaController: MediaController;
  let prismaMock: any;
  let storageServiceMock: any;
  let storageProviderMock: any;
  let courseAuthorizationMock: any;
  let muxPlaybackMock: any;

  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock = {
      mediaAsset: {
        findMany: vi.fn(),
        findUnique: vi.fn().mockResolvedValue({ status: 'UPLOADED' }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        delete: vi.fn(),
      },
    };

    storageProviderMock = {
      deleteFile: vi.fn(),
      fileExists: vi.fn().mockResolvedValue(false),
      getFileUrl: vi.fn().mockResolvedValue('https://provider.example/media/file'),
      getPrivateFile: vi.fn().mockResolvedValue({
        statusCode: 200,
        body: Readable.from([Buffer.from('private-media-bytes')]),
        contentLength: 19,
      }),
      ensurePrivateDelivery: vi.fn().mockImplementation(async (storageKey: string) => storageKey),
    };

    storageServiceMock = {
      getProvider: vi.fn().mockReturnValue(storageProviderMock),
      getProviderForStorageKey: vi.fn().mockReturnValue(storageProviderMock),
      getLocalAbsolutePath: mockGetAbsolutePath,
      shouldEnableLocalRoutes: vi.fn().mockReturnValue(false),
    };
    courseAuthorizationMock = {
      authorizeRead: vi.fn().mockResolvedValue({ allowed: true }),
      authorizeActiveAccount: vi.fn().mockResolvedValue({ allowed: true }),
      authorizePrivateCreatorUpload: vi.fn().mockResolvedValue({ allowed: true }),
    };
    muxPlaybackMock = {
      provision: vi.fn().mockResolvedValue({ status: 'PROCESSING', uploadId: 'upload_id_12345678', assetId: 'asset_id_12345678' }),
      resolveReady: vi.fn().mockResolvedValue({ status: 'READY', uploadId: 'upload_id_12345678', assetId: 'asset_id_12345678', playbackId: 'playback_id_12345678', durationSeconds: 300 }),
      issueCredentials: vi.fn().mockReturnValue({
        playbackId: 'playback_id_12345678', playbackToken: 'header.payload.signature',
        thumbnailToken: 'header.payload.signature', storyboardToken: 'header.payload.signature',
        watermarkLabel: 'NX-1234567890ABCDEF', durationSeconds: 300,
      }),
    };

    mediaController = new MediaController(
      storageServiceMock,
      courseAuthorizationMock,
      new MediaService(prismaMock, courseAuthorizationMock, storageServiceMock),
      new PrivateDeliveryService(prismaMock, muxPlaybackMock, storageServiceMock),
    );
  });

  describe('transcription source boundary', () => {
    it('rejects excess delivery requests before metadata and authorization work, then recovers slots', async () => {
      let finish!: (value: null) => void;
      const lookup = new Promise<null>(resolve => { finish = resolve; });
      prismaMock.mediaAsset.findUnique.mockReturnValue(lookup);
      const response = (): any => ({ setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() });
      const request: any = { headers: {}, params: { id: 'media-fixture' } };
      const active = Array.from({ length: 4 }, () => mediaController.getMediaContent(request, response()));
      try {
        await vi.waitFor(() => expect(prismaMock.mediaAsset.findUnique).toHaveBeenCalledTimes(4));
        const busy = response();
        const excess = mediaController.getMediaContent(request, busy);
        await Promise.race([excess, new Promise(resolve => setTimeout(resolve, 50))]);
        expect(busy.status).toHaveBeenCalledWith(503);
        expect(prismaMock.mediaAsset.findUnique).toHaveBeenCalledTimes(4);
        expect(courseAuthorizationMock.authorizeRead).not.toHaveBeenCalled();
      } finally {
        finish(null); await Promise.all(active);
      }
      const recovered = response();
      await mediaController.getMediaContent(request, recovered);
      expect(recovered.status).toHaveBeenCalledWith(404);
    });
    const actorId = '11111111-1111-4111-8111-111111111111', courseId = '22222222-2222-4222-8222-222222222222', lessonId = '33333333-3333-4333-8333-333333333333';
    const binding = { actorId, courseId, lessonId };
    const source = () => ({ id: '44444444-4444-4444-8444-444444444444', uploaderId: actorId, courseId, lessonId,
      storageKey: 'private/local-fixture.mp4', type: 'VIDEO', status: 'UPLOADED', accessClass: 'COURSE_CONTENT', size: 19, mimeType: 'video/mp4',
      privateDeliveryProvenance: { sourceStorageKey: 'private/local-fixture.mp4', urls: [], contentSha256: 'a'.repeat(64) } });
    it.each(['uploaderId', 'courseId', 'lessonId'])('rejects a foreign %s before reading storage', async field => {
      prismaMock.mediaAsset.findUnique.mockResolvedValue({ ...source(), [field]: 'other' });
      const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
      await mediaController.transcriptionSource({ params: { id: source().id }, body: binding, headers: {} } as any, res);
      expect(res.status).toHaveBeenCalledWith(404); expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
    });
    it('rechecks active Creator access before streaming private source bytes', async () => {
      prismaMock.mediaAsset.findUnique.mockResolvedValue(source());
      courseAuthorizationMock.authorizeRead.mockResolvedValue({ allowed: false, status: 403 });
      const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
      await mediaController.transcriptionSource({ params: { id: source().id }, body: binding, headers: {} } as any, res);
      expect(res.status).toHaveBeenCalledWith(403); expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
    });
    it('accepts stable Creator identity strings that are not UUIDs', async () => {
      const stableActorId = 'creator-account-legacy-01';
      const stableBinding = { ...binding, actorId: stableActorId };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({ ...source(), uploaderId: stableActorId });
      const response: any = new PassThrough(); const bytes: Buffer[] = [];
      response.status = vi.fn((code: number) => { response.statusCode = code; return response; });
      response.setHeader = vi.fn(); response.on('data', (chunk: Buffer) => bytes.push(chunk));

      await mediaController.transcriptionSource({ params: { id: source().id }, body: stableBinding, headers: {}, get: () => undefined } as any, response);

      expect(Buffer.concat(bytes).toString()).toBe('private-media-bytes');
      expect(courseAuthorizationMock.authorizeRead).toHaveBeenCalledWith(expect.objectContaining({ actorId: stableActorId, actorRole: 'CREATOR' }));
    });
    it('streams authorized bytes with no cache and returns no provider capability', async () => {
      prismaMock.mediaAsset.findUnique.mockResolvedValue(source());
      const response: any = new PassThrough(); const bytes: Buffer[] = [];
      response.status = vi.fn((code: number) => { response.statusCode = code; return response; });
      response.setHeader = vi.fn(); response.on('data', (chunk: Buffer) => bytes.push(chunk));
      await mediaController.transcriptionSource({ params: { id: source().id }, body: binding, headers: {}, get: () => undefined } as any, response);
      expect(Buffer.concat(bytes).toString()).toBe('private-media-bytes');
      expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store, max-age=0');
      expect(courseAuthorizationMock.authorizeRead).toHaveBeenCalledWith(expect.objectContaining({ actorId, actorRole: 'CREATOR' }));
    });
    it('caps concurrent private reads and releases a slot when the response closes', async () => {
      const bodies: PassThrough[] = [];
      storageProviderMock.getPrivateFile.mockImplementation(async () => {
        const body = new PassThrough();
        bodies.push(body);
        return { statusCode: 200, body, contentLength: 19 };
      });
      const response = (): any => {
        const res: any = new PassThrough();
        res.status = vi.fn((code: number) => { res.statusCode = code; return res; });
        res.setHeader = vi.fn();
        res.json = vi.fn();
        return res;
      };
      const request: any = { method: 'GET', get: () => undefined };
      const input = (res: any) => ({
        storageKey: 'private/local-fixture.mp4', size: 19, mimeType: 'video/mp4', request, response: res, traceId: 'media-read-cap',
      });
      const activeResponses = Array.from({ length: 4 }, response);
      const activeReads = activeResponses.map((res) => (mediaController as any).streamPrivateObject(input(res)) as Promise<void>);
      await vi.waitFor(() => expect(storageProviderMock.getPrivateFile).toHaveBeenCalledTimes(4));

      const busyResponse = response();
      await (mediaController as any).streamPrivateObject(input(busyResponse));
      expect(busyResponse.status).toHaveBeenCalledWith(503);
      expect(busyResponse.setHeader).toHaveBeenCalledWith('Retry-After', '1');
      expect(storageProviderMock.getPrivateFile).toHaveBeenCalledTimes(4);

      activeResponses.forEach((res) => res.destroy());
      await Promise.allSettled(activeReads);
      const recoveredResponse = response();
      const recoveredRead = (mediaController as any).streamPrivateObject(input(recoveredResponse)) as Promise<void>;
      await vi.waitFor(() => expect(storageProviderMock.getPrivateFile).toHaveBeenCalledTimes(5));
      bodies[4]!.end(Buffer.from('private-media-bytes'));
      await recoveredRead;
      expect(recoveredResponse.status).toHaveBeenCalledWith(200);
    });
  });

  describe('health', () => {
    it('should return 200 with service info', () => {
      const req: any = { headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      mediaController.health(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: {
            service: 'media-service',
            status: 'ok',
          },
        }),
      );
    });
  });

  describe('getMediaReadiness', () => {
    it('returns attachment type and transcription digest while excluding Companion private assets', async () => {
      const req: any = { headers: { 'x-trace-id': 'trace-media-readiness' } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };
      prismaMock.mediaAsset.findMany.mockResolvedValue([
        {
          id: 'image-id', type: 'IMAGE', status: 'UPLOADED', courseId: 'course-1', lessonId: null, uploaderId: 'creator-1',
          privateDeliveryProvenance: { sourceStorageKey: 'private/image.png', urls: [], contentSha256: 'a'.repeat(64) },
        },
      ]);

      await mediaController.getMediaReadiness(req, res, { mediaAssetIds: ['12345678-1234-1234-1234-123456789012'] });

      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: { in: ['12345678-1234-1234-1234-123456789012'] }, accessClass: { not: 'COMPANION_PRIVATE' }, revokedAt: null, purgedAt: null },
        select: expect.objectContaining({ type: true, privateDeliveryProvenance: true }),
      }));
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: [expect.objectContaining({ id: 'image-id', type: 'IMAGE', contentSha256: 'a'.repeat(64) })],
      }));
      expect(jsonMock.mock.calls[0][0].data[0]).not.toHaveProperty('privateDeliveryProvenance');
    });
  });

  describe('getLocalFile', () => {
    it('should send an authorized non-video file if it exists', async () => {
      const req: any = { params: { storageKey: 'test/file.mp4' }, headers: {} };
      const sendFileMock = vi.fn();
      const res: any = {
        sendFile: sendFileMock,
        status: vi.fn().mockReturnValue({ json: vi.fn() }),
        setHeader: vi.fn(),
        once: vi.fn(),
        removeListener: vi.fn(),
      };

      mockFs.access.mockResolvedValue(undefined); // File exists
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'image-id', type: 'IMAGE', status: 'UPLOADED', uploaderId: 'creator-1', courseId: null, accessClass: 'PRIVATE_DRAFT',
      });

      await mediaController.getLocalFile(req, res);
      expect(prismaMock.mediaAsset.findUnique).toHaveBeenCalledWith({
        where: { storageKey: 'test/file.mp4' },
        select: { id: true, type: true, status: true, uploaderId: true, courseId: true, accessClass: true, revokedAt: true, purgedAt: true },
      });
      expect(mockGetAbsolutePath).toHaveBeenCalledWith('test/file.mp4');
      expect(sendFileMock).toHaveBeenCalledWith('/mock/uploads/path/file.mp4');
    });

    it('does not expose raw local bytes for an authorized private video outside signed playback', async () => {
      const req: any = { params: { storageKey: 'private/lesson.mp4' }, headers: { 'x-trace-id': 'trace-private-video' } };
      const jsonMock = vi.fn();
      const sendFileMock = vi.fn();
      const res: any = {
        sendFile: sendFileMock,
        locals: { userId: 'learner-1', userRole: 'LEARNER' },
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'video-id', type: 'VIDEO', status: 'UPLOADED', uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
      });

      await mediaController.getLocalFile(req, res);

      expect(sendFileMock).not.toHaveBeenCalled();
      expect(mockGetAbsolutePath).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(409);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 409, trace_id: 'trace-private-video' }));
    });

    it('does not expose raw local bytes for a legacy public-catalog upload video', async () => {
      const req: any = { params: { storageKey: 'public/legacy-video.mp4' }, headers: { 'x-trace-id': 'trace-public-video' } };
      const jsonMock = vi.fn();
      const sendFileMock = vi.fn();
      const res: any = {
        sendFile: sendFileMock, locals: { userId: 'learner-1', userRole: 'LEARNER' },
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'video-id', type: 'VIDEO', status: 'UPLOADED', uploaderId: 'creator-1', courseId: null, accessClass: 'PUBLIC_CATALOG',
      });

      await mediaController.getLocalFile(req, res);

      expect(sendFileMock).not.toHaveBeenCalled();
      expect(mockGetAbsolutePath).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(409);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 409, trace_id: 'trace-public-video' }));
    });

    it('should not serve a storage key without an uploaded media asset', async () => {
      const req: any = { params: { storageKey: '../private.txt' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue(null);

      await mediaController.getLocalFile(req, res);

      expect(mockGetAbsolutePath).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(404);
    });

    it('should return 404 if file does not exist', async () => {
      const req: any = { params: { storageKey: 'test/file.mp4' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
      };

      mockFs.access.mockRejectedValue(new Error('ENOENT')); // File missing

      await mediaController.getLocalFile(req, res);
      expect(res.status).toHaveBeenCalledWith(404);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 404,
          message: 'File not found',
        }),
      );
    });
  });

  describe('getMediaByLesson', () => {
    it('omits a legacy public-catalog upload video URL from lesson metadata', async () => {
      const req: any = { params: { lessonId: 'lesson-123' }, headers: { 'x-trace-id': 'trace-public-video-metadata' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'learner-1', userRole: 'LEARNER' },
      };
      prismaMock.mediaAsset.findMany.mockResolvedValue([{
        id: 'legacy-video', filename: 'lesson.mp4', type: 'VIDEO', status: 'UPLOADED',
        storageKey: 'local/public/legacy.mp4', url: 'https://provider.example/public/legacy.mp4',
        uploaderId: 'creator-1', courseId: null, accessClass: 'PUBLIC_CATALOG', createdAt: new Date(),
      }]);

      await mediaController.getMediaByLesson(req, res);

      expect(jsonMock.mock.calls[0][0].data[0].url).toBeNull();
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('https://provider.example/public/legacy.mp4');
    });

    it('exposes an allowlisted YouTube reference only after course authorization and identifies it as public-source media', async () => {
      const req: any = { params: { lessonId: 'lesson-123' }, headers: { 'x-trace-id': 'trace-youtube-reference' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'enrolled-learner', userRole: 'STUDENT' },
      };
      prismaMock.mediaAsset.findMany.mockResolvedValue([{
        id: 'youtube-asset', storageKey: 'external/creator-1/youtube-1', filename: 'Lesson video',
        mimeType: 'text/uri-list', size: 0, type: 'VIDEO', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        courseId: 'course-123', uploaderId: 'creator-1', accessClass: 'COURSE_CONTENT', createdAt: new Date(),
      }]);

      await mediaController.getMediaByLesson(req, res);

      expect(courseAuthorizationMock.authorizeRead).toHaveBeenCalledWith(expect.objectContaining({
        actorId: 'enrolled-learner', mediaAssetId: 'youtube-asset', accessClass: 'COURSE_CONTENT',
      }));
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: [expect.objectContaining({
          id: 'youtube-asset',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          sourceType: 'YOUTUBE',
          deliveryPolicy: 'PUBLIC_EXTERNAL_REFERENCE',
        })],
      }));
      const response = jsonMock.mock.calls[0][0];
      expect(response.data[0]).not.toHaveProperty('storageKey');
    });

    it('does not disclose paid-course metadata to a user without enrollment', async () => {
      const req: any = { params: { lessonId: 'lesson-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'paid-but-unenrolled', userRole: 'STUDENT' },
      };
      prismaMock.mediaAsset.findMany.mockResolvedValue([
        { id: 'private-asset', filename: 'lesson.mp4', url: 'https://provider/private', uploaderId: 'owner', courseId: 'course-123', accessClass: 'COURSE_CONTENT' },
      ]);
      courseAuthorizationMock.authorizeRead.mockResolvedValue({
        allowed: false, status: 403, message: 'Forbidden - enrollment is required',
      });

      await mediaController.getMediaByLesson(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: null }));
    });

    it('should return empty list when no assets found', async () => {
      const req: any = { params: { lessonId: 'lesson-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      prismaMock.mediaAsset.findMany.mockResolvedValue([]);

      await mediaController.getMediaByLesson(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: [],
        }),
      );
    });

    it('should return list of media assets with inferred source types', async () => {
      const req: any = { params: { lessonId: 'lesson-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      const mockAssets = [
        { id: '1', filename: 'video.mp4', url: 'http://localhost/video.mp4' },
        { id: '2', filename: 'youtube.mp4', url: 'https://youtube.com/watch?v=dQw4w9WgXcQ' },
        { id: '3', filename: 'no-url.mp4', url: null },
      ];
      prismaMock.mediaAsset.findMany.mockResolvedValue(mockAssets);

      await mediaController.getMediaByLesson(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: [
            expect.objectContaining({ id: '1', sourceType: 'UPLOAD' }),
            expect.objectContaining({ id: '2', sourceType: 'YOUTUBE' }),
            expect.objectContaining({ id: '3', sourceType: 'UPLOAD' }),
          ],
        }),
      );
    });
  });

  describe('getMediaByCourse', () => {
    it('omits a legacy public-catalog upload video URL from course media metadata', async () => {
      const req: any = { params: { courseId: 'course-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'creator-1', userRole: 'CREATOR' },
      };
      prismaMock.mediaAsset.findMany.mockResolvedValue([{
        id: 'legacy-video', filename: 'lesson.mp4', type: 'VIDEO', status: 'UPLOADED',
        storageKey: 'local/public/legacy.mp4', url: 'https://provider.example/public/legacy.mp4',
        uploaderId: 'creator-1', lessonId: 'lesson-1', accessClass: 'PUBLIC_CATALOG', createdAt: new Date(),
      }]);

      await mediaController.getMediaByCourse(req, res);

      expect(jsonMock.mock.calls[0][0].data[0].url).toBeNull();
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('https://provider.example/public/legacy.mp4');
    });

    it('denies a suspended uploader before returning media management URLs', async () => {
      const req: any = { params: { courseId: 'course-123' }, headers: { 'x-trace-id': 'trace-suspended-media' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'suspended-1' },
      };
      courseAuthorizationMock.authorizeActiveAccount.mockResolvedValue({
        allowed: false, status: 403, message: 'Account restricted; private media access is restricted',
      });

      await mediaController.getMediaByCourse(req, res);

      expect(prismaMock.mediaAsset.findMany).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: null, trace_id: 'trace-suspended-media' }));
    });

    it('should return assets filtered by course and user ID', async () => {
      const req: any = { params: { courseId: 'course-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-456' },
      };

      const mockAssets = [
        { id: '1', filename: 'lesson1.mp4', url: 'http://localhost/lesson1.mp4', uploaderId: 'user-456' },
      ];
      prismaMock.mediaAsset.findMany.mockResolvedValue(mockAssets);

      await mediaController.getMediaByCourse(req, res);
      expect(prismaMock.mediaAsset.findMany).toHaveBeenCalledWith({
        where: {
          courseId: 'course-123',
          uploaderId: 'user-456',
          revokedAt: null,
          purgedAt: null,
        },
        select: expect.any(Object),
        orderBy: { createdAt: 'desc' },
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: [
            expect.objectContaining({ id: '1', sourceType: 'UPLOAD' }),
          ],
        }),
      );
    });
  });

  describe('getMediaAsset', () => {
    it('omits a legacy public-catalog upload video URL from asset metadata', async () => {
      const req: any = { params: { id: 'legacy-video' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'learner-1', userRole: 'LEARNER' } };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'legacy-video', filename: 'lesson.mp4', type: 'VIDEO', status: 'UPLOADED',
        storageKey: 'local/public/legacy.mp4', url: 'https://provider.example/public/legacy.mp4',
        uploaderId: 'creator-1', courseId: null, lessonId: null, accessClass: 'PUBLIC_CATALOG', createdAt: new Date(),
      });

      await mediaController.getMediaAsset(req, res);

      expect(jsonMock.mock.calls[0][0].data.url).toBeNull();
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('https://provider.example/public/legacy.mp4');
    });

    it('does not return a protected provider URL to an un-enrolled user', async () => {
      const req: any = { params: { id: 'media-private' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'paid-but-unenrolled', userRole: 'STUDENT' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-private', filename: 'lesson.mp4', url: 'https://provider/private',
        uploaderId: 'owner', courseId: 'course-123', accessClass: 'COURSE_CONTENT',
      });
      courseAuthorizationMock.authorizeRead.mockResolvedValue({
        allowed: false, status: 403, message: 'Forbidden - enrollment is required',
      });

      await mediaController.getMediaAsset(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: null }));
    });

    it('should return 404 if asset not found', async () => {
      const req: any = { params: { id: 'media-999' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      prismaMock.mediaAsset.findUnique.mockResolvedValue(null);

      await mediaController.getMediaAsset(req, res);
      expect(res.status).toHaveBeenCalledWith(404);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 404,
          message: 'Media asset not found',
        }),
      );
    });

    it('should return 200 with media asset detail', async () => {
      const req: any = { params: { id: 'media-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      const mockAsset = { id: 'media-123', filename: 'test.png', url: '/uploads/test.png' };
      prismaMock.mediaAsset.findUnique.mockResolvedValue(mockAsset);

      await mediaController.getMediaAsset(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: expect.objectContaining({ id: 'media-123', sourceType: 'UPLOAD' }),
        }),
      );
    });
  });

  describe('getMediaDelivery', () => {
    it('maps authorization diagnostics to a safe Vietnamese response', async () => {
      const req: any = { params: { id: 'media-123' }, headers: { 'x-trace-id': 'trace-safe-delivery-error' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
        locals: { userId: 'learner-1', userRole: 'STUDENT' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-123', type: 'VIDEO', status: 'UPLOADED', storageKey: 'local/private/course/lesson.mp4',
        uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
      });
      courseAuthorizationMock.authorizeRead.mockResolvedValue({
        allowed: false, status: 503, message: 'Provider failed at https://storage.example/private?signature=secret',
      });

      await mediaController.getMediaDelivery(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: false, code: 503, message: 'Không thể tải nội dung lúc này. Vui lòng thử lại sau.',
        data: null, trace_id: 'trace-safe-delivery-error',
      }));
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('storage.example');
      expect(muxPlaybackMock.issueCredentials).not.toHaveBeenCalled();
    });

    it('returns signed playback credentials and a pseudonymous watermark after current access is authorized', async () => {
      const req: any = { params: { id: 'media-123' }, headers: { 'x-trace-id': 'trace-provider-delivery' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: { userId: 'learner-1', userRole: 'STUDENT' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-123', type: 'VIDEO', status: 'UPLOADED', storageKey: 'local/private/course/lesson.mp4',
        uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
        privateDeliveryProvenance: { sourceStorageKey: 'local/private/course/lesson.mp4', urls: [], muxPlayback: { status: 'READY', uploadId: 'upload_id_12345678', assetId: 'asset_id_12345678', playbackId: 'playback_id_12345678', durationSeconds: 300 } },
      });

      await mediaController.getMediaDelivery(req, res);

      expect(storageProviderMock.getFileUrl).not.toHaveBeenCalled();
      expect(muxPlaybackMock.resolveReady).toHaveBeenCalledWith(expect.objectContaining({ mediaId: 'media-123' }));
      expect(muxPlaybackMock.issueCredentials).toHaveBeenCalledWith(expect.objectContaining({ playbackId: 'playback_id_12345678', viewerId: 'learner-1' }));
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          deliveryPolicy: 'MUX_SIGNED_PLAYBACK',
          playbackId: 'playback_id_12345678',
          playbackToken: 'header.payload.signature',
          watermarkLabel: 'NX-1234567890ABCDEF',
          expiresAt: null,
        }),
        trace_id: 'trace-provider-delivery',
      }));
    });

    it('does not fall back to the raw content endpoint when a private video has no signed playback asset', async () => {
      const req: any = { params: { id: 'legacy-video' }, headers: { 'x-trace-id': 'trace-no-signed-playback' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
        locals: { userId: 'learner-1', userRole: 'STUDENT' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'legacy-video', type: 'VIDEO', status: 'UPLOADED', storageKey: 'local/private/course/legacy.mp4',
        uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
      });

      await mediaController.getMediaDelivery(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, data: null }));
    });

    it('does not expose a private non-course video through the authenticated raw delivery fallback', async () => {
      const req: any = { params: { id: 'evidence-video' }, headers: { 'x-trace-id': 'trace-evidence-video' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
        locals: { userId: 'creator-1', userRole: 'CREATOR' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'evidence-video', type: 'VIDEO', status: 'UPLOADED', storageKey: 'local/private/evidence.mp4',
        uploaderId: 'creator-1', courseId: null, accessClass: 'CREATOR_APPLICATION_EVIDENCE',
      });

      await mediaController.getMediaDelivery(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, data: null }));
    });

    it('returns an allowlisted YouTube URL as a public external reference after current authorization', async () => {
      const req: any = { params: { id: 'youtube-asset' }, headers: { 'x-trace-id': 'trace-youtube-delivery' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: { userId: 'learner-1', userRole: 'STUDENT' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'youtube-asset', type: 'VIDEO', status: 'UPLOADED', storageKey: 'external/creator-1/youtube-1',
        mimeType: 'text/uri-list', url: 'https://youtu.be/dQw4w9WgXcQ',
        uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
      });

      await mediaController.getMediaDelivery(req, res);

      expect(courseAuthorizationMock.authorizeRead).toHaveBeenCalled();
      expect(storageServiceMock.getProviderForStorageKey).not.toHaveBeenCalled();
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: {
          mediaId: 'youtube-asset',
          deliveryUrl: 'https://youtu.be/dQw4w9WgXcQ',
          expiresAt: null,
          deliveryPolicy: 'PUBLIC_EXTERNAL_REFERENCE',
        },
      }));
    });

    it('uses provider-managed stable delivery for PUBLIC_CATALOG image media', async () => {
      const req: any = { params: { id: 'public-image' }, headers: { 'x-trace-id': 'trace-public-delivery' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: { userId: 'learner-1', userRole: 'STUDENT' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'public-image', type: 'IMAGE', status: 'UPLOADED', storageKey: 'cloudinary/image/upload/avatars/public.png',
        mimeType: 'image/png', url: null, uploaderId: 'user-1', courseId: null, accessClass: 'PUBLIC_CATALOG',
      });

      await mediaController.getMediaDelivery(req, res);

      expect(storageServiceMock.getProviderForStorageKey).toHaveBeenCalledWith('cloudinary/image/upload/avatars/public.png');
      expect(storageProviderMock.getFileUrl).toHaveBeenCalledWith('cloudinary/image/upload/avatars/public.png');
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          deliveryUrl: 'https://provider.example/media/file',
          deliveryPolicy: 'PROVIDER_MANAGED',
        }),
      }));
    });

    it('does not return a provider URL for a legacy public-catalog upload video', async () => {
      const req: any = { params: { id: 'legacy-public-video' }, headers: { 'x-trace-id': 'trace-legacy-public-video' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
        locals: { userId: 'learner-1', userRole: 'LEARNER' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'legacy-public-video', type: 'VIDEO', status: 'UPLOADED', storageKey: 'local/public/legacy.mp4',
        mimeType: 'video/mp4', url: 'https://provider.example/public/legacy.mp4', uploaderId: 'creator-1',
        courseId: null, accessClass: 'PUBLIC_CATALOG',
      });

      await mediaController.getMediaDelivery(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(storageProviderMock.getFileUrl).not.toHaveBeenCalled();
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, data: null }));
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('https://provider.example/public/legacy.mp4');
    });

    it('rejects an external key with a non-allowlisted URL instead of treating it as stored media', async () => {
      const req: any = { params: { id: 'bad-external' }, headers: { 'x-trace-id': 'trace-bad-external' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: { userId: 'learner-1', userRole: 'STUDENT' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'bad-external', type: 'VIDEO', status: 'UPLOADED', storageKey: 'external/creator-1/youtube-2',
        mimeType: 'text/uri-list', url: 'https://youtube.com.attacker.example/watch?v=dQw4w9WgXcQ',
        uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
      });

      await mediaController.getMediaDelivery(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, data: null }));
      expect(storageServiceMock.getProviderForStorageKey).not.toHaveBeenCalled();
    });
  });

  describe('getMediaContent', () => {
    it('refuses to stream raw bytes for an authorized private course video', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const storageKey = `cloudinary/video/authenticated/nexedu-private/${mediaId}`;
      const req: any = {
        params: { id: mediaId }, headers: { range: 'bytes=2-5', 'x-trace-id': 'trace-content' },
        get: (name: string) => name.toLowerCase() === 'range' ? 'bytes=2-5' : undefined,
      };
      const jsonMock = vi.fn();
      const headers: Record<string, string> = {};
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn((name: string, value: string | number) => { headers[name] = String(value); }), locals: {} };
      res.locals = { userId: 'learner-1', userRole: 'LEARNER' };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, type: 'VIDEO', status: 'UPLOADED', storageKey,
        size: 10, mimeType: 'video/mp4', uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
        privateDeliveryProvenance: {
          sourceStorageKey: storageKey, urls: [], contentSha256: 'a'.repeat(64), contentSize: 10, contentMimeType: 'video/mp4',
          deliveryVerifiedAt: new Date().toISOString(),
        },
      });
      await mediaController.getMediaContent(req, res);

      expect(courseAuthorizationMock.authorizeRead).toHaveBeenCalledWith(expect.objectContaining({ actorId: 'learner-1', mediaAssetId: mediaId }));
      expect(res.status).toHaveBeenCalledWith(409);
      expect(headers['Cache-Control']).toBe('private, no-store, max-age=0');
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, data: null }));
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
    });

    it('refuses to stream raw bytes for other private video categories too', async () => {
      const req: any = { params: { id: 'evidence-video' }, headers: { 'x-trace-id': 'trace-private-evidence-video' }, get: () => undefined };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
        locals: { userId: 'creator-1', userRole: 'CREATOR' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'evidence-video', type: 'VIDEO', status: 'UPLOADED', storageKey: 'local/private/evidence.mp4',
        size: 10, mimeType: 'video/mp4', uploaderId: 'creator-1', courseId: null, accessClass: 'CREATOR_APPLICATION_EVIDENCE',
      });

      await mediaController.getMediaContent(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, data: null }));
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
    });

    it('does not fetch provider bytes for a wrong-owner denial', async () => {
      const req: any = {
        params: { id: 'media-private' }, headers: { 'x-trace-id': 'trace-denied-content' }, get: () => undefined,
      };
      const jsonMock = vi.fn();
      const headers: Record<string, string> = {};
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn((name: string, value: string) => { headers[name] = value; }),
        locals: { userId: 'wrong-owner', userRole: 'LEARNER' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-private', type: 'DOCUMENT', status: 'UPLOADED', storageKey: 'cloudinary/raw/authenticated/courses/c1/a1.pdf',
        size: 20, mimeType: 'application/pdf', uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
      });
      courseAuthorizationMock.authorizeRead.mockResolvedValue({
        allowed: false, status: 403,
        message: 'Enrollment authorization unavailable at https://storage.example/private/video.mp4?signature=secret',
      });

      await mediaController.getMediaContent(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        message: 'Bạn chưa có quyền xem nội dung này.',
        data: null,
      }));
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('https://storage.example/private/video.mp4');
      expect(headers['Cache-Control']).toContain('no-store');
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
    });

    it('fails closed for a canonical Cloudinary upload marker until delivery verification is persisted', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const req: any = { params: { id: mediaId }, headers: { 'x-trace-id': 'trace-unproven-cloudinary' }, get: () => undefined };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
        locals: { userId: 'learner-1', userRole: 'LEARNER' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, type: 'VIDEO', status: 'UPLOADED',
        storageKey: `cloudinary/video/authenticated/nexedu-private/${mediaId}`,
        size: 10, mimeType: 'video/mp4', uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
        privateDeliveryProvenance: {
          sourceStorageKey: `cloudinary/video/authenticated/nexedu-private/${mediaId}`, urls: [],
          contentSha256: 'a'.repeat(64), contentSize: 10, contentMimeType: 'video/mp4',
        },
      });

      await mediaController.getMediaContent(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: null }));
    });

    it('does not route a YouTube reference to the private byte provider', async () => {
      const req: any = {
        params: { id: 'youtube-asset' }, headers: { 'x-trace-id': 'trace-external-content' }, get: () => undefined,
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: { userId: 'learner-1', userRole: 'LEARNER' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'youtube-asset', type: 'VIDEO', status: 'UPLOADED', storageKey: 'external/creator-1/youtube-1',
        size: 0, mimeType: 'text/uri-list', url: 'https://youtu.be/dQw4w9WgXcQ',
        uploaderId: 'creator-1', courseId: 'course-1', accessClass: 'COURSE_CONTENT',
      });

      await mediaController.getMediaContent(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, data: null }));
      expect(storageServiceMock.getProviderForStorageKey).not.toHaveBeenCalled();
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
    });
  });

  describe('legacy signed local delivery', () => {
    it('does not serve local bytes for a legacy public-catalog upload video', async () => {
      const storageKey = 'local/public/legacy-video.mp4';
      const req: any = { params: { storageKey }, query: {}, headers: { 'x-trace-id': 'trace-public-signed-video' } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(), locals: {} };
      storageServiceMock.shouldEnableLocalRoutes.mockReturnValue(true);
      prismaMock.mediaAsset.findUnique.mockResolvedValue({ status: 'UPLOADED', accessClass: 'PUBLIC_CATALOG', type: 'VIDEO' });

      await mediaController.getSignedLocalFile(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(mockGetAbsolutePath).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 409, trace_id: 'trace-public-signed-video' }));
    });

    it('denies a copied signed URL once its asset is private', async () => {
      const storageKey = 'local/courses/course-1/private.pdf';
      const expires = Math.floor(Date.now() / 1000) + 300;
      const previousSecret = process.env.MEDIA_DELIVERY_SECRET;
      const secret = previousSecret || process.env.INTERNAL_SERVICE_SECRET || 'test-media-secret';
      process.env.MEDIA_DELIVERY_SECRET = secret;
      const req: any = {
        params: { storageKey },
        query: { expires: String(expires), signature: signLocalDelivery(storageKey, expires, secret) },
        headers: { 'x-trace-id': 'trace-legacy-private' },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: {},
      };
      storageServiceMock.shouldEnableLocalRoutes.mockReturnValue(true);
      prismaMock.mediaAsset.findUnique.mockResolvedValue({ status: 'UPLOADED', accessClass: 'COURSE_CONTENT' });

      await mediaController.getSignedLocalFile(req, res);

      if (previousSecret === undefined) delete process.env.MEDIA_DELIVERY_SECRET;
      else process.env.MEDIA_DELIVERY_SECRET = previousSecret;

      expect(res.status).toHaveBeenCalledWith(403);
      expect(mockGetAbsolutePath).not.toHaveBeenCalled();
    });
  });

  describe('remediatePrivateDelivery', () => {
    it('persists exact typed legacy proof and verification timestamp only after provider denial verification succeeds', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const sourceStorageKey = 'cloudinary/raw/upload/courses/22345678-1234-1234-1234-123456789012/lessons/32345678-1234-1234-1234-123456789012/12345678-1234-1234-1234-123456789012.pdf';
      const legacyUrl = 'https://res.cloudinary.com/test-cloud/raw/upload/s--retained--/v42/courses/22345678-1234-1234-1234-123456789012/lessons/32345678-1234-1234-1234-123456789012/12345678-1234-1234-1234-123456789012.pdf';
      const signatureExpiredAt = new Date(Date.now() - 60_000).toISOString();
      const req: any = {
        params: { id: mediaId }, headers: { 'x-trace-id': 'trace-remediate' },
        body: { legacyProvenance: { sourceStorageKey, sourceVersion: 42, urls: [legacyUrl], signatureExpiredAt } },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: { userId: 'admin-1', userRole: 'ADMIN' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, storageKey: sourceStorageKey, url: legacyUrl,
        status: 'UPLOADED', type: 'DOCUMENT', accessClass: 'COURSE_CONTENT', size: 20, mimeType: 'application/pdf',
        uploaderId: 'creator-1', courseId: '22345678-1234-1234-1234-123456789012',
        lessonId: '32345678-1234-1234-1234-123456789012',
        presignedExp: new Date(signatureExpiredAt), createdAt: new Date(Date.now() - 3_600_000), privateDeliveryProvenance: null,
      });
      storageProviderMock.ensurePrivateDelivery.mockImplementation(async (_source: string, _id: string, provenance: any, checkpoint: any) => {
        await checkpoint({ ...provenance, targetStorageKey: `cloudinary/raw/authenticated/nexedu-private/${mediaId}.pdf`, sourceVersion: 42 });
        return `cloudinary/raw/authenticated/nexedu-private/${mediaId}.pdf`;
      });

      await mediaController.remediatePrivateDelivery(req, res);

      expect(storageProviderMock.ensurePrivateDelivery).toHaveBeenCalledWith(
        sourceStorageKey, mediaId,
        expect.objectContaining({
          sourceStorageKey,
          sourceVersion: 42,
          uploadSignatureExpiresAt: signatureExpiredAt,
          uploadSignatureExpiryBasis: 'PRESIGNED_EXP',
          urls: [legacyUrl],
        }),
        expect.any(Function),
      );
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: mediaId, storageKey: sourceStorageKey }),
        data: {
          storageKey: `cloudinary/raw/authenticated/nexedu-private/${mediaId}.pdf`, url: null,
          privateDeliveryProvenance: expect.objectContaining({
            sourceStorageKey, sourceVersion: 42,
            uploadSignatureExpiryBasis: 'PRESIGNED_EXP', deliveryVerifiedAt: expect.any(String),
          }),
        },
      }));
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: true, data: { mediaId, privateDeliveryVerified: true },
      }));
    });

    it('uses the supported legacy layout plus createdAt fallback when signature expiry was not retained', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const sourceStorageKey = `cloudinary/video/authenticated/uploads/creator-1/${mediaId}.mp4`;
      const createdAt = new Date(Date.now() - 2 * 60 * 60 * 1000);
      const legacyUrl = `https://res.cloudinary.com/test-cloud/video/authenticated/v7/uploads/creator-1/${mediaId}.mp4`;
      const req: any = {
        params: { id: mediaId }, headers: {},
        body: { legacyProvenance: { sourceStorageKey, sourceVersion: 7, urls: [legacyUrl] } },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
        locals: { userId: 'admin-1', userRole: 'ADMIN' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, storageKey: sourceStorageKey, url: null, status: 'UPLOADED', type: 'VIDEO', accessClass: 'COURSE_CONTENT',
        uploaderId: 'creator-1', courseId: null, lessonId: null,
        size: 19, mimeType: 'video/mp4', presignedExp: null, createdAt, privateDeliveryProvenance: null,
      });
      storageProviderMock.ensurePrivateDelivery.mockImplementation(async (_source: string, _id: string, provenance: any, checkpoint: any) => {
        await checkpoint({ ...provenance, targetStorageKey: `cloudinary/video/authenticated/nexedu-private/${mediaId}`, sourceVersion: 7 });
        return `cloudinary/video/authenticated/nexedu-private/${mediaId}`;
      });
      muxPlaybackMock.provision.mockImplementationOnce(async (input: any) => {
        const state = { status: 'PROCESSING', uploadId: 'upload_id_12345678', assetId: 'asset_id_12345678' };
        await input.checkpoint(state);
        return state;
      });

      await mediaController.remediatePrivateDelivery(req, res);

      expect(storageProviderMock.ensurePrivateDelivery).toHaveBeenCalledWith(sourceStorageKey, mediaId, expect.objectContaining({
        uploadSignatureExpiresAt: new Date(createdAt.getTime() + 3_720_000).toISOString(),
        uploadSignatureExpiryBasis: 'MEDIA_CREATED_AT_PLUS_ONE_HOUR',
      }), expect.any(Function));
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          privateDeliveryProvenance: expect.objectContaining({
            uploadSignatureExpiryBasis: 'MEDIA_CREATED_AT_PLUS_ONE_HOUR', deliveryVerifiedAt: expect.any(String),
          }),
        }),
      }));
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('requires typed URL and version proof for a new legacy remediation', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const sourceStorageKey = `cloudinary/video/authenticated/uploads/creator-1/${mediaId}.mp4`;
      const req: any = { params: { id: mediaId }, headers: {}, body: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
        locals: { userId: 'admin-1', userRole: 'ADMIN' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, storageKey: sourceStorageKey, url: null, status: 'UPLOADED', accessClass: 'COURSE_CONTENT',
        uploaderId: 'creator-1', courseId: null, lessonId: null,
        size: 20, mimeType: 'video/mp4', presignedExp: null,
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000), privateDeliveryProvenance: null,
      });

      await mediaController.remediatePrivateDelivery(req, res);

      expect(storageProviderMock.ensurePrivateDelivery).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.updateMany).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(409);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, data: null }));
    });

    it('rejects mismatched source binding and active stored upload signatures before provider work', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const sourceStorageKey = `cloudinary/video/upload/courses/22345678-1234-1234-1234-123456789012/${mediaId}.mp4`;
      const req: any = {
        params: { id: mediaId }, headers: {},
        body: { legacyProvenance: {
          sourceStorageKey: `cloudinary/video/upload/courses/92345678-1234-1234-1234-123456789012/${mediaId}.mp4`, sourceVersion: 5,
          urls: [`https://res.cloudinary.com/test-cloud/video/upload/v5/courses/92345678-1234-1234-1234-123456789012/${mediaId}.mp4`],
          signatureExpiredAt: new Date(Date.now() - 60_000).toISOString(),
        } },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }), setHeader: vi.fn(),
        locals: { userId: 'admin-1', userRole: 'ADMIN' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, storageKey: sourceStorageKey, url: null, status: 'UPLOADED', accessClass: 'COURSE_CONTENT',
        uploaderId: 'creator-1', courseId: '22345678-1234-1234-1234-123456789012', lessonId: null,
        size: 20, mimeType: 'video/mp4', presignedExp: new Date(Date.now() + 30 * 60_000),
        createdAt: new Date(Date.now() - 2 * 60 * 60_000), privateDeliveryProvenance: null,
      });

      await mediaController.remediatePrivateDelivery(req, res);

      expect(storageProviderMock.ensurePrivateDelivery).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.updateMany).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(409);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: false, data: null }));
    });
  });

  describe('deleteMediaAsset', () => {
    it('should return 404 if asset not found', async () => {
      const req: any = { params: { id: 'media-999' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123', userRole: 'instructor' },
      };

      prismaMock.mediaAsset.findUnique.mockResolvedValue(null);

      await mediaController.deleteMediaAsset(req, res);
      expect(res.status).toHaveBeenCalledWith(404);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 404,
          message: 'Media asset not found',
        }),
      );
    });

    it('should return 403 if user is not the owner and not an admin', async () => {
      const req: any = { params: { id: 'media-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-other', userRole: 'instructor' },
      };

      const mockAsset = { id: 'media-123', uploaderId: 'user-owner', storageKey: 'test-key' };
      prismaMock.mediaAsset.findUnique.mockResolvedValue(mockAsset);

      await mediaController.deleteMediaAsset(req, res);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 403,
          message: 'Forbidden - not your media asset',
        }),
      );
    });

    it('should delete from storage and database if owner deletes', async () => {
      const req: any = { params: { id: 'media-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner', userRole: 'instructor' },
      };

      const mockAsset = { id: 'media-123', uploaderId: 'user-owner', storageKey: 'test-key' };
      prismaMock.mediaAsset.findUnique.mockResolvedValue(mockAsset);

      await mediaController.deleteMediaAsset(req, res);
      expect(courseAuthorizationMock.authorizeActiveAccount).toHaveBeenCalledWith('user-owner', 'instructor', expect.any(String));
      expect(courseAuthorizationMock.authorizePrivateCreatorUpload).toHaveBeenCalledWith('user-owner', 'CREATOR', expect.any(String));
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: { id: 'media-123', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(storageProviderMock.deleteFile).toHaveBeenCalledWith('test-key');
      expect(prismaMock.mediaAsset.deleteMany).toHaveBeenCalledWith({
        where: { id: 'media-123', revokedAt: { not: null }, purgedAt: { not: null } },
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('retains the database asset when its storage provider cannot be resolved', async () => {
      const req: any = { params: { id: 'media-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner', userRole: 'instructor' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-123', uploaderId: 'user-owner', storageKey: 'test-key',
      });
      storageServiceMock.getProviderForStorageKey.mockImplementationOnce(() => {
        throw new Error('provider configuration detail');
      });

      await mediaController.deleteMediaAsset(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: false, code: 503, message: 'Không thể xóa tệp lúc này. Hệ thống sẽ thử lại sau.',
      }));
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('provider configuration detail');
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: { id: 'media-123', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(prismaMock.mediaAsset.deleteMany).not.toHaveBeenCalled();
    });

    it('preserves orphan-file deletion policy after a provider is resolved', async () => {
      const req: any = { params: { id: 'media-123' }, headers: {} };
      const res: any = {
        status: vi.fn().mockReturnValue({ json: vi.fn() }),
        locals: { userId: 'user-owner', userRole: 'instructor' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-123', uploaderId: 'user-owner', storageKey: 'test-key',
      });
      storageProviderMock.deleteFile.mockRejectedValueOnce(new Error('storage temporarily unavailable'));

      await mediaController.deleteMediaAsset(req, res);

      expect(storageServiceMock.getProviderForStorageKey).toHaveBeenCalledWith('test-key');
      expect(storageProviderMock.fileExists).toHaveBeenCalledWith('test-key');
      expect(prismaMock.mediaAsset.deleteMany).toHaveBeenCalledWith({
        where: { id: 'media-123', revokedAt: { not: null }, purgedAt: { not: null } },
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('retains COURSE_CONTENT bytes and the asset row, even when no current course reference is reported', async () => {
      const req: any = { params: { id: 'media-course-content' }, headers: { 'x-trace-id': 'trace-retain-course-content' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner', userRole: 'instructor' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-course-content', uploaderId: 'user-owner', storageKey: 'test-key', accessClass: 'COURSE_CONTENT',
      });

      await mediaController.deleteMediaAsset(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: false, code: 409, data: null, trace_id: 'trace-retain-course-content',
      }));
      expect(storageProviderMock.deleteFile).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.delete).not.toHaveBeenCalled();
    });

    it('retains attached catalog assets that may still be referenced by course history', async () => {
      const req: any = { params: { id: 'media-attached-catalog' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner', userRole: 'instructor' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-attached-catalog', uploaderId: 'user-owner', storageKey: 'test-key',
        accessClass: 'PUBLIC_CATALOG', courseId: 'course-1', lessonId: null,
      });

      await mediaController.deleteMediaAsset(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(storageProviderMock.deleteFile).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.delete).not.toHaveBeenCalled();
    });

    it('retains an attached private draft image so a draft thumbnail reference cannot lose its bytes', async () => {
      const req: any = { params: { id: 'media-private-thumbnail' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner', userRole: 'instructor' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-private-thumbnail', uploaderId: 'user-owner', storageKey: 'test-key', type: 'IMAGE',
        accessClass: 'PRIVATE_DRAFT', courseId: 'course-1', lessonId: null,
      });

      await mediaController.deleteMediaAsset(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(storageProviderMock.deleteFile).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.delete).not.toHaveBeenCalled();
    });

    it('should delete from storage and database if user is admin but not owner', async () => {
      const req: any = { params: { id: 'media-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-admin', userRole: 'admin' },
      };

      const mockAsset = { id: 'media-123', uploaderId: 'user-owner', storageKey: 'test-key' };
      prismaMock.mediaAsset.findUnique.mockResolvedValue(mockAsset);

      await mediaController.deleteMediaAsset(req, res);
      expect(storageProviderMock.deleteFile).toHaveBeenCalledWith('test-key');
      expect(prismaMock.mediaAsset.deleteMany).toHaveBeenCalledWith({
        where: { id: 'media-123', revokedAt: { not: null }, purgedAt: { not: null } },
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('should accept the canonical uppercase ADMIN role from Gateway headers', async () => {
      const req: any = { params: { id: 'media-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-admin', userRole: 'ADMIN' },
      };

      const mockAsset = { id: 'media-123', uploaderId: 'user-owner', storageKey: 'test-key' };
      prismaMock.mediaAsset.findUnique.mockResolvedValue(mockAsset);

      await mediaController.deleteMediaAsset(req, res);

      expect(courseAuthorizationMock.authorizePrivateCreatorUpload).not.toHaveBeenCalled();
      expect(storageProviderMock.deleteFile).toHaveBeenCalledWith('test-key');
      expect(prismaMock.mediaAsset.deleteMany).toHaveBeenCalledWith({
        where: { id: 'media-123', revokedAt: { not: null }, purgedAt: { not: null } },
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('does not delete an owner asset when account status or current Creator eligibility is revoked', async () => {
      const req: any = { params: { id: 'media-123' }, headers: { 'x-trace-id': 'trace-delete-private' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner', userRole: 'instructor' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-123', uploaderId: 'user-owner', storageKey: 'test-key',
      });

      courseAuthorizationMock.authorizeActiveAccount.mockResolvedValueOnce({
        allowed: false, status: 403, message: 'Account restricted',
      });
      await mediaController.deleteMediaAsset(req, res);
      expect(res.status).toHaveBeenLastCalledWith(403);
      expect(prismaMock.mediaAsset.findUnique).not.toHaveBeenCalled();

      courseAuthorizationMock.authorizeActiveAccount.mockResolvedValueOnce({ allowed: true });
      courseAuthorizationMock.authorizePrivateCreatorUpload.mockResolvedValueOnce({
        allowed: false, status: 403, message: 'Creator preview is unavailable',
      });
      await mediaController.deleteMediaAsset(req, res);
      expect(res.status).toHaveBeenLastCalledWith(403);
      expect(storageProviderMock.deleteFile).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.delete).not.toHaveBeenCalled();
    });
  });

  describe('Public Preview Delivery (C09)', () => {
    it('authorizes free lesson preview and returns signed playback credentials without streaming raw bytes', async () => {
      const lessonId = 'lesson-version-1';
      const req: any = {
        params: { courseVersionId: 'course-version-1', lessonId },
        headers: { 'x-trace-id': 'trace-preview-1' },
        get: () => undefined,
        method: 'GET',
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: {},
      };
      courseAuthorizationMock.authorizeLessonPreview = vi.fn().mockResolvedValue({
        allowed: true,
        mediaAssetId: 'media-asset-1',
        type: 'VIDEO',
      });
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-asset-1',
        type: 'VIDEO',
        status: 'UPLOADED',
        storageKey: 'cloudinary/video/authenticated/nexedu-private/media-asset-1',
        size: 19,
        mimeType: 'video/mp4',
        accessClass: 'COURSE_CONTENT',
        privateDeliveryProvenance: { sourceStorageKey: 'cloudinary/video/authenticated/nexedu-private/media-asset-1', urls: [], muxPlayback: { status: 'READY', uploadId: 'upload_id_12345678', assetId: 'asset_id_12345678', playbackId: 'playback_id_12345678', durationSeconds: 300 } },
      });
      muxPlaybackMock.issueCredentials.mockReturnValueOnce({
        playbackId: 'playback_id_12345678', playbackToken: 'header.payload.signature',
        watermarkLabel: 'BẢN XEM THỬ', durationSeconds: 300,
      });

      await mediaController.getPublicLessonPreview(req, res);

      expect(courseAuthorizationMock.authorizeLessonPreview).toHaveBeenCalledWith('course-version-1', lessonId, 'trace-preview-1');
      expect(muxPlaybackMock.issueCredentials).toHaveBeenCalledWith(expect.objectContaining({ playbackId: 'playback_id_12345678', viewerId: null }));
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ deliveryPolicy: 'MUX_SIGNED_PLAYBACK', playbackId: 'playback_id_12345678', watermarkLabel: 'BẢN XEM THỬ' }),
      }));
    });

    it('denies lesson preview when not free or not published', async () => {
      const req: any = {
        params: { courseVersionId: 'course-version-1', lessonId: 'lesson-paid' },
        headers: { 'x-trace-id': 'trace-preview-denied' },
        get: () => undefined,
        method: 'GET',
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: {},
      };
      courseAuthorizationMock.authorizeLessonPreview = vi.fn().mockResolvedValue({
        allowed: false,
        status: 403,
        message: 'Lesson preview is not available',
      });

      await mediaController.getPublicLessonPreview(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(storageProviderMock.getPrivateFile).not.toHaveBeenCalled();
    });

    it('serves WebVTT captions for preview lessons', async () => {
      const req: any = {
        params: { courseVersionId: 'course-version-1', lessonId: 'lesson-version-1', language: 'vi' },
        headers: { 'x-trace-id': 'trace-vtt-1' },
        method: 'GET',
      };
      const jsonMock = vi.fn();
      const sendMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ send: sendMock, json: jsonMock }),
        setHeader: vi.fn(),
        locals: {},
      };
      courseAuthorizationMock.getLessonPreviewCaptions = vi.fn().mockResolvedValue({
        ok: true,
        transcript: {
          segments: [
            { start: 1.5, end: 4.2, text: 'Xin chào các bạn' },
            { start: 4.5, end: 7.0, text: 'Hôm nay chúng ta học React' },
          ],
          fullText: 'Xin chào các bạn. Hôm nay chúng ta học React.',
        },
      });

      await mediaController.getPublicLessonPreviewCaptions(req, res);

      expect(courseAuthorizationMock.getLessonPreviewCaptions).toHaveBeenCalledWith('course-version-1', 'lesson-version-1', 'vi', 'trace-vtt-1');
      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/vtt; charset=utf-8');
      expect(res.status).toHaveBeenCalledWith(200);
      expect(sendMock).toHaveBeenCalledWith(expect.stringContaining('WEBVTT'));
      expect(sendMock).toHaveBeenCalledWith(expect.stringContaining('Xin chào các bạn'));
    });

    it('authorizes and streams free resource preview', async () => {
      const req: any = {
        params: { courseVersionId: 'course-version-1', key: 'slide-deck-1' },
        headers: { 'x-trace-id': 'trace-resource-1' },
        get: () => undefined,
        method: 'GET',
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: {},
      };
      courseAuthorizationMock.authorizeResourcePreview = vi.fn().mockResolvedValue({
        allowed: true,
        mediaAssetId: 'media-resource-1',
        kind: 'DOCUMENT',
        title: 'Slides',
      });
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: 'media-resource-1',
        type: 'DOCUMENT',
        status: 'UPLOADED',
        storageKey: 'cloudinary/raw/authenticated/nexedu-private/media-resource-1',
        size: 19,
        mimeType: 'application/pdf',
        accessClass: 'COURSE_CONTENT',
      });

      await mediaController.getPublicResourcePreview(req, res);

      expect(courseAuthorizationMock.authorizeResourcePreview).toHaveBeenCalledWith('course-version-1', 'slide-deck-1', 'trace-resource-1');
      expect(storageProviderMock.getPrivateFile).toHaveBeenCalledWith(
        'cloudinary/raw/authenticated/nexedu-private/media-resource-1',
        undefined,
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe('listAdminAssets', () => {
    it('forwards search and filters to MediaService and redacts private media fields', async () => {
      prismaMock.mediaAsset.findMany.mockResolvedValue([
        {
          id: 'asset-1',
          filename: 'thumb.png',
          mimeType: 'image/png',
          size: 512,
          type: 'IMAGE',
          status: 'UPLOADED',
          accessClass: 'PUBLIC_CATALOG',
          uploaderId: 'creator-1',
          courseId: 'course-1',
          lessonId: null,
          creatorPathId: null,
          createdAt: new Date('2026-12-01T00:00:00.000Z'),
          updatedAt: new Date('2026-12-01T00:00:00.000Z'),
        },
      ]);
      prismaMock.mediaAsset.count = vi.fn().mockResolvedValue(1);
      prismaMock.mediaAsset.aggregate = vi.fn().mockResolvedValue({ _sum: { size: 512 } });
      prismaMock.mediaAsset.groupBy = vi.fn().mockResolvedValue([]);

      const req: any = {
        query: { page: '1', limit: '20', type: 'IMAGE', search: 'thumb' },
        headers: { 'x-trace-id': 'trace-admin-assets' },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        setHeader: vi.fn(),
        locals: { userId: 'admin-1', userRole: 'ADMIN' },
      };

      await mediaController.listAdminAssets(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      const findCall = prismaMock.mediaAsset.findMany.mock.calls[0][0];
      expect(findCall.where.OR).toEqual([
        { filename: { contains: 'thumb', mode: 'insensitive' } },
        { uploaderId: { contains: 'thumb', mode: 'insensitive' } },
        { courseId: { contains: 'thumb', mode: 'insensitive' } },
        { creatorPathId: { contains: 'thumb', mode: 'insensitive' } },
      ]);
      const payload = jsonMock.mock.calls[0][0];
      expect(payload.data.items[0]).not.toHaveProperty('storageKey');
      expect(payload.data.items[0]).not.toHaveProperty('url');
      expect(payload.data.items[0]).not.toHaveProperty('presignedUrl');
      expect(payload.data.items[0]).not.toHaveProperty('privateDeliveryProvenance');
    });
  });
});
