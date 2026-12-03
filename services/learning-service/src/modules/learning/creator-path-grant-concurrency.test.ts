import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ version: vi.fn() }));
vi.mock('../../infrastructure/clients/course-client.js', async original => ({
  ...await original<typeof import('../../infrastructure/clients/course-client.js')>(),
  getCourseVersionById: mocks.version,
}));
import { LearningController } from './learning.controller.js';

describe('Creator Path grant bounded version reads', () => {
  it('registers 12 Contents within the existing dependency concurrency capacity', async () => {
    let active = 0, peak = 0;
    mocks.version.mockImplementation(async (id: string) => {
      active++; peak = Math.max(peak, active);
      const admitted = active <= 8;
      await new Promise(resolve => setTimeout(resolve, 1));
      active--;
      return admitted ? { id, courseId: id, status: 'PUBLISHED', creatorContentDocument: {
        title: 'Bài đọc HTTP', description: 'Kiểm tra quyền sở hữu khi nhận request.', priceVnd: 0,
        lesson: { stableLessonKey: `lesson:${id}`, title: 'HTTP', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Kiểm tra quyền trước khi cập nhật dữ liệu.' } },
        attachments: [], practice: [],
      } } : null;
    });
    const transaction = vi.fn().mockResolvedValue({ entries: [] });
    const controller = new LearningController({ creatorPathEnrollmentManifest: { findUnique: vi.fn().mockResolvedValue(null) }, $transaction: transaction } as never, {} as never);
    const entries = Array.from({ length: 12 }, (_, i) => ({ contentId: `content-${i}`, courseVersionId: `content-${i}`, lineId: `content-${i}` }));
    const result = await (controller as any).applyCreatorPathGrant({ requestKey: 'seed-request', contentOrder: entries.map(entry => entry.contentId) }, entries);
    expect(result.status).toBe(201);
    expect(peak).toBeLessThanOrEqual(8);
    expect(mocks.version).toHaveBeenCalledTimes(12);
    expect(transaction).toHaveBeenCalledOnce();
  });
});
