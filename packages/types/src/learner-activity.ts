export type LearnerActivityEventType =
  | 'LESSON_STARTED'
  | 'LESSON_COMPLETED'
  | 'ROADMAP_CHECKPOINT'
  | 'COURSE_COMPLETED'
  | 'CREATOR_CONTENT_STARTED'
  | 'CREATOR_CONTENT_COMPLETED'
  | 'CREATOR_PATH_CONTENT_STARTED';

export type LearnerActivityCategory = 'CREATOR' | 'LEARNING' | 'ROADMAP';

export interface LearnerActivityEventDto {
  id: string;
  type: LearnerActivityEventType;
  category: LearnerActivityCategory;
  occurredAt: string;
  label: string;
  title: string;
  detail: string | null;
  href: string;
}

export interface LearnerActivityFeedDto {
  days: 7 | 30 | 90;
  events: LearnerActivityEventDto[];
  total: number;
  hasMore: boolean;
  summary: {
    last7Days: number;
    last30Days: number;
  };
}
