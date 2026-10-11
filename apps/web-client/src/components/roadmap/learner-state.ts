import type { ApiResponse, RoadmapProgressUpdate, RoadmapProgressView } from '@lms/types';

export type LearnerPhase = 'loading' | 'guest' | 'ready' | 'error';
export type RoadmapProgressEdit = Omit<RoadmapProgressUpdate, 'expectedRevision'>;

export interface LearnerState {
  roadmapId: string;
  actorId: string | null;
  progress: RoadmapProgressView | null;
  phase: LearnerPhase;
  busy: boolean;
  message: string;
  pendingEdit: RoadmapProgressEdit | null;
  conflict: boolean;
  dirty: boolean;
  requestVersion: number;
}

export interface LearnerReadResult {
  roadmapId: string;
  actorId: string | null;
  requestVersion: number;
  result: ApiResponse<RoadmapProgressView>;
}

export function applyReadResult(state: LearnerState, read: LearnerReadResult): LearnerState {
  if (read.roadmapId !== state.roadmapId || read.actorId !== state.actorId || read.requestVersion !== state.requestVersion) return state;
  if (!read.result.success || !read.result.data) {
    return { ...state, phase: 'error', message: 'Không tải được tiến độ. Kiểm tra kết nối rồi thử lại.' };
  }
  return { ...state, progress: read.result.data, phase: 'ready', message: '' };
}

export function preservePendingEdit<T extends LearnerState>(state: T, result: ApiResponse<RoadmapProgressView>): T {
  return {
    ...state,
    busy: false,
    pendingEdit: state.pendingEdit,
    conflict: result.code === 409 || state.conflict,
    message: result.code === 409
      ? 'Tiến độ đã thay đổi ở nơi khác. Tải bản mới nhất rồi thử áp dụng lại thay đổi.'
      : 'Lưu chưa thành công. Thay đổi vẫn được giữ để thử lại.',
  };
}

export function withLatestRevision(edit: RoadmapProgressEdit, revision: number): RoadmapProgressUpdate {
  return { ...edit, expectedRevision: revision };
}

export function retryUpdateFromLatest(edit: RoadmapProgressEdit, latest: ApiResponse<RoadmapProgressView>): RoadmapProgressUpdate | null {
  if (!latest.success || !latest.data) return null;
  return withLatestRevision(edit, latest.data.revision);
}

export function resetLearnerState(roadmapId: string, actorId: string | null, requestVersion: number): LearnerState {
  return { roadmapId, actorId, progress: null, phase: actorId ? 'loading' : 'guest', busy: false, message: '', pendingEdit: null, conflict: false, dirty: false, requestVersion };
}
