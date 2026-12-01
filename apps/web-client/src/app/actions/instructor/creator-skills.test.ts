import { beforeEach, describe, expect, it, vi } from 'vitest';

const callApiMock = vi.hoisted(() => vi.fn());
const revalidatePathMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));
vi.mock('next/cache', () => ({ revalidatePath: revalidatePathMock, revalidateTag: vi.fn() }));

import { createCourseAction, importCreatorSkillIntoCourseAction } from './courses';

describe('Creator Skill actions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a Skill with an idempotency key, explicit resource kind, and chosen free or paid price', async () => {
    callApiMock.mockResolvedValueOnce({ success: true, message: 'created', data: { id: 'skill-1' } });

    await expect(createCourseAction(
      'TypeScript nâng cao', 'Phân tích kiểu và thiết kế API.', 'SKILL',
      '11111111-1111-4111-8111-111111111111', 99000,
    )).resolves.toMatchObject({ success: true, courseId: 'skill-1' });

    expect(callApiMock).toHaveBeenCalledWith('/course/api/courses', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        title: 'TypeScript nâng cao',
        description: 'Phân tích kiểu và thiết kế API.',
        creatorResourceKind: 'SKILL',
        idempotencyKey: '11111111-1111-4111-8111-111111111111',
        price: 99000,
      }),
    }), true);
  });

  it('creates flat Creator Content with the selected primary lesson format', async () => {
    callApiMock.mockResolvedValueOnce({ success: true, message: 'created', data: { id: 'content-1' } });

    await expect(createCourseAction(
      'HTTP basics', 'Learn the HTTP request lifecycle.', 'CONTENT',
      '33333333-3333-4333-8333-333333333333', 49000, 'ARTICLE',
    )).resolves.toMatchObject({ success: true, courseId: 'content-1' });

    expect(callApiMock).toHaveBeenCalledWith('/course/api/courses', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        title: 'HTTP basics',
        description: 'Learn the HTTP request lifecycle.',
        creatorResourceKind: 'CONTENT',
        idempotencyKey: '33333333-3333-4333-8333-333333333333',
        price: 49000,
        contentFormat: 'ARTICLE',
      }),
    }), true);
  });

  it('sends skill composition commands with revision and revalidates the Course workspace on success', async () => {
    callApiMock.mockResolvedValueOnce({ success: true, code: 200, message: 'imported', data: { courseId: 'course-1' } });
    const input = {
      commandId: '22222222-2222-4222-8222-222222222222', expectedRevision: 4,
      sourceSkillId: 'skill-1', sourceVersionId: 'skill-version-2', replaceExisting: true,
    };

    await expect(importCreatorSkillIntoCourseAction('course-1', input)).resolves.toMatchObject({ success: true });
    expect(callApiMock).toHaveBeenCalledWith('/course/api/instructor/courses/course-1/skill-imports', expect.objectContaining({
      method: 'POST', body: JSON.stringify(input),
    }), true);
    expect(revalidatePathMock).toHaveBeenCalledWith('/creator/studio/courses/course-1');
    expect(revalidatePathMock).toHaveBeenCalledWith('/creator/studio/courses');
    expect(revalidatePathMock).toHaveBeenCalledWith('/creator/studio/skills');
  });

  it('binds a private content update to both saved draft revisions', async () => {
    callApiMock.mockResolvedValueOnce({ success: false, code: 409, data: null });
    const input = {
      commandId: '22222222-2222-4222-8222-222222222222',
      expectedRevision: 4,
      sourceKind: 'CONTENT' as const,
      sourceContentId: 'content-1',
      expectedSourceRevision: 2,
      replaceExisting: true,
    };

    await expect(importCreatorSkillIntoCourseAction('course-1', input)).resolves.toMatchObject({ success: false, code: 409 });
    expect(callApiMock).toHaveBeenCalledWith('/course/api/instructor/courses/course-1/skill-imports', {
      method: 'POST', body: JSON.stringify(input),
    }, true);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});
