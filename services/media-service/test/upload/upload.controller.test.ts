import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import { Reflector } from '@nestjs/core';
import { RoleGuard } from '@lms/nestjs-common';
import { UploadController } from '../../src/upload/upload.controller.js';
import { UploadService } from '../../src/upload/upload.service.js';

const { mockFs, mockFileHandle, mockGetAbsolutePath, mockLogger, mockSafeLogTraceId } = vi.hoisted(() => {
  const fileHandle = {
    write: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const fsMethods = {
    mkdir: vi.fn(),
    open: vi.fn().mockResolvedValue(fileHandle),
    rename: vi.fn(),
    unlink: vi.fn().mockResolvedValue(undefined),
    writeFile: vi.fn(),
  };
  return {
    mockFs: {
      ...fsMethods,
      default: fsMethods,
    },
    mockFileHandle: fileHandle,
    mockGetAbsolutePath: vi.fn().mockReturnValue('/mock/uploads/path/file.mp4'),
    mockLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
    mockSafeLogTraceId: vi.fn((value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) ? value : undefined),
  };
});

vi.mock('node:fs/promises', () => mockFs);
vi.mock('../../src/storage/local.storage.js', () => {
  return {
    LocalStorageProvider: class {
      getAbsolutePath = mockGetAbsolutePath;
      generateUploadUrl = vi.fn();
      getFileUrl = vi.fn();
      fileExists = vi.fn();
    },
  };
});

vi.mock('@lms/logger', () => {
  return { logger: mockLogger, safeLogTraceId: mockSafeLogTraceId };
});

describe('UploadController', () => {
  it('permits canonical Creator external media registration and rejects the retired role', () => {
    const guard = new RoleGuard(new Reflector());
    const context = (role: string): any => ({
      getHandler: () => UploadController.prototype.registerExternalMedia,
      getClass: () => UploadController,
      switchToHttp: () => ({
        getRequest: () => ({ headers: { 'x-user-id': 'creator-fixture', 'x-user-role': role } }),
        getResponse: () => ({ locals: {} }),
      }),
    });
    expect(guard.canActivate(context('CREATOR'))).toBe(true);
    expect(() => guard.canActivate(context('INSTRUCTOR'))).toThrow();
    expect(() => guard.canActivate(context('LEARNER'))).toThrow();
  });

  let uploadController: UploadController;
  let prismaMock: any;
  let storageServiceMock: any;
  let storageProviderMock: any;
  let courseAuthorizationMock: any;
  let muxPlaybackMock: any;

  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock = {
      mediaAsset: {
        create: vi.fn(),
        findUnique: vi.fn().mockResolvedValue({
          status: 'PENDING',
          presignedExp: new Date(Date.now() + 60_000),
          presignedUrl: 'http://localhost:8000/media/api/upload/local/test-key.mp4',
        }),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };

    storageProviderMock = {
      generateUploadUrl: vi.fn(),
      createPrivateStorageKey: vi.fn().mockReturnValue('local/private/user-123/video-uuid.mp4'),
      getFileUrl: vi.fn(),
      ensurePrivateDelivery: vi.fn().mockImplementation(async (storageKey: string) => storageKey),
      uploadPrivateFile: vi.fn().mockResolvedValue(undefined),
      fileExists: vi.fn(),
      getPrivateFile: vi.fn().mockResolvedValue({
        statusCode: 200, body: Readable.from([Buffer.from('12345')]), contentLength: 5,
      }),
    };

    storageServiceMock = {
      getProvider: vi.fn().mockReturnValue(storageProviderMock),
      getProviderForStorageKey: vi.fn().mockReturnValue(storageProviderMock),
      getLocalAbsolutePath: mockGetAbsolutePath,
      getActiveProvider: vi.fn().mockReturnValue('s3'),
    };
    courseAuthorizationMock = {
      authorizeAttachment: vi.fn().mockResolvedValue({ allowed: true }),
      authorizeActiveAccount: vi.fn().mockResolvedValue({ allowed: true }),
      authorizePrivateCreatorUpload: vi.fn().mockResolvedValue({ allowed: true }),
      authorizeCreatorApplicationEvidence: vi.fn().mockResolvedValue({ allowed: true }),
    };
    muxPlaybackMock = {
      provision: vi.fn().mockResolvedValue({ status: 'PROCESSING', uploadId: 'upload_id_12345678', assetId: 'asset_id_12345678' }),
    };

    uploadController = new UploadController(
      prismaMock,
      storageServiceMock,
      new UploadService(prismaMock, storageServiceMock, courseAuthorizationMock, muxPlaybackMock),
    );
  });

  describe('requestPresignedUpload', () => {
    it('allows a pending active Creator to request private document evidence without authoring eligibility', async () => {
      const req: any = {
        body: {
          filename: 'cv.pdf', mimeType: 'application/pdf', size: 1_024, type: 'DOCUMENT',
          accessClass: 'CREATOR_APPLICATION_EVIDENCE',
        },
        headers: { 'x-trace-id': 'trace-creator-evidence-upload' },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'creator-pending', userRole: 'CREATOR' },
      };
      prismaMock.mediaAsset.create.mockResolvedValue({ id: 'evidence-asset' });

      await uploadController.requestPresignedUpload(req, res);

      expect(courseAuthorizationMock.authorizeCreatorApplicationEvidence).toHaveBeenCalledWith(
        'creator-pending', 'CREATOR', 'trace-creator-evidence-upload',
      );
      expect(courseAuthorizationMock.authorizePrivateCreatorUpload).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          accessClass: 'CREATOR_APPLICATION_EVIDENCE', type: 'DOCUMENT', courseId: null, lessonId: null,
        }),
      }));
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: true, code: 201 }));
    });

    it('rejects oversized or course-attached Creator evidence before creating storage records', async () => {
      const oversizedReq: any = {
        body: {
          filename: 'cv.pdf', mimeType: 'application/pdf', size: 10 * 1024 * 1024 + 1, type: 'DOCUMENT',
          accessClass: 'CREATOR_APPLICATION_EVIDENCE',
        },
        headers: {},
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'creator-1', userRole: 'CREATOR' } };
      await uploadController.requestPresignedUpload(oversizedReq, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(prismaMock.mediaAsset.create).not.toHaveBeenCalled();

      const attachedReq: any = {
        body: {
          filename: 'cv.pdf', mimeType: 'application/pdf', size: 1_024, type: 'DOCUMENT',
          accessClass: 'CREATOR_APPLICATION_EVIDENCE', courseId: '12345678-1234-1234-1234-123456789012',
        },
        headers: {},
      };
      await uploadController.requestPresignedUpload(attachedReq, res);
      expect(res.status).toHaveBeenLastCalledWith(400);
      expect(prismaMock.mediaAsset.create).not.toHaveBeenCalled();
    });

    it('denies a foreign course attachment before generating a URL or creating an asset', async () => {
      courseAuthorizationMock.authorizeAttachment.mockResolvedValue({
        allowed: false, status: 403, message: 'Forbidden - you do not own this course',
      });
      const req: any = {
        body: {
          filename: 'video.mp4', mimeType: 'video/mp4', size: 1024, type: 'VIDEO',
          courseId: '12345678-1234-1234-1234-123456789012',
        }, headers: {},
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'foreign-creator', userRole: 'CREATOR' },
      };

      await uploadController.requestPresignedUpload(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(storageProviderMock.generateUploadUrl).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.create).not.toHaveBeenCalled();
    });
    it('should return 400 if schema validation fails', async () => {
      const req: any = { body: {}, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      await uploadController.requestPresignedUpload(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 400,
        }),
      );
    });

    it('should return 400 if MIME type is not allowed for the type', async () => {
      const req: any = {
        body: {
          filename: 'video.mp4',
          mimeType: 'image/png', // Not allowed for VIDEO
          size: 1024,
          type: 'VIDEO',
        },
        headers: {},
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      await uploadController.requestPresignedUpload(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: 400,
        }),
      );
    });

    it('should generate URL and create media asset in database', async () => {
      const req: any = {
        body: {
          filename: 'video.mp4',
          mimeType: 'video/mp4',
          size: 1024,
          type: 'VIDEO',
        },
        headers: {},
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      const mockExpires = new Date();
      storageProviderMock.generateUploadUrl.mockResolvedValue({
        presignedUrl: 'http://upload/presigned',
        storageKey: 'uploads/user-123/video-uuid.mp4',
        expiresAt: mockExpires,
      });

      prismaMock.mediaAsset.create.mockResolvedValue({
        id: 'media-123',
      });

      await uploadController.requestPresignedUpload(req, res);

      expect(storageProviderMock.createPrivateStorageKey).toHaveBeenCalledWith(expect.objectContaining({
        mediaAssetId: expect.any(String), filename: 'video.mp4', mimeType: 'video/mp4', folder: 'uploads/user-123',
      }));
      expect(storageProviderMock.generateUploadUrl).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            filename: 'video.mp4',
            storageKey: 'local/private/user-123/video-uuid.mp4',
            uploaderId: 'user-123',
            status: 'PENDING',
            presignedUrl: expect.stringMatching(/^\/api\/media\/.+\/upload$/),
          }),
        }),
      );
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          presignedUrl: expect.stringMatching(/^\/api\/media\/.+\/upload$/),
          uploadMethod: 'PUT',
        }),
      }));
      const privateReceipt = jsonMock.mock.calls[0][0].data;
      expect(privateReceipt).not.toHaveProperty('storageKey');
      expect(privateReceipt).not.toHaveProperty('uploadFields');
      expect(privateReceipt.presignedUrl).not.toMatch(/^https?:\/\//i);
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it('permits public catalog intent only for an image and requests public storage only after account checks', async () => {
      const req: any = {
        body: { filename: 'avatar.png', mimeType: 'image/png', size: 512, type: 'IMAGE', accessClass: 'PUBLIC_CATALOG' },
        headers: { 'x-trace-id': 'trace-public-avatar' },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'learner-1', userRole: 'LEARNER' },
      };
      storageProviderMock.generateUploadUrl.mockResolvedValue({
        presignedUrl: 'https://upload.example/presigned', storageKey: 'cloudinary/image/upload/avatars/avatar.png',
        uploadFields: { signature: 'test-signature' },
        expiresAt: new Date(Date.now() + 60_000),
      });
      prismaMock.mediaAsset.create.mockResolvedValue({ id: 'public-avatar' });

      await uploadController.requestPresignedUpload(req, res);

      expect(courseAuthorizationMock.authorizeActiveAccount).toHaveBeenCalledWith('learner-1', 'LEARNER', 'trace-public-avatar');
      expect(courseAuthorizationMock.authorizePrivateCreatorUpload).not.toHaveBeenCalled();
      expect(storageProviderMock.generateUploadUrl).toHaveBeenCalledWith(expect.objectContaining({ accessIntent: 'PUBLIC' }));
      expect(prismaMock.mediaAsset.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ accessClass: 'PUBLIC_CATALOG', uploaderId: 'learner-1' }),
      }));
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          storageKey: 'cloudinary/image/upload/avatars/avatar.png',
          uploadFields: expect.any(Object),
        }),
      }));
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it('rejects public catalog intent for video uploads before storage', async () => {
      const req: any = {
        body: { filename: 'public.mp4', mimeType: 'video/mp4', size: 512, type: 'VIDEO', accessClass: 'PUBLIC_CATALOG' },
        headers: {},
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'learner-1' } };

      await uploadController.requestPresignedUpload(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(storageProviderMock.generateUploadUrl).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.create).not.toHaveBeenCalled();
    });

    it('returns provider unavailable if configured Cloudinary signing fails', async () => {
      const req: any = {
        body: {
          filename: 'image.png',
          mimeType: 'image/png',
          size: 1024,
          type: 'IMAGE',
          accessClass: 'PUBLIC_CATALOG',
        },
        headers: {},
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      storageServiceMock.getActiveProvider.mockReturnValue('cloudinary');
      storageProviderMock.generateUploadUrl.mockRejectedValueOnce(new Error('Cloudinary failed'));

      await uploadController.requestPresignedUpload(req, res);

      expect(storageProviderMock.generateUploadUrl).toHaveBeenCalledTimes(1);
      expect(prismaMock.mediaAsset.create).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: false, code: 503, message: 'Configured media provider is unavailable', data: null,
      }));
    });
  });

  describe('registerExternalMedia', () => {
    it('should return 400 if validation fails', async () => {
      const req: any = { body: {}, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      await uploadController.registerExternalMedia(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('should return 400 if YouTube URL is invalid', async () => {
      const req: any = {
        body: {
          filename: 'External Video',
          sourceType: 'YOUTUBE',
          externalUrl: 'https://google.com/watch',
        },
        headers: {},
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      await uploadController.registerExternalMedia(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'YouTube URL khong hop le',
        }),
      );
    });

    it('rejects a hostile subdomain that only contains a YouTube hostname string', async () => {
      const req: any = {
        body: {
          filename: 'External Video', sourceType: 'YOUTUBE',
          externalUrl: 'https://youtube.com.attacker.example/watch?v=dQw4w9WgXcQ',
        },
        headers: {},
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'creator-1' } };

      await uploadController.registerExternalMedia(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(prismaMock.mediaAsset.create).not.toHaveBeenCalled();
    });

    it('should register successfully with valid youtube URL', async () => {
      const req: any = {
        body: {
          filename: 'External Video',
          sourceType: 'YOUTUBE',
          externalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        },
        headers: {},
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      prismaMock.mediaAsset.create.mockResolvedValue({ id: 'media-external' });

      await uploadController.registerExternalMedia(req, res);
      expect(prismaMock.mediaAsset.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            mimeType: 'text/uri-list',
            status: 'UPLOADED',
            url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          }),
        }),
      );
      expect(res.status).toHaveBeenCalledWith(201);
    });
  });

  describe('confirmUpload', () => {
    it('creates a signed playback processing record before marking private course video uploaded', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const storageKey = `local/private/${mediaId}.mp4`;
      const req: any = { body: { mediaId }, headers: { 'x-trace-id': 'trace-confirm-signed-playback' } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'creator-1', userRole: 'CREATOR' } };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, uploaderId: 'creator-1', status: 'PENDING', filename: 'lesson.mp4', type: 'VIDEO',
        mimeType: 'video/mp4', size: 5, accessClass: 'COURSE_CONTENT', courseId: 'course-1', lessonId: 'lesson-1',
        storageKey, presignedExp: new Date(Date.now() + 60_000),
        privateDeliveryProvenance: { sourceStorageKey: storageKey, urls: [], contentSha256: 'a'.repeat(64), contentSize: 5, contentMimeType: 'video/mp4' },
      });
      storageProviderMock.fileExists.mockResolvedValue(true);
      muxPlaybackMock.provision.mockImplementationOnce(async (input: any) => {
        const state = { status: 'PROCESSING', uploadId: 'upload_id_12345678', assetId: 'asset_id_12345678' };
        await input.checkpoint(state);
        return state;
      });

      await uploadController.confirmUpload(req, res);

      expect(muxPlaybackMock.provision).toHaveBeenCalledWith(expect.objectContaining({
        mediaId, size: 5, mimeType: 'video/mp4',
        state: undefined,
        checkpoint: expect.any(Function),
        source: expect.any(Function),
      }));
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'UPLOADED', privateDeliveryProvenance: expect.objectContaining({ muxPlayback: expect.objectContaining({ status: 'PROCESSING' }) }) }),
      }));
      expect(res.status).toHaveBeenCalledWith(200);
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain(storageKey);
    });

    it('keeps private course video pending when signed playback provisioning is unavailable', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const storageKey = `local/private/${mediaId}.mp4`;
      const req: any = { body: { mediaId }, headers: { 'x-trace-id': 'trace-confirm-signed-playback-unavailable' } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'creator-1', userRole: 'CREATOR' } };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, uploaderId: 'creator-1', status: 'PENDING', type: 'VIDEO', mimeType: 'video/mp4', size: 5,
        accessClass: 'COURSE_CONTENT', courseId: 'course-1', storageKey, presignedExp: new Date(Date.now() + 60_000),
        privateDeliveryProvenance: { sourceStorageKey: storageKey, urls: [], contentSha256: 'a'.repeat(64), contentSize: 5, contentMimeType: 'video/mp4' },
      });
      storageProviderMock.fileExists.mockResolvedValue(true);
      muxPlaybackMock.provision.mockRejectedValueOnce(new Error('private provider detail'));

      await uploadController.confirmUpload(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(prismaMock.mediaAsset.updateMany).not.toHaveBeenCalled();
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('private provider detail');
    });

    it('confirms application evidence for a pending Creator without requesting authoring eligibility', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const req: any = { body: { mediaId }, headers: { 'x-trace-id': 'trace-confirm-creator-evidence' } };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'creator-pending', userRole: 'CREATOR' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, uploaderId: 'creator-pending', status: 'PENDING', filename: 'cv.pdf',
        type: 'DOCUMENT', mimeType: 'application/pdf', size: 1_024,
        accessClass: 'CREATOR_APPLICATION_EVIDENCE', courseId: null, lessonId: null,
        storageKey: 'local/private/creator/cv.pdf', presignedExp: new Date(Date.now() + 60_000),
        privateDeliveryProvenance: { sourceStorageKey: 'local/private/creator/cv.pdf', urls: [] },
      });
      storageProviderMock.fileExists.mockResolvedValue(true);

      await uploadController.confirmUpload(req, res);

      expect(courseAuthorizationMock.authorizeCreatorApplicationEvidence).toHaveBeenCalledWith(
        'creator-pending', 'CREATOR', 'trace-confirm-creator-evidence',
      );
      expect(courseAuthorizationMock.authorizePrivateCreatorUpload).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: expect.objectContaining({ status: 'UPLOADED', url: null }) }));
    });

    it('should return 404 if media asset not found', async () => {
      const req: any = { body: { mediaId: '99999999-9999-9999-9999-999999999999' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      prismaMock.mediaAsset.findUnique.mockResolvedValue(null);

      await uploadController.confirmUpload(req, res);
      expect(res.status).toHaveBeenCalledWith(404);
    });

    it('should return 403 if user is not the owner of the upload', async () => {
      const req: any = { body: { mediaId: '12345678-1234-1234-1234-123456789012' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-other' },
      };

      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: '12345678-1234-1234-1234-123456789012',
        uploaderId: 'user-owner',
      });

      await uploadController.confirmUpload(req, res);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('returns an idempotent sanitized success for an already uploaded verified object', async () => {
      const req: any = { body: { mediaId: '12345678-1234-1234-1234-123456789012' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner' },
      };

      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: '12345678-1234-1234-1234-123456789012',
        uploaderId: 'user-owner',
        status: 'UPLOADED',
        filename: 'lesson.mp4',
        accessClass: 'PRIVATE_DRAFT',
        storageKey: 'local/private/lesson.mp4',
      });
      storageProviderMock.fileExists.mockResolvedValue(true);

      await uploadController.confirmUpload(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: {
          id: '12345678-1234-1234-1234-123456789012', filename: 'lesson.mp4', sourceType: 'UPLOAD',
          status: 'UPLOADED', url: null, lessonId: null,
        },
      }));
    });

    it('should return 410 and set status to FAILED if presigned URL is expired', async () => {
      const req: any = { body: { mediaId: '12345678-1234-1234-1234-123456789012' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner' },
      };

      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: '12345678-1234-1234-1234-123456789012',
        uploaderId: 'user-owner',
        status: 'PENDING',
        storageKey: 'local/private/expired.mp4',
        presignedExp: new Date(Date.now() - 10000), // expired
      });

      await uploadController.confirmUpload(req, res);
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({ id: '12345678-1234-1234-1234-123456789012', status: 'PENDING' }),
        data: { status: 'FAILED' },
      });
      expect(res.status).toHaveBeenCalledWith(410);
    });

    it('does not mark any provider upload UPLOADED when the provider confirms the object is missing', async () => {
      const req: any = { body: { mediaId: '12345678-1234-1234-1234-123456789012' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner' },
      };

      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: '12345678-1234-1234-1234-123456789012',
        uploaderId: 'user-owner',
        status: 'PENDING',
        presignedExp: new Date(Date.now() + 10000),
        presignedUrl: 'http://localhost:8000/api/upload/local/some-key',
        storageKey: 'some-key',
      });

      storageProviderMock.fileExists.mockResolvedValue(false);

      await uploadController.confirmUpload(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(prismaMock.mediaAsset.updateMany).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'File not found in storage. Upload may have failed.',
        }),
      );
    });

    it('confirms upload without persisting a provider delivery URL', async () => {
      const req: any = { body: { mediaId: '12345678-1234-1234-1234-123456789012' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner' },
      };

      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: '12345678-1234-1234-1234-123456789012',
        uploaderId: 'user-owner',
        status: 'PENDING',
        presignedExp: new Date(Date.now() + 10000),
        presignedUrl: 'http://localhost:8000/api/upload/local/some-key',
        storageKey: 'some-key',
      });

      storageProviderMock.fileExists.mockResolvedValue(true);
      await uploadController.confirmUpload(req, res);
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({ id: '12345678-1234-1234-1234-123456789012', status: 'PENDING' }),
        data: {
          status: 'UPLOADED',
          url: null,
          presignedUrl: null,
          presignedExp: null,
        },
      });
      expect(storageProviderMock.getFileUrl).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('finalizes a private provider object before marking it uploaded and persists the canonical key', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const sourceKey = 'cloudinary/video/authenticated/courses/c1/lesson.mp4';
      const finalKey = `cloudinary/video/authenticated/nexedu-private/${mediaId}`;
      const req: any = { body: { mediaId }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-owner' } };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, uploaderId: 'user-owner', status: 'PENDING', accessClass: 'COURSE_CONTENT',
        storageKey: sourceKey, url: null, presignedExp: new Date(Date.now() - 1),
        privateDeliveryProvenance: null,
      });
      storageProviderMock.ensurePrivateDelivery.mockImplementation(async (
        _sourceKey: string, _id: string, provenance: any, checkpoint: any,
      ) => {
        await checkpoint({
          ...provenance, targetStorageKey: finalKey, sourceVersion: 41,
          urls: ['https://res.cloudinary.com/test-cloud/video/authenticated/v41/courses/c1/lesson.mp4'],
        });
        return finalKey;
      });
      storageProviderMock.fileExists.mockResolvedValue(true);
      await uploadController.confirmUpload(req, res);

      expect(storageProviderMock.ensurePrivateDelivery).toHaveBeenCalledWith(sourceKey, mediaId, expect.objectContaining({
        sourceStorageKey: sourceKey, uploadSignatureExpiryBasis: 'PRESIGNED_EXP',
      }), expect.any(Function));
      expect(storageProviderMock.fileExists).toHaveBeenCalledWith(finalKey);
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({ id: mediaId, status: 'PENDING' }),
        data: expect.objectContaining({
          status: 'UPLOADED', storageKey: finalKey, url: null,
          privateDeliveryProvenance: expect.objectContaining({
            sourceStorageKey: sourceKey,
            uploadSignatureExpiresAt: expect.any(String),
            uploadSignatureExpiryBasis: 'PRESIGNED_EXP',
            deliveryVerifiedAt: expect.any(String),
          }),
        }),
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('uses the supported legacy key layout and createdAt to record an expired signature fallback', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const sourceKey = `cloudinary/video/authenticated/courses/22345678-1234-1234-1234-123456789012/lessons/32345678-1234-1234-1234-123456789012/${mediaId}.mp4`;
      const createdAt = new Date(Date.now() - 2 * 60 * 60 * 1000);
      const req: any = { body: { mediaId }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-owner' } };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, uploaderId: 'user-owner', status: 'PENDING', accessClass: 'COURSE_CONTENT',
        storageKey: sourceKey, createdAt, presignedExp: null, privateDeliveryProvenance: null,
      });
      const finalKey = `cloudinary/video/authenticated/nexedu-private/${mediaId}`;
      storageProviderMock.ensurePrivateDelivery.mockImplementation(async (
        _sourceKey: string, _id: string, provenance: any, checkpoint: any,
      ) => {
        await checkpoint({
          ...provenance, targetStorageKey: finalKey, sourceVersion: 41,
          urls: ['https://res.cloudinary.com/test-cloud/video/authenticated/v41/courses/22345678-1234-1234-1234-123456789012/lessons/32345678-1234-1234-1234-123456789012/12345678-1234-1234-1234-123456789012.mp4'],
        });
        return finalKey;
      });
      storageProviderMock.fileExists.mockResolvedValue(true);

      await uploadController.confirmUpload(req, res);

      expect(storageProviderMock.ensurePrivateDelivery).toHaveBeenCalledWith(sourceKey, mediaId, expect.objectContaining({
        uploadSignatureExpiresAt: new Date(createdAt.getTime() + 3_720_000).toISOString(),
        uploadSignatureExpiryBasis: 'MEDIA_CREATED_AT_PLUS_ONE_HOUR',
      }), expect.any(Function));
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          privateDeliveryProvenance: expect.objectContaining({
            uploadSignatureExpiryBasis: 'MEDIA_CREATED_AT_PLUS_ONE_HOUR',
            deliveryVerifiedAt: expect.any(String),
          }),
        }),
      }));
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('keeps a legacy Cloudinary upload blocked while the stored upload signature remains active', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const sourceKey = `cloudinary/video/authenticated/courses/22345678-1234-1234-1234-123456789012/lessons/32345678-1234-1234-1234-123456789012/${mediaId}.mp4`;
      const req: any = { body: { mediaId }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-owner' } };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, uploaderId: 'user-owner', status: 'PENDING', accessClass: 'COURSE_CONTENT',
        storageKey: sourceKey, createdAt: new Date(Date.now() - 30 * 60 * 1000),
        presignedExp: new Date(Date.now() + 30 * 60 * 1000), privateDeliveryProvenance: null,
      });

      await uploadController.confirmUpload(req, res);

      expect(storageProviderMock.ensurePrivateDelivery).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.updateMany).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(409);
    });

    it('keeps a private upload pending when provider privacy finalization cannot be verified', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const req: any = { body: { mediaId }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-owner' } };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: mediaId, uploaderId: 'user-owner', status: 'PENDING', accessClass: 'COURSE_CONTENT',
        storageKey: 'cloudinary/video/authenticated/courses/c1/lesson.mp4',
        presignedExp: new Date(Date.now() - 1),
      });
      storageProviderMock.ensurePrivateDelivery.mockRejectedValue(new Error('Old provider URL is still accessible'));

      await uploadController.confirmUpload(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(prismaMock.mediaAsset.updateMany).not.toHaveBeenCalled();
      expect(storageProviderMock.fileExists).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ code: 503, data: null }));
    });

    it('allows the same pending upload to retry private finalization after an uncertain provider response', async () => {
      const mediaId = '12345678-1234-1234-1234-123456789012';
      const sourceKey = 'cloudinary/video/authenticated/courses/c1/lesson.mp4';
      const finalKey = `cloudinary/video/authenticated/nexedu-private/${mediaId}`;
      const req: any = { body: { mediaId }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-owner' } };
      let savedCheckpoint: any = null;
      prismaMock.mediaAsset.findUnique
        .mockResolvedValueOnce({
          id: mediaId, uploaderId: 'user-owner', status: 'PENDING', accessClass: 'COURSE_CONTENT',
          storageKey: sourceKey, presignedExp: new Date(Date.now() - 1), size: 20, mimeType: 'video/mp4',
        })
        .mockImplementationOnce(async () => ({
          id: mediaId, uploaderId: 'user-owner', status: 'PENDING', accessClass: 'COURSE_CONTENT',
          storageKey: sourceKey, presignedExp: new Date(Date.now() - 1), size: 20, mimeType: 'video/mp4',
          privateDeliveryProvenance: savedCheckpoint,
        }));
      prismaMock.mediaAsset.updateMany.mockImplementation(async (args: any) => {
        if (args.data?.privateDeliveryProvenance) savedCheckpoint = args.data.privateDeliveryProvenance;
        return { count: 1 };
      });
      storageProviderMock.ensurePrivateDelivery
        .mockImplementationOnce(async (
          _source: string, _id: string, provenance: any, checkpoint: any,
        ) => {
          const partial = {
            ...provenance, targetStorageKey: finalKey, sourceVersion: 41,
            urls: ['https://res.cloudinary.com/test-cloud/video/authenticated/v41/courses/c1/lesson.mp4'],
          };
          await checkpoint(partial);
          throw new Error('Provider denial is not verified yet');
        })
        .mockImplementationOnce(async (_source: string, _id: string, provenance: any) => {
          expect(provenance).toEqual(expect.objectContaining({ targetStorageKey: finalKey, sourceVersion: 41 }));
          return finalKey;
        });
      storageProviderMock.fileExists.mockResolvedValue(true);
      await uploadController.confirmUpload(req, res);
      expect(res.status).toHaveBeenLastCalledWith(503);
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          privateDeliveryProvenance: expect.objectContaining({ targetStorageKey: finalKey, sourceVersion: 41 }),
        }),
      }));

      await uploadController.confirmUpload(req, res);
      expect(res.status).toHaveBeenLastCalledWith(200);
      expect(storageProviderMock.ensurePrivateDelivery).toHaveBeenCalledTimes(2);
      expect(storageProviderMock.ensurePrivateDelivery).toHaveBeenNthCalledWith(1, sourceKey, mediaId, expect.objectContaining({
        sourceStorageKey: sourceKey, uploadSignatureExpiryBasis: 'PRESIGNED_EXP',
      }), expect.any(Function));
      expect(storageProviderMock.ensurePrivateDelivery).toHaveBeenNthCalledWith(2, sourceKey, mediaId, expect.objectContaining({
        targetStorageKey: finalKey, sourceVersion: 41,
      }), expect.any(Function));
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({ id: mediaId, status: 'PENDING' }),
        data: expect.objectContaining({
          status: 'UPLOADED', storageKey: finalKey, url: null,
          privateDeliveryProvenance: expect.objectContaining({ deliveryVerifiedAt: expect.any(String) }),
        }),
      });
    });

    it('returns a stable public URL only for a verified public catalog asset', async () => {
      const req: any = { body: { mediaId: '11111111-1111-4111-8111-111111111111' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-owner' } };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111', uploaderId: 'user-owner', status: 'PENDING', accessClass: 'PUBLIC_CATALOG',
        storageKey: 'cloudinary/image/upload/avatars/avatar.png', presignedExp: new Date(Date.now() + 60_000),
      });
      storageProviderMock.fileExists.mockResolvedValue(true);
      storageProviderMock.getFileUrl.mockResolvedValue('https://res.cloudinary.com/example/image/upload/avatars/avatar.png');
      await uploadController.confirmUpload(req, res);

      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'UPLOADED', url: 'https://res.cloudinary.com/example/image/upload/avatars/avatar.png' }),
      }));
      expect(storageProviderMock.fileExists).toHaveBeenCalledWith('cloudinary/image/upload/avatars/avatar.png');
      expect(storageProviderMock.getFileUrl).toHaveBeenCalledWith('cloudinary/image/upload/avatars/avatar.png');
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('returns 503 and keeps the upload pending when provider existence verification fails', async () => {
      const req: any = { body: { mediaId: '22222222-2222-4222-8222-222222222222' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-owner' } };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        id: '22222222-2222-4222-8222-222222222222', uploaderId: 'user-owner', status: 'PENDING', accessClass: 'PRIVATE_DRAFT',
        storageKey: 'cloudinary/video/authenticated/uploads/user-owner/video.mp4', presignedExp: new Date(Date.now() - 1),
      });
      storageProviderMock.fileExists.mockRejectedValue(new Error('Provider unavailable'));

      await uploadController.confirmUpload(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(prismaMock.mediaAsset.update).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ code: 503, data: null }));
    });
  });

  describe('uploadPrivateFile', () => {
    const mediaId = '12345678-1234-1234-1234-123456789012';
    const storageKey = `s3/courses/course-1/nexedu-private/${mediaId}.mp4`;

    const pendingPrivateAsset = () => ({
      id: mediaId,
      uploaderId: 'user-owner',
      status: 'PENDING',
      accessClass: 'COURSE_CONTENT',
      storageKey,
      mimeType: 'video/mp4',
      size: 3,
      courseId: '12345678-1234-1234-1234-123456789013',
      lessonId: null,
      presignedUrl: `/api/media/${mediaId}/upload`,
      presignedExp: new Date(Date.now() + 60_000),
      privateDeliveryProvenance: { sourceStorageKey: storageKey, urls: [] },
    });

    it('pauses and closes a chunked request on its first declared-size overflow', async () => {
      let chunksProduced = 0;
      const body = Readable.from((async function* () {
        chunksProduced += 1;
        yield Buffer.from('four');
        while (true) {
          chunksProduced += 1;
          yield Buffer.from('x');
        }
      })());
      const req: any = body;
      req.params = { mediaId };
      req.headers = { 'content-type': 'video/mp4' };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner', userRole: 'CREATOR' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue(pendingPrivateAsset());

      await uploadController.uploadPrivateFile(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(chunksProduced).toBeLessThan(4);
      expect(storageProviderMock.uploadPrivateFile).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.updateMany).not.toHaveBeenCalled();
      req.destroy();
    });

    it('rejects malformed optional private-delivery provenance before consuming upload bytes', async () => {
      const req: any = Readable.from([Buffer.from('abc')]);
      req.params = { mediaId };
      req.headers = { 'content-type': 'video/mp4', 'content-length': '3' };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner', userRole: 'CREATOR' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        ...pendingPrivateAsset(),
        privateDeliveryProvenance: { sourceStorageKey: storageKey, urls: [], contentSha256: 'invalid' },
      });

      await uploadController.uploadPrivateFile(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(storageProviderMock.uploadPrivateFile).not.toHaveBeenCalled();
      expect(prismaMock.mediaAsset.updateMany).not.toHaveBeenCalled();
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ code: 409, data: null }));
    });

    it('stores a server-computed checksum with the private upload marker', async () => {
      const req: any = Readable.from([Buffer.from('abc')]);
      req.params = { mediaId };
      req.headers = { 'content-type': 'video/mp4', 'content-length': '3' };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-owner', userRole: 'CREATOR' },
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue(pendingPrivateAsset());

      await uploadController.uploadPrivateFile(req, res);

      expect(storageProviderMock.uploadPrivateFile).toHaveBeenCalledWith(storageKey, expect.objectContaining({
        mimeType: 'video/mp4', size: 3,
        sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      }));
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: mediaId, storageKey, status: 'PENDING' }),
        data: { privateDeliveryProvenance: expect.objectContaining({
          sourceStorageKey: storageKey, urls: [], contentSize: 3,
          contentMimeType: 'video/mp4',
          contentSha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
        }) },
      }));
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: { mediaId, size: 3 } }));
    });
  });

  describe('uploadLocalFile', () => {
    it('should return 400 if multipart request but no file provided', async () => {
      const req: any = {
        headers: { 'content-type': 'multipart/form-data; boundary=...' },
        params: { storageKey: 'test-key.mp4' },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      await uploadController.uploadLocalFile(req, res, undefined);
      expect(prismaMock.mediaAsset.findUnique).toHaveBeenCalledWith({
        where: { storageKey: 'test-key.mp4' },
        select: { status: true, presignedExp: true, presignedUrl: true },
      });
      expect(res.status).toHaveBeenCalledWith(400);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'No file provided in multipart form',
        }),
      );
    });

    it('should rename file if multipart file upload is provided', async () => {
      const req: any = {
        headers: { 'content-type': 'multipart/form-data; boundary=...' },
        params: { storageKey: 'test-key.mp4' },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };
      const mockFile: any = {
        path: '/temp/uploads/temp-123',
        size: 2048,
      };

      await uploadController.uploadLocalFile(req, res, mockFile);
      expect(mockFs.rename).toHaveBeenCalledWith('/temp/uploads/temp-123', '/mock/uploads/path/file.mp4');
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: { storageKey: 'test-key.mp4' },
        data: { size: 2048 },
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('should reject an unknown local upload key and clean up multipart temp file', async () => {
      const req: any = {
        headers: { 'content-type': 'multipart/form-data; boundary=...' },
        params: { storageKey: '../outside.txt' },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };
      const mockFile: any = { path: '/temp/uploads/temp-unsafe', size: 10 };
      prismaMock.mediaAsset.findUnique.mockResolvedValue(null);

      await uploadController.uploadLocalFile(req, res, mockFile);

      expect(mockFs.unlink).toHaveBeenCalledWith('/temp/uploads/temp-unsafe');
      expect(mockGetAbsolutePath).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(404);
    });

    it('should reject expired local upload targets', async () => {
      const req: any = {
        headers: { 'content-type': 'application/octet-stream' },
        params: { storageKey: 'test-key.mp4' },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };
      prismaMock.mediaAsset.findUnique.mockResolvedValue({
        status: 'PENDING',
        presignedExp: new Date(Date.now() - 1),
        presignedUrl: 'http://localhost:8000/media/api/upload/local/test-key.mp4',
      });

      await uploadController.uploadLocalFile(req, res, undefined);

      expect(res.status).toHaveBeenCalledWith(410);
      expect(mockFs.writeFile).not.toHaveBeenCalled();
    });

    it('should reject an oversized raw upload before reading the body', async () => {
      const req: any = {
        headers: {
          'content-type': 'application/octet-stream',
          'content-length': String(100 * 1024 * 1024 + 1),
        },
        params: { storageKey: 'test-key.mp4' },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      await uploadController.uploadLocalFile(req, res, undefined);

      expect(res.status).toHaveBeenCalledWith(413);
      expect(mockFs.writeFile).not.toHaveBeenCalled();
    });

    it('should write chunks to file if non-multipart upload body is provided', async () => {
      const chunks = [Buffer.from('hello '), Buffer.from('world')];
      const req: any = {
        headers: { 'content-type': 'application/octet-stream' },
        params: { storageKey: 'test-key.mp4' },
        [Symbol.asyncIterator]: async function* () {
          for (const chunk of chunks) {
            yield chunk;
          }
        },
      };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      await uploadController.uploadLocalFile(req, res, undefined);
      expect(mockFs.open).toHaveBeenCalledWith('/mock/uploads/path/file.mp4', 'w');
      expect(mockFileHandle.write).toHaveBeenNthCalledWith(1, Buffer.from('hello '));
      expect(mockFileHandle.write).toHaveBeenNthCalledWith(2, Buffer.from('world'));
      expect(mockFileHandle.close).toHaveBeenCalledTimes(1);
      expect(prismaMock.mediaAsset.updateMany).toHaveBeenCalledWith({
        where: { storageKey: 'test-key.mp4' },
        data: { size: 11 },
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('does not expose local storage errors in logs or the response', async () => {
      const req: any = {
        headers: { 'content-type': 'application/octet-stream', 'x-trace-id': '123e4567-e89b-12d3-a456-426614174000' },
        params: { storageKey: 'test-key.mp4' },
        [Symbol.asyncIterator]: async function* () { yield Buffer.from('content'); },
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };
      const storageError = new Error('private path and provider credentials');
      mockFs.open.mockRejectedValueOnce(storageError);

      await uploadController.uploadLocalFile(req, res, undefined);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain(storageError.message);
      expect(mockLogger.error).toHaveBeenCalledWith({
        errorCode: 'MEDIA_LOCAL_UPLOAD_FAILED', traceId: '123e4567-e89b-12d3-a456-426614174000',
      }, 'local upload error');
    });
  });
});
