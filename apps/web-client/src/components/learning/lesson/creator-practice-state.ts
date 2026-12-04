import type {
  CreatorPracticeSubmissionInput,
  CreatorPracticeSubmissionQueueItemDto,
  CreatorPracticeSubmissionReviewStatus,
  CreatorPracticeSubmissionStatus,
} from '@lms/types';

export interface CreatorPracticeSubmissionFormState {
  draft: { textContent: string; linkUrl: string };
  isSubmitting: boolean;
  retryLocked: boolean;
  error: string | null;
  success: string | null;
}

export const initialCreatorPracticeSubmissionState: CreatorPracticeSubmissionFormState = {
  draft: { textContent: '', linkUrl: '' },
  isSubmitting: false,
  retryLocked: false,
  error: null,
  success: null,
};

export type CreatorPracticeSubmissionFormAction =
  | { type: 'fieldChanged'; field: keyof CreatorPracticeSubmissionFormState['draft']; value: string }
  | { type: 'started' }
  | { type: 'failed'; message: string }
  | { type: 'succeeded'; message: string }
  | { type: 'recover' };

export function creatorPracticeSubmissionReducer(
  state: CreatorPracticeSubmissionFormState,
  action: CreatorPracticeSubmissionFormAction,
): CreatorPracticeSubmissionFormState {
  switch (action.type) {
    case 'fieldChanged':
      if (state.isSubmitting || state.retryLocked) return state;
      return { ...state, draft: { ...state.draft, [action.field]: action.value }, error: null, success: null };
    case 'started':
      return { ...state, isSubmitting: true, error: null, success: null };
    case 'failed':
      return { ...state, isSubmitting: false, retryLocked: true, error: action.message, success: null };
    case 'succeeded':
      return { ...initialCreatorPracticeSubmissionState, success: action.message };
    case 'recover':
      return { ...state, retryLocked: false, error: null, success: null };
  }
}

export interface CreatorPracticeSubmissionIdempotencyKey {
  fingerprint: string;
  key: string;
}

export function creatorPracticeSubmissionFingerprint(input: CreatorPracticeSubmissionInput) {
  return JSON.stringify([
    input.courseVersionId,
    input.lessonVersionId,
    input.textContent ?? '',
    input.linkUrl ?? '',
  ]);
}

export function creatorPracticeSubmissionMatchesInput(
  input: CreatorPracticeSubmissionInput,
  readback: { textContent: string | null; linkUrl: string | null },
) {
  return (input.textContent ?? null) === readback.textContent
    && (input.linkUrl ?? null) === readback.linkUrl;
}

export function getCreatorPracticeSubmissionIdempotencyKey(
  current: CreatorPracticeSubmissionIdempotencyKey | null,
  input: CreatorPracticeSubmissionInput,
  createKey: () => string,
): CreatorPracticeSubmissionIdempotencyKey {
  const fingerprint = creatorPracticeSubmissionFingerprint(input);

  if (current) {
    if (current.fingerprint !== fingerprint) {
      throw new Error('Recover the previous submission before changing its content.');
    }
    return current;
  }

  return { fingerprint, key: createKey() };
}

export interface CreatorPracticeQueueState {
  status: CreatorPracticeSubmissionStatus;
  items: CreatorPracticeSubmissionQueueItemDto[];
  selectedId: string | null;
  reviewNotesBySubmissionId: Record<string, string>;
  loadError: boolean;
}

export const initialCreatorPracticeQueueState: CreatorPracticeQueueState = {
  status: 'SUBMITTED',
  items: [],
  selectedId: null,
  reviewNotesBySubmissionId: {},
  loadError: false,
};

export type CreatorPracticeQueueAction =
  | { type: 'loaded'; status: CreatorPracticeSubmissionStatus; items: CreatorPracticeSubmissionQueueItemDto[]; append: boolean }
  | { type: 'loadFailed' }
  | { type: 'selected'; submissionId: string }
  | { type: 'notesChanged'; submissionId: string; value: string }
  | { type: 'reviewed'; item: CreatorPracticeSubmissionQueueItemDto };

export function creatorPracticeQueueReducer(
  state: CreatorPracticeQueueState,
  action: CreatorPracticeQueueAction,
): CreatorPracticeQueueState {
  switch (action.type) {
    case 'loaded': {
      const append = action.append && action.status === state.status;
      const items = append
        ? [...state.items, ...action.items.filter((item) => !state.items.some((existing) => existing.id === item.id))]
        : action.items;
      const selectedId = state.selectedId && items.some((item) => item.id === state.selectedId)
        ? state.selectedId
        : items[0]?.id ?? null;
      return { ...state, status: action.status, items, selectedId, loadError: false };
    }
    case 'loadFailed':
      return { ...state, loadError: true };
    case 'selected':
      return state.items.some((item) => item.id === action.submissionId)
        ? { ...state, selectedId: action.submissionId }
        : state;
    case 'notesChanged':
      return {
        ...state,
        reviewNotesBySubmissionId: { ...state.reviewNotesBySubmissionId, [action.submissionId]: action.value },
      };
    case 'reviewed': {
      const matchesFilter = action.item.status === state.status;
      const items = matchesFilter
        ? state.items.map((item) => item.id === action.item.id ? action.item : item)
        : state.items.filter((item) => item.id !== action.item.id);
      const selectedId = state.selectedId && items.some((item) => item.id === state.selectedId)
        ? state.selectedId
        : items[0]?.id ?? null;
      const reviewNotesBySubmissionId = { ...state.reviewNotesBySubmissionId };
      delete reviewNotesBySubmissionId[action.item.id];
      return { ...state, items, selectedId, reviewNotesBySubmissionId };
    }
  }
}

export function creatorPracticeReviewStatusLabel(status: CreatorPracticeSubmissionReviewStatus): string {
  return status === 'PASSED' ? 'Đạt' : 'Cần làm lại';
}
