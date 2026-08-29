import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FoundationController } from '../../src/foundation/foundation.controller.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = vi.fn((code: number) => {
    result.statusCode = code;
    return result;
  });
  result.json = vi.fn((body: unknown) => {
    result.body = body;
    return body;
  });
  return result;
}

function request(body: unknown, role = 'INSTRUCTOR') {
  return {
    headers: { 'x-trace-id': 'trace-course-foundation' },
    params: { courseId: '11111111-1111-4111-8111-111111111111' },
    query: {},
    body,
    method: 'POST',
    url: '/api/learning-paths',
    user: { userId: 'instructor-1', userRole: role },
  } as any;
}

describe('Course foundation controller', () => {
  let prisma: any;
  let controller: FoundationController;

  beforeEach(() => {
    prisma = {
      course: { findMany: vi.fn(), findUnique: vi.fn() },
      skill: { findMany: vi.fn(), findUnique: vi.fn() },
      learningPath: { create: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
      courseSkill: { upsert: vi.fn() },
      contentFreshnessRecord: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    };
    controller = new FoundationController(prisma);
  });

  it('rejects a path that references a skill absent from the controlled taxonomy', async () => {
    prisma.course.findMany.mockResolvedValue([
      { id: '11111111-1111-4111-8111-111111111111', instructorId: 'instructor-1' },
    ]);
    prisma.skill.findMany.mockResolvedValue([]);
    const res = response();

    await controller.createPath(request({
      key: 'FOUNDATION_TEST',
      goalId: 'FOUNDATION',
      title: 'Foundation test path',
      status: 'DRAFT',
      items: [{
        courseId: '11111111-1111-4111-8111-111111111111',
        order: 0,
        skillKeys: ['unknown.skill'],
        prerequisiteKeys: [],
        outcomes: ['Build a working page'],
        evidenceMapping: ['PRACTICAL_TASK'],
      }],
    }), res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 400 });
    expect(prisma.learningPath.create).not.toHaveBeenCalled();
  });

  it('keeps goal and topic filters on the curated-path read contract', async () => {
    const res = response();
    const req = request(null);
    req.method = 'GET';
    req.url = '/api/learning-paths';
    req.query = { goalId: 'INTERVIEW', topicKey: 'technical-interview' };

    await controller.listPaths(req, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.learningPath.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: 'PUBLISHED', goalId: 'INTERVIEW', topicKey: 'technical-interview' },
    }));
  });
});
