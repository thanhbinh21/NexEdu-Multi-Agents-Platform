'use server';

import { callApi, type ApiResponse } from '@/lib/api-client';

const LEARNING_PREFIX = process.env.NEXT_PUBLIC_LEARNING_PREFIX || '/learning';
const LEARNING_API_PREFIX = `${LEARNING_PREFIX}/api`;

// ─── Types ───────────────────────────────────────────────────────────────────

export interface LessonProgressDto {
  lessonId: string;
  lessonVersionId?: string;
  stableLessonKey?: string;
  isCompleted: boolean;
  lastWatched: number;
  revision?: number;
  updatedAt: string;
  source?: 'LEGACY' | 'VERSIONED_RESUME' | 'VERSIONED_EVIDENCE';
}

export interface LearnLessonDto {
  id: string;
  lessonVersionId?: string;
  stableLessonKey?: string;
  title: string;
  order: number;
  content: string | null;
  contentType: 'TEXT' | 'VIDEO' | 'YOUTUBE' | null;
  videoUrl: string | null;
  mediaAssetId?: string | null;
  sourceType: 'UPLOAD' | 'YOUTUBE';
  duration: number;
  isFree: boolean;
  isRequired?: boolean;
  completionRule?: { type: 'WATCH_THRESHOLD' | 'ACKNOWLEDGE'; thresholdPercent?: number };
  progress: LessonProgressDto | null;
}

export interface LearnChapterDto {
  id: string;
  title: string;
  order: number;
  lessons: LearnLessonDto[];
}

export interface LearnDataDto {
  course: {
    id: string;
    title: string;
    slug: string;
    thumbnail: string | null;
    totalLessons: number;
    totalDuration: number;
    level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
    instructorId: string;
    courseVersionId?: string;
    courseVersionNumber?: number;
    completionPolicy?: { requiredLessonKeys: string[]; requiredAssessmentKeys: string[]; minPassScore?: number };
  };
  enrolled: boolean;
  chapters: LearnChapterDto[];
  progressPercent: number;
  completedLessons: number;
  totalLessons: number;
  completionDecision: {
    outcome: 'COMPLETED' | 'INELIGIBLE';
    missingRequirements: string[];
    evaluatedAt: string;
  } | null;
}

export interface LearnerTranscriptDto {
  id: string;
  lessonVersionId: string | null;
  language: string;
  fullText: string;
  segments: Array<{ start: number; end: number; text: string }> | null;
}

export interface MyCourseSummary {
  id: string;
  title: string;
  slug: string;
  thumbnail: string | null;
  totalLessons: number;
  totalDuration: number;
  level: string;
  instructorId: string;
  enrolledAt: string;
  enrollmentType: 'FREE' | 'PAID';
  progressPercent: number;
  completedLessons: number;
  totalWatchedSeconds: number;
  lastLessonId: string | null;
  lastAccessedAt: string;
  courseVersionId?: string | null;
  completionOutcome?: 'COMPLETED' | 'IN_PROGRESS' | 'INELIGIBLE' | 'REVOKED';
  accessStatus?: 'ACTIVE' | 'REVOKED';
  missingRequirements?: unknown[];
}

export interface MyCertificateSummary {
  id: string;
  certificateNumber: string;
  status: 'ISSUED' | 'REVOKED' | 'SUPERSEDED';
  revokedAt?: string | null;
  issuedAt: string;
  completedAt: string;
  template: {
    id: string;
    name: string;
    previewUrl: string | null;
  } | null;
  course: {
    id: string;
    title: string;
    slug: string;
    level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  };
}

export interface GoalPlanDto {
  id: string;
  userId: string;
  goalId: 'FOUNDATION' | 'INTERVIEW' | 'TECHNOLOGY_UPDATE';
  timeframe: 'FLEXIBLE' | 'ONE_MONTH' | 'THREE_MONTHS';
  experience: 'BEGINNER' | 'SOME_EXPERIENCE' | 'WORKING_DEVELOPER';
  status: string;
  activatedAt: string;
  updatedAt: string;
}

export interface LearningPathDto {
  id: string;
  key: string;
  goalId: string;
  topicKey: string | null;
  title: string;
  description: string | null;
  version: number;
  items: Array<{
    id: string;
    order: number;
    purpose: string | null;
    skillKeys: string[];
    prerequisiteKeys: string[];
    outcomes: string[];
    evidenceMapping: string[];
    course: {
      id: string;
      title: string;
      slug: string;
      thumbnail: string | null;
      price: number;
      level: string;
      totalLessons: number;
      totalDuration: number;
      freshness: { status: string; technologyVersion: string | null; lastReviewedAt: string | null; changeNote: string | null } | null;
      skills: Array<{ key: string; relationType: string; level: string | null }>;
    };
  }>;
}

export interface PracticalTaskDto {
  id: string;
  courseId: string | null;
  pathItemId: string | null;
  goalId: string | null;
  title: string;
  brief: string;
  skillKeys: string[];
  rubric: Array<{ key: string; label: string; weight: number; description: string }>;
  estimatedMinutes: number;
  status: string;
  submissions?: Array<{ id: string; attemptNumber: number; status: string; score: number | null }>;
}

export interface SpacedReviewItemDto {
  id: string;
  skillKey: string;
  prompt: string;
  expectedAnswer: string | null;
  dueAt: string;
  repetitions: number;
}

// ─── Actions ─────────────────────────────────────────────────────────────────

export async function enrollFreeAction(courseId: string) {
  return callApi<unknown>(
    `${LEARNING_API_PREFIX}/courses/${courseId}/enroll`,
    { method: 'POST' },
    true,
  );
}

export async function getEnrollmentStatusAction(courseId: string) {
  return callApi<{ enrolled: boolean; enrollment: unknown }>(
    `${LEARNING_API_PREFIX}/courses/${courseId}/enrollment-status`,
    { method: 'GET' },
    true,
  );
}

export async function getLearnDataAction(courseId: string) {
  return callApi<LearnDataDto>(
    `${LEARNING_API_PREFIX}/learn/${courseId}`,
    { method: 'GET' },
    true,
  );
}

export async function getCourseProgressAction(courseId: string) {
  return callApi<LessonProgressDto[]>(
    `${LEARNING_API_PREFIX}/courses/${courseId}/progress`,
    { method: 'GET' },
    true,
  );
}

export async function updateLessonProgressAction(
  lessonId: string,
  data: { watchedDuration: number; lastPosition: number } | boolean,
  lastPosition = 0,
) {
  const payload = typeof data === 'boolean'
    ? { isCompleted: data, lastWatched: Math.max(0, Math.floor(lastPosition)) }
    : {
        lastWatched: Math.max(
          0,
          Math.floor(
            Number.isFinite(data.watchedDuration)
              ? data.watchedDuration
              : data.lastPosition,
          ),
        ),
      };

  return callApi<LessonProgressDto>(
    `${LEARNING_API_PREFIX}/lessons/${lessonId}/progress`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true,
  );
}

export async function completeLessonAction(lessonId: string, courseId?: string) {
  return callApi<LessonProgressDto & {
    courseCompleted: boolean;
    progressPercent: number;
    certificate: {
      id: string;
      certificateNumber: string;
      issuedAt: string;
      completedAt: string;
      template?: {
        id: string;
        name: string;
        previewUrl: string | null;
      } | null;
    } | null;
    certificates: Array<{
      id: string;
      certificateNumber: string;
      issuedAt: string;
      completedAt: string;
      template: {
        id: string;
        name: string;
        previewUrl: string | null;
      } | null;
    }>;
  }>(
    `${LEARNING_API_PREFIX}/lessons/${lessonId}/complete`,
    { method: 'POST', body: JSON.stringify({ courseId, acknowledged: true }) },
    true,
  );
}

export async function getMyCoursesAction() {
  return callApi<MyCourseSummary[]>(
    `${LEARNING_API_PREFIX}/my-enrollments`,
    { method: 'GET' },
    true,
  );
}

export async function getMyCertificatesAction() {
  return callApi<MyCertificateSummary[]>(
    `${LEARNING_API_PREFIX}/certificates`,
    { method: 'GET' },
    true,
  );
}

export interface CertificateDetail {
  certificateNumber: string;
  valid: boolean;
  status: 'ISSUED' | 'REVOKED' | 'SUPERSEDED';
  recipientName: string | null;
  issuedAt: string;
  completedAt: string;
  revokedAt: string | null;
  courseId: string;
  courseVersionId: string;
  courseTitle: string | null;
}

export async function getCurrentGoalPlanAction() {
  return callApi<GoalPlanDto | null>(
    `${LEARNING_API_PREFIX}/goal-plans/current`,
    { method: 'GET' },
    true,
  );
}

export async function saveGoalPlanAction(input: Pick<GoalPlanDto, 'goalId' | 'timeframe' | 'experience'>) {
  return callApi<GoalPlanDto>(
    `${LEARNING_API_PREFIX}/goal-plans`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}

export async function getNextRecommendationAction() {
  return callApi<{ action: string; reason: string; courseId?: string; taskId?: string; reviewItemId?: string; goalPlan?: GoalPlanDto | null }>(
    `${LEARNING_API_PREFIX}/recommendations/next`,
    { method: 'GET' },
    true,
  );
}

export async function getLearningPathsAction(goalId?: string, topicKey?: string) {
  const params = new URLSearchParams();
  if (goalId) params.set('goalId', goalId);
  if (topicKey) params.set('topicKey', topicKey);
  const query = params.toString() ? `?${params.toString()}` : '';
  return callApi<LearningPathDto[]>(
    `/course/api/learning-paths${query}`,
    { method: 'GET' },
    true,
  );
}

export async function getPracticalTasksAction(goalId?: string) {
  const query = goalId ? `?goalId=${encodeURIComponent(goalId)}` : '';
  return callApi<PracticalTaskDto[]>(
    `${LEARNING_API_PREFIX}/practical-tasks${query}`,
    { method: 'GET' },
    true,
  );
}

export async function submitPracticalTaskAction(taskId: string, input: { textContent?: string; linkUrl?: string }) {
  return callApi<unknown>(
    `${LEARNING_API_PREFIX}/practical-tasks/${encodeURIComponent(taskId)}/submissions`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}

export async function getSpacedReviewQueueAction() {
  return callApi<SpacedReviewItemDto[]>(
    `${LEARNING_API_PREFIX}/spaced-review/queue?limit=5`,
    { method: 'GET' },
    true,
  );
}

export async function answerSpacedReviewAction(itemId: string, isCorrect: boolean) {
  return callApi<SpacedReviewItemDto>(
    `${LEARNING_API_PREFIX}/spaced-review/${encodeURIComponent(itemId)}/review`,
    { method: 'POST', body: JSON.stringify({ isCorrect }) },
    true,
  );
}

export async function getMediaDeliveryAction(mediaAssetId: string) {
  return callApi<{ mediaId: string; deliveryUrl: string; expiresAt: string }>(
    `/media/api/media/${encodeURIComponent(mediaAssetId)}/delivery`,
    { method: 'GET' },
    true,
  );
}

export async function getLearnerTranscriptAction(lessonId: string, lessonVersionId: string) {
  const query = new URLSearchParams({ lessonVersionId });
  return callApi<LearnerTranscriptDto>(
    `/course/api/lessons/${encodeURIComponent(lessonId)}/transcript?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function getCertificateByIdAction(certificateNumber: string): Promise<ApiResponse<CertificateDetail | null>> {
  return callApi<CertificateDetail>(
    `/learning/public/certificates/${encodeURIComponent(certificateNumber)}/verify`,
    { method: 'GET' },
    false,
  );
}
