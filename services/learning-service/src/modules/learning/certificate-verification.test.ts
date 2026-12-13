import { describe, expect, it, vi } from 'vitest';
import { LearningController } from './learning.controller.js';
import { getCreatorPathsMetadataBatch, getCourseById } from '../../infrastructure/clients/course-client.js';
import { getUserDisplayName, getUsersBatch } from '../../infrastructure/clients/auth-client.js';

vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCreatorPathsMetadataBatch: vi.fn(),
  getCourseById: vi.fn(),
}));
vi.mock('../../infrastructure/clients/auth-client.js', () => ({ getUserDisplayName: vi.fn(), getUsersBatch: vi.fn() }));

it('lists only owned certificates with optional author and thumbnail while retaining the issued title', async () => {
  const findMany = vi.fn().mockResolvedValue([{ certificateType: 'CREATOR_PATH', creatorPathId: 'path', courseTitle: 'Issued title' }]);
  const controller = new LearningController({ certificate: { findMany },
    creatorPathEnrollmentManifest: { findMany: vi.fn().mockResolvedValue([]) } } as never, {} as never);
  vi.mocked(getCreatorPathsMetadataBatch).mockResolvedValue({ path: {
    creatorId: 'author', title: 'New title', thumbnailUrl: '/path.png', status: 'PUBLISHED',
  } } as never);
  vi.mocked(getUsersBatch).mockResolvedValue({ author: { name: 'Ngọc Anh' } } as never);
  const result = await controller.getMyCertificates({ headers: {}, user: { userId: 'learner' } } as never);
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'learner' } }));
  expect(result.data).toMatchObject([{ courseTitle: 'Issued title', authorName: 'Ngọc Anh', creatorPathThumbnailUrl: '/path.png' }]);
});

describe('public certificate recipient name', () => {
  it.each(['COURSE', 'CREATOR_PATH'])('adds the author to the default %s certificate without exposing internal IDs', async certificateType => {
    const cert = { certificateType, creatorPathId: certificateType === 'CREATOR_PATH' ? 'path' : null,
      courseId: certificateType === 'COURSE' ? 'course' : null, status: 'ISSUED', recipientName: 'An', courseTitle: 'Git' };
    vi.mocked(getCourseById).mockResolvedValue({ instructorId: 'teacher' } as never);
    vi.mocked(getCreatorPathsMetadataBatch).mockResolvedValue({ path: { creatorId: 'author', status: 'ARCHIVED' } } as never);
    vi.mocked(getUserDisplayName).mockResolvedValue('Ngọc Anh');
    const controller = new LearningController({ certificate: { findUnique: vi.fn().mockResolvedValue(cert) } } as never, {} as never);
    const result = await controller.verifyCertificate({ headers: {}, params: { certificateNumber: 'CERT' } } as never);
    expect(result).toMatchObject({ data: { authorName: 'Ngọc Anh', courseTitle: 'Git', recipientName: 'An', valid: true } });
    expect(getUserDisplayName).toHaveBeenLastCalledWith(certificateType === 'COURSE' ? 'teacher' : 'author', expect.any(AbortSignal));
    expect(result.data).not.toHaveProperty('creatorPathId');
  });

  it('preserves revoked status when the author is unavailable', async () => {
    vi.mocked(getCourseById).mockResolvedValue(null);
    const cert = { certificateType: 'COURSE', courseId: 'course', status: 'REVOKED' };
    const controller = new LearningController({ certificate: { findUnique: vi.fn().mockResolvedValue(cert) } } as never, {} as never);
    const result = await controller.verifyCertificate({ headers: {}, params: { certificateNumber: 'CERT' } } as never);
    expect(result).toMatchObject({ data: { valid: false, status: 'REVOKED', authorName: null } });
  });
  it.each(['Nguyễn Minh Duy', 'Đặng Thị Ngọc Ánh', 'An'])('preserves the full issued name: %s', async recipientName => {
    const findUnique = vi.fn().mockResolvedValue({ certificateNumber: 'CERT-2026-FULLNAME',
      recipientName, certificateType: 'CREATOR_PATH', status: 'ISSUED' });
    const controller = new LearningController({ certificate: { findUnique } } as never, {} as never);
    const result = await controller.verifyCertificate({ headers: {}, params: { certificateNumber: 'CERT-2026-FULLNAME' } } as never);
    expect(result).toMatchObject({ success: true, data: { recipientName, valid: true } });
    const selection = findUnique.mock.calls[0][0].select;
    expect(selection.recipientName).toBe(true);
    expect(selection.userId).toBeUndefined();
    expect(selection.email).toBeUndefined();
  });

  it('keeps an unknown certificate unavailable', async () => {
    const controller = new LearningController({ certificate: { findUnique: vi.fn().mockResolvedValue(null) } } as never, {} as never);
    expect(await controller.verifyCertificate({ headers: {}, params: { certificateNumber: 'unknown' } } as never))
      .toMatchObject({ success: false, code: 404, data: null });
  });
});
