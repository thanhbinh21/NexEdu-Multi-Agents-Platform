import { describe, expect, it } from 'vitest';
import type { CreatorPracticeSubmissionQueueItemDto } from '@lms/types';
import {
  creatorPracticeQueueReducer,
  creatorPracticeSubmissionMatchesInput,
  creatorPracticeSubmissionReducer,
  getCreatorPracticeSubmissionIdempotencyKey,
  initialCreatorPracticeQueueState,
  initialCreatorPracticeSubmissionState,
} from './creator-practice-state';

function queueItem(id: string, status: CreatorPracticeSubmissionQueueItemDto['status'] = 'SUBMITTED'): CreatorPracticeSubmissionQueueItemDto {
  return {
    id,
    courseId: 'course-1',
    courseVersionId: 'course-version-1',
    lessonVersionId: 'lesson-version-1',
    practiceKey: 'practice-1',
    attemptNumber: 1,
    textContent: `Bài làm ${id}`,
    linkUrl: null,
    status,
    reviewNotes: null,
    submittedAt: '2026-12-05T10:00:00.000Z',
    reviewedAt: null,
    updatedAt: '2026-12-05T10:00:00.000Z',
    practiceTitle: 'Thực hành đầu tiên',
    prompt: 'Hoàn thành bài thực hành.',
    successCriteria: ['Có kết quả'],
    courseTitle: 'Khóa học thử nghiệm',
    learnerId: `learner-${id}`,
    learnerName: `Học viên ${id}`,
  };
}

describe('creator practice submission state', () => {
  it('retains the learner draft after an uncertain failure and locks it for same-payload retry', () => {
    const draft = creatorPracticeSubmissionReducer(initialCreatorPracticeSubmissionState, {
      type: 'fieldChanged', field: 'textContent', value: 'Bài làm cần được lưu',
    });
    const submitting = creatorPracticeSubmissionReducer(draft, { type: 'started' });
    const failed = creatorPracticeSubmissionReducer(submitting, {
      type: 'failed', message: 'Chưa xác nhận được việc gửi bài. Hãy thử lại cùng nội dung.',
    });

    expect(failed.draft.textContent).toBe('Bài làm cần được lưu');
    expect(failed.error).toContain('Hãy thử lại');
    expect(failed.retryLocked).toBe(true);
    expect(creatorPracticeSubmissionReducer(failed, {
      type: 'fieldChanged', field: 'textContent', value: 'Nội dung khác',
    })).toBe(failed);
  });

  it('reuses the same idempotency key for an unchanged retry and only changes it after explicit recovery', () => {
    const payload = { courseVersionId: 'course-v1', lessonVersionId: 'lesson-v1', textContent: 'Bài làm' };
    const first = getCreatorPracticeSubmissionIdempotencyKey(null, payload, () => 'key-1');
    const retry = getCreatorPracticeSubmissionIdempotencyKey(first, payload, () => 'key-2');
    const recovered = getCreatorPracticeSubmissionIdempotencyKey(null, { ...payload, textContent: 'Bản làm mới' }, () => 'key-3');

    expect(retry).toBe(first);
    expect(recovered.key).toBe('key-3');
  });

  it('recognizes an exact normalized readback of the learner answer', () => {
    const input = { courseVersionId: 'course-v1', lessonVersionId: 'lesson-v1', textContent: 'Bài làm đã chuẩn hóa' };
    expect(creatorPracticeSubmissionMatchesInput(input, { textContent: 'Bài làm đã chuẩn hóa', linkUrl: null })).toBe(true);
  });

  it('does not claim another tab’s different answer as this submission', () => {
    const input = { courseVersionId: 'course-v1', lessonVersionId: 'lesson-v1', textContent: 'Bản làm B', linkUrl: 'https://example.test/b' };
    expect(creatorPracticeSubmissionMatchesInput(input, { textContent: 'Bản làm A', linkUrl: 'https://example.test/a' })).toBe(false);
  });
});

describe('creator practice review queue state', () => {
  it('keeps the current selection and unsaved notes when a delayed review resolves for another item', () => {
    const first = queueItem('submission-1');
    const second = queueItem('submission-2');
    let state = creatorPracticeQueueReducer(initialCreatorPracticeQueueState, {
      type: 'loaded', status: 'SUBMITTED', items: [first, second], append: false,
    });
    state = creatorPracticeQueueReducer(state, { type: 'notesChanged', submissionId: first.id, value: 'Đang xem xét bài đầu.' });
    state = creatorPracticeQueueReducer(state, { type: 'selected', submissionId: second.id });
    state = creatorPracticeQueueReducer(state, { type: 'notesChanged', submissionId: second.id, value: 'Góp ý chưa lưu của bài hai.' });

    state = creatorPracticeQueueReducer(state, {
      type: 'reviewed', item: { ...first, status: 'NEEDS_REVISION', reviewNotes: 'Bổ sung kết quả.', reviewedAt: '2026-12-05T11:00:00.000Z', updatedAt: '2026-12-05T11:00:00.000Z' },
    });

    expect(state.items.map((item) => item.id)).toEqual([second.id]);
    expect(state.selectedId).toBe(second.id);
    expect(state.reviewNotesBySubmissionId[second.id]).toBe('Góp ý chưa lưu của bài hai.');
  });

  it('preserves pending notes when a queue reload fails', () => {
    const item = queueItem('submission-1');
    let state = creatorPracticeQueueReducer(initialCreatorPracticeQueueState, {
      type: 'loaded', status: 'SUBMITTED', items: [item], append: false,
    });
    state = creatorPracticeQueueReducer(state, { type: 'notesChanged', submissionId: item.id, value: 'Góp ý đang soạn.' });
    const afterFailedReload = creatorPracticeQueueReducer(state, { type: 'loadFailed' });

    expect(afterFailedReload.items).toEqual(state.items);
    expect(afterFailedReload.selectedId).toBe(item.id);
    expect(afterFailedReload.reviewNotesBySubmissionId[item.id]).toBe('Góp ý đang soạn.');
    expect(afterFailedReload.loadError).toBe(true);
  });
});

