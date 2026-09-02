import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UploadController } from '../../src/upload/upload.controller.js';

const { mockFs, mockFileHandle, mockGetAbsolutePath } = vi.hoisted(() => {
  const fileHandle = {
    write: vi.fn(),
    close: vi.fn(),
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
  return {
    logger: {
      error: vi.fn(),
      warn: vi.fn(),
      info: vi.fn(),
    },
  };
});

describe('UploadController', () => {
  let uploadController: UploadController;
  let prismaMock: any;
  let storageServiceMock: any;
  let storageProviderMock: any;
  let courseAuthorizationMock: any;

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
        updateMany: vi.fn(),
      },
    };

    storageProviderMock = {
      generateUploadUrl: vi.fn(),
      getFileUrl: vi.fn(),
      fileExists: vi.fn(),
    };

    storageServiceMock = {
      getProvider: vi.fn().mockReturnValue(storageProviderMock),
      getActiveProvider: vi.fn().mockReturnValue('s3'),
      forceLocalFallback: vi.fn().mockReturnValue(storageProviderMock),
    };
    courseAuthorizationMock = { authorizeAttachment: vi.fn().mockResolvedValue({ allowed: true }) };

    uploadController = new UploadController(prismaMock, storageServiceMock, courseAuthorizationMock);
  });

  describe('requestPresignedUpload', () => {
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
        locals: { userId: 'foreign-instructor', userRole: 'INSTRUCTOR' },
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

      expect(storageProviderMock.generateUploadUrl).toHaveBeenCalledWith({
        filename: 'video.mp4',
        mimeType: 'video/mp4',
        folder: 'uploads/user-123',
      });
      expect(prismaMock.mediaAsset.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            filename: 'video.mp4',
            storageKey: 'uploads/user-123/video-uuid.mp4',
            uploaderId: 'user-123',
            status: 'PENDING',
          }),
        }),
      );
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it('should fallback to local if active provider is Cloudinary and throws error', async () => {
      const req: any = {
        body: {
          filename: 'image.png',
          mimeType: 'image/png',
          size: 1024,
          type: 'IMAGE',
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

      const fallbackProviderMock = {
        generateUploadUrl: vi.fn().mockResolvedValue({
          presignedUrl: 'http://fallback/presigned',
          storageKey: 'fallback-key',
          expiresAt: new Date(),
        }),
      };
      storageServiceMock.forceLocalFallback.mockReturnValue(fallbackProviderMock);

      prismaMock.mediaAsset.create.mockResolvedValue({ id: 'media-123' });

      await uploadController.requestPresignedUpload(req, res);

      expect(storageServiceMock.forceLocalFallback).toHaveBeenCalled();
      expect(fallbackProviderMock.generateUploadUrl).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(201);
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

    it('should return 409 if status is not PENDING', async () => {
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
      });

      await uploadController.confirmUpload(req, res);
      expect(res.status).toHaveBeenCalledWith(409);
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
        presignedExp: new Date(Date.now() - 10000), // expired
      });

      await uploadController.confirmUpload(req, res);
      expect(prismaMock.mediaAsset.update).toHaveBeenCalledWith({
        where: { id: '12345678-1234-1234-1234-123456789012' },
        data: { status: 'FAILED' },
      });
      expect(res.status).toHaveBeenCalledWith(410);
    });

    it('should return 400 if local upload but file does not exist in storage', async () => {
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
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'File not found in storage. Upload may have failed.',
        }),
      );
    });

    it('should confirm upload, retrieve file URL, and update DB to UPLOADED', async () => {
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
      storageProviderMock.getFileUrl.mockResolvedValue('http://media-service/file/some-key');
      prismaMock.mediaAsset.update.mockResolvedValue({ id: '12345678-1234-1234-1234-123456789012', status: 'UPLOADED' });

      await uploadController.confirmUpload(req, res);
      expect(prismaMock.mediaAsset.update).toHaveBeenCalledWith({
        where: { id: '12345678-1234-1234-1234-123456789012' },
        data: {
          status: 'UPLOADED',
          url: 'http://media-service/file/some-key',
          presignedUrl: null,
          presignedExp: null,
        },
      });
      expect(res.status).toHaveBeenCalledWith(200);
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
  });
});
