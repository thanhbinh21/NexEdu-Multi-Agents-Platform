import { describe, expect, it, vi } from 'vitest';
import { CreatorPracticeSubmissionController } from './creator-practice-submission.controller.js';

function createResponse() {
  const response: any = { status: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  response.json.mockReturnValue(response);
  return response;
}

describe('CreatorPracticeSubmissionController', () => {
  it('allows any active enrolled account role to submit; enrollment owns learner access', async () => {
    const service = {
      submit: vi.fn().mockResolvedValue({
        replayed: false,
        submission: { id: 'submission-1', status: 'SUBMITTED' },
      }),
    };
    const controller = new CreatorPracticeSubmissionController(service as never);
    const response = createResponse();
    const request = {
      headers: { 'x-trace-id': 'creator-learner-test', 'x-idempotency-key': 'request-00000001' },
      params: { courseId: 'content-1', practiceKey: 'practice:sort' },
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      body: { courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1', textContent: 'My answer.' },
    } as any;

    await controller.submit(request, response);

    expect(service.submit).toHaveBeenCalledWith(expect.objectContaining({ actorId: 'creator-1', courseId: 'content-1' }));
    expect(response.status).toHaveBeenCalledWith(201);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, code: 201 }));
  });

  it('does not let an Admin use the Creator-only review queue', async () => {
    const service = { listCreatorQueue: vi.fn() };
    const controller = new CreatorPracticeSubmissionController(service as never);
    const response = createResponse();
    const request = {
      headers: { 'x-trace-id': 'admin-queue-test' },
      params: {},
      query: {},
      user: { userId: 'admin-1', userRole: 'ADMIN' },
    } as any;

    await controller.listQueue(request, response);

    expect(service.listCreatorQueue).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(403);
  });
});
