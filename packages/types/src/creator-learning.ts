export type CreatorLearnerStatus = 'IN_PROGRESS' | 'STALLED' | 'COMPLETED';
export type CreatorLearnerLessonStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type CreatorLearnerPathContentStatus = CreatorLearnerLessonStatus | 'STALLED' | 'UNAVAILABLE';
export type CreatorLearningReminderOutcome = 'SENT' | 'OPTED_OUT' | 'COOLDOWN';

export interface CreatorLearnerSummaryDto {
  learnerId: string;
  displayName: string;
  email?: string;
  avatarUrl: string | null;
  enrolledPathCount: number;
  completedPathCount: number;
  averagePathCompletionPercent: number | null;
  lastActivityAt: string | null;
  status: CreatorLearnerStatus;
}

export interface CreatorLearnerPathContentDto {
  contentId: string;
  title: string;
  courseVersionId: string | null;
  progressPercent: number | null;
  completedLessonCount: number | null;
  totalLessonCount: number | null;
  status: CreatorLearnerPathContentStatus;
  lastActivityAt: string | null;
  lessons: CreatorLearnerLessonDto[];
}

export interface CreatorLearnerPathDto {
  pathId: string;
  pathRevision: number;
  pathTitle: string;
  enrolledAt: string;
  lastActivityAt: string | null;
  progressPercent: number | null;
  completedContentCount: number;
  totalContentCount: number;
  status: CreatorLearnerStatus;
  contents: CreatorLearnerPathContentDto[];
}

export interface CreatorLearnerLessonDto {
  lessonId: string;
  title: string;
  position: number;
  status: CreatorLearnerLessonStatus;
  progressSeconds: number;
  completedAt: string | null;
}

export interface CreatorLearnerDetailDto {
  learner: {
    learnerId: string;
    displayName: string;
    email?: string;
    avatarUrl: string | null;
  };
  paths: CreatorLearnerPathDto[];
}

export interface CreatorLearnerListDto {
  learners: CreatorLearnerSummaryDto[];
  summary?: {
    inProgressLearners: number;
    averageCompletionPercent: number | null;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreatorLearningReminderRequestDto {
  /** Content ID within the selected Creator Path. */
  courseId: string;
  title: string;
  body: string;
}

export interface CreatorLearningReminderResultDto {
  outcome: CreatorLearningReminderOutcome;
}
