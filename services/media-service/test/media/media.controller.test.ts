import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaController } from '../../src/media/media.controller.js';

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

  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock = {
      mediaAsset: {
        findMany: vi.fn(),
        findUnique: vi.fn().mockResolvedValue({ status: 'UPLOADED' }),
        delete: vi.fn(),
      },
    };

    storageProviderMock = {
      deleteFile: vi.fn(),
    };

    storageServiceMock = {
      getProvider: vi.fn().mockReturnValue(storageProviderMock),
    };
    courseAuthorizationMock = { authorizeRead: vi.fn().mockResolvedValue({ allowed: true }) };

    mediaController = new MediaController(prismaMock, storageServiceMock, courseAuthorizationMock);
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

  describe('getLocalFile', () => {
    it('should send file if file exists', async () => {
      const req: any = { params: { storageKey: 'test/file.mp4' }, headers: {} };
      const sendFileMock = vi.fn();
      const res: any = {
        sendFile: sendFileMock,
        status: vi.fn(),
      };

      mockFs.access.mockResolvedValue(undefined); // File exists

      await mediaController.getLocalFile(req, res);
      expect(prismaMock.mediaAsset.findUnique).toHaveBeenCalledWith({
        where: { storageKey: 'test/file.mp4' },
        select: { id: true, type: true, status: true, uploaderId: true, courseId: true, accessClass: true },
      });
      expect(mockGetAbsolutePath).toHaveBeenCalledWith('test/file.mp4');
      expect(sendFileMock).toHaveBeenCalledWith('/mock/uploads/path/file.mp4');
    });

    it('should not serve a storage key without an uploaded media asset', async () => {
      const req: any = { params: { storageKey: '../private.txt' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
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
        { id: '2', filename: 'youtube.mp4', url: 'https://youtube.com/watch?v=123' },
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
      expect(storageProviderMock.deleteFile).toHaveBeenCalledWith('test-key');
      expect(prismaMock.mediaAsset.delete).toHaveBeenCalledWith({ where: { id: 'media-123' } });
      expect(res.status).toHaveBeenCalledWith(200);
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
      expect(prismaMock.mediaAsset.delete).toHaveBeenCalledWith({ where: { id: 'media-123' } });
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

      expect(storageProviderMock.deleteFile).toHaveBeenCalledWith('test-key');
      expect(prismaMock.mediaAsset.delete).toHaveBeenCalledWith({ where: { id: 'media-123' } });
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
