import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UnprocessableEntityException } from '@nestjs/common';

vi.mock('@lms/cache', () => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));
const { CourseController } = await import('../../src/course/course.controller.js');

const promise = {
  outcomes: ['Explain retry safety'], targetLearners: ['Backend developers'], prerequisites: [],
  workload: '20 minutes', language: 'en', completionSummary: 'Complete required activities',
};

function response() {
  const res: any = { statusCode: 0, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  return res;
}

describe('Course publish command', () => {
  let prisma: any;
  let publisher: any;
  let controller: InstanceType<typeof CourseController>;
  beforeEach(() => {
    prisma = {
      course: { findUnique: vi.fn().mockResolvedValue({ id: 'course-1', instructorId: 'owner-1', thumbnail: 'cover.jpg', price: 0 }) },
      lesson: { count: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0), findMany: vi.fn() },
      $transaction: vi.fn((queries) => Promise.all(queries)),
    };
    publisher = { publish: vi.fn() };
    controller = new CourseController(prisma, publisher);
  });

  function request() {
    return { headers: { 'x-trace-id': 'trace-publish' }, params: { id: 'course-1' },
      user: { userId: 'owner-1', userRole: 'ADMIN' }, body: { promise }, query: {}, method: 'POST', url: '' };
  }

  it.each([null, '', ' \n\t', '\u00a0'])('rejects empty article %j at the command boundary', async (content) => {
    prisma.lesson.findMany.mockResolvedValue([{ title: 'Empty article', content }]);
    const res = response();
    await controller.publishCourse(request(), res);
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 400, data: null, trace_id: 'trace-publish' });
    expect(res.body.message).toContain('Empty article');
    expect(publisher.publish).not.toHaveBeenCalled();
  });

  it('preserves readiness errors from the publisher instead of returning 500', async () => {
    prisma.lesson.findMany.mockResolvedValue([{ title: 'Article', content: 'Useful text' }]);
    publisher.publish.mockRejectedValue(new UnprocessableEntityException('Approved transcript required'));
    const res = response();
    await controller.publishCourse(request(), res);
    expect(res.statusCode).toBe(422);
    expect(res.body).toEqual({ success: false, code: 422, message: 'Approved transcript required', data: null, trace_id: 'trace-publish' });
  });
});
