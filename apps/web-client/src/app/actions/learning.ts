'use server';

import { revalidatePath } from 'next/cache';
import type {
  CreatorContentSnapshot,
  CreatorContentLearningAnalyticsDto,
  CreatorLearnerDetailDto,
  CreatorLearnerListDto,
  CreatorLearnerStatus,
  CreatorLearningReminderRequestDto,
  CreatorLearningReminderResultDto,
  CreatorPathLearningAnalyticsDto,
  LearnerActivityFeedDto,
  CourseSupportPromise,
} from '@lms/types';
import { callApi, readRequestAccountId, type ApiResponse } from '@/lib/server/api-client';
import type { MediaDeliveryPayload } from '@/lib/learning/lesson-media-delivery';

const LEARNING_PREFIX = process.env.LEARNING_PREFIX || process.env.NEXT_PUBLIC_LEARNING_PREFIX || '/learning';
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
  creatorContentDocument?: import('@lms/types').CreatorContentLearningDocument | null;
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
  completionRule: { type: 'WATCH_THRESHOLD' | 'ACKNOWLEDGE'; thresholdPercent?: number };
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
    creatorResourceKind?: 'COURSE' | 'SKILL' | 'CONTENT';
    courseVersionId?: string;
    courseVersionNumber?: number;
    effectiveQaEnabled?: boolean;
    completionPolicy?: { schemaVersion?: number; certificateEligible?: boolean; requiredLessonKeys: string[]; requiredAssessmentKeys: string[]; minPassScore?: number; supportPromise?: CourseSupportPromise | null };
    creatorContent?: CreatorContentSnapshot | null;
    creatorContentDocument?: import('@lms/types').CreatorContentLearningDocument | null;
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
  contentKind?: string;
  sourceLanguage?: string | null;
  id: string;
  lessonVersionId: string | null;
  language: string;
  fullText: string;
  segments: Array<{ start: number; end: number; text: string }> | null;
}

export interface MyCourseSummary {
  id: string;
  title: string | null;
  slug: string | null;
  thumbnail: string | null;
  totalLessons: number | null;
  totalDuration: number | null;
  level: string | null;
  instructorId: string | null;
  creatorResourceKind?: 'COURSE' | 'SKILL' | 'CONTENT';
  enrolledAt: string;
  enrollmentType: 'FREE' | 'PAID';
  progressPercent: number | null;
  completedLessons: number | null;
  totalWatchedSeconds: number;
  lastLessonId: string | null;
  primaryLessonId?: string | null;
  lastAccessedAt: string;
  courseVersionId?: string | null;
  completionOutcome?: 'COMPLETED' | 'IN_PROGRESS' | 'INELIGIBLE' | 'REVOKED';
  courseAvailability?: 'AVAILABLE' | 'UNAVAILABLE';
  curriculumAvailability?: 'AVAILABLE' | 'UNAVAILABLE';
  accessStatus?: 'ACTIVE' | 'REVOKED' | 'UNAVAILABLE';
  missingRequirements?: unknown[];
}

export interface MyCertificateSummary {
  id: string;
  certificateNumber: string;
  certificateType: 'COURSE' | 'CREATOR_PATH';
  status: 'ISSUED' | 'REVOKED' | 'SUPERSEDED';
  revokedAt?: string | null;
  issuedAt: string;
  completedAt: string;
  courseId?: string | null;
  courseVersionId?: string | null;
  creatorPathId?: string | null;
  creatorPathRevision?: number | null;
  creatorPathSlug?: string | null;
  creatorPathThumbnailUrl?: string | null;
  authorName?: string | null;
  courseTitle?: string | null;
  recipientName?: string | null;
  template: {
    id: string;
    name: string;
    previewUrl: string | null;
  } | null;
  course: {
    id: string;
    title?: string;
    slug?: string;
    thumbnail?: string | null;
    level?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | string;
  };
}

export interface PracticalReviewQueueItemDto {
  id: string;
  taskId: string;
  userId: string;
  attemptNumber: number;
  status: string;
  textContent: string | null;
  linkUrl: string | null;
  fileUrl: string | null;
  score: number | null;
  taskDefinitionVersion?: string;
  rubricVersion?: string;
  rubricSnapshot?: unknown;
  skillKeysSnapshot?: unknown;
  submittedAt: string;
  task: {
    title: string;
    skillKeys: string[];
    rubric: Array<{ key: string; label: string; skillKey?: string; weight?: number; description: string }>;
  };
  reviews: Array<{ id?: string; reviewerId: string; score: number; reviewVersion?: number; status?: string; rubricResult: Record<string, { score: number; note?: string }> }>;
  reviewCount?: number;
  scoreSpread?: number;
  criterionSpread?: number;
}

export interface PracticalReviewResultDto {
  id: string;
  status: string;
  score: number | null;
  reviewCount: number;
  agreementReady: boolean;
  scoreSpread: number;
  criterionSpread: number;
  reviewVersion: number;
}

export async function enrollFreeAction(courseId: string, creatorPath?: { pathId: string; courseVersionId: string }) {
  return callApi<unknown>(
    `${LEARNING_API_PREFIX}/courses/${courseId}/enroll`,
    {
      method: 'POST',
      ...(creatorPath ? {
        body: JSON.stringify({ creatorPathId: creatorPath.pathId, expectedCourseVersionId: creatorPath.courseVersionId }),
      } : {}),
    },
    true,
  );
}

export async function getEnrollmentStatusAction(courseId: string) {
  return callApi<{ status: 'NOT_ENROLLED' | 'ACTIVE' | 'REVOKED'; enrolled: boolean; courseVersionId: string | null }>(
    `${LEARNING_API_PREFIX}/courses/${courseId}/enrollment-status`,
    { method: 'GET' },
    true,
  );
}

export async function getLearnDataAction(courseId: string, creatorPathId?: string, creatorPathRevision?: number) {
  const query = new URLSearchParams();
  if (creatorPathId) query.set('creatorPathId', creatorPathId);
  if (creatorPathRevision !== undefined) query.set('creatorPathRevision', String(creatorPathRevision));
  return callApi<LearnDataDto>(
    `${LEARNING_API_PREFIX}/learn/${courseId}${query.size ? `?${query.toString()}` : ''}`,
    { method: 'GET' },
    true,
  );
}

export async function updateCreatorPracticeSelfCheckAction(input: {
  courseId: string;
  courseVersionId: string;
  lessonVersionId: string;
  practiceKey: string;
  selfChecked: boolean;
}) {
  return callApi<{ selfChecked: boolean; solutionViewed: boolean; updatedAt: string }>(
    `${LEARNING_API_PREFIX}/learn/${encodeURIComponent(input.courseId)}/practices/${encodeURIComponent(input.practiceKey)}/self-check`,
    { method: 'PUT', body: JSON.stringify({ courseVersionId: input.courseVersionId, lessonVersionId: input.lessonVersionId, selfChecked: input.selfChecked }) },
    true,
  );
}

export async function getCreatorPracticeSolutionAction(input: {
  courseId: string;
  courseVersionId: string;
  lessonVersionId: string;
  practiceKey: string;
}) {
  const query = new URLSearchParams({ courseVersionId: input.courseVersionId, lessonVersionId: input.lessonVersionId });
  return callApi<{ solution: string }>(
    `${LEARNING_API_PREFIX}/learn/${encodeURIComponent(input.courseId)}/practices/${encodeURIComponent(input.practiceKey)}/solution?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function registerFreeCreatorPathAction(pathId: string, requestKey: string): Promise<ApiResponse<LearnerCreatorPathManifestDto>> {
  const expectedUserId = (await readRequestAccountId()) ?? undefined;
  const registration = await callApi<Record<string, unknown>>(
    `${LEARNING_API_PREFIX}/creator-paths/${encodeURIComponent(pathId)}/register`,
    { method: 'POST', body: JSON.stringify({ requestKey }) },
    true,
    undefined,
    expectedUserId,
  );

  if (!registration.success) {
    return registration as unknown as ApiResponse<LearnerCreatorPathManifestDto>;
  }

  const pathRevision = registration.data?.pathRevision;
  if (typeof pathRevision !== 'number' || !Number.isSafeInteger(pathRevision) || pathRevision < 0) {
    return {
      success: false,
      code: 502,
      message: 'Không thể xác nhận việc ghi danh. Hãy tải lại lộ trình rồi thử lại.',
      data: null,
      trace_id: registration.trace_id,
    };
  }

  const manifest = await getLearnerCreatorPathManifestAction(pathId, pathRevision, expectedUserId);
  if (!manifest.success) return manifest;
  if (!manifest.data || manifest.data.pathId !== pathId || manifest.data.pathRevision !== pathRevision) {
    return {
      success: false,
      code: 502,
      message: 'Không thể xác nhận việc ghi danh. Hãy tải lại lộ trình rồi thử lại.',
      data: null,
      trace_id: manifest.trace_id,
    };
  }

  return manifest;
}

export interface CreatorPathTrialDto {
  pathId: string;
  pathRevision: number;
  pathFingerprint: string;
  accessType: 'TRIAL';
  trialContentId: string;
  trialCourseVersionId: string;
  entries: Array<Record<string, unknown>>;
}

export async function registerCreatorPathTrialAction(pathId: string, requestKey: string): Promise<ApiResponse<CreatorPathTrialDto>> {
  const expectedUserId = (await readRequestAccountId()) ?? undefined;
  const result = await callApi<Record<string, unknown>>(
    `${LEARNING_API_PREFIX}/creator-paths/${encodeURIComponent(pathId)}/trial`,
    { method: 'POST', body: JSON.stringify({ requestKey }) },
    true,
    undefined,
    expectedUserId,
  );

  if (!result.success) return result as unknown as ApiResponse<CreatorPathTrialDto>;

  const data = result.data;
  const pathRevision = data?.pathRevision;
  const entries = Array.isArray(data?.entries) ? data.entries : null;
  const selectedEntry = entries?.find((item) => typeof item === 'object' && item !== null
    && !Array.isArray(item)
    && (item as Record<string, unknown>).contentId === data?.trialContentId
    && (item as Record<string, unknown>).learnedCourseVersionId === data?.trialCourseVersionId);
  if (data?.pathId !== pathId
    || typeof pathRevision !== 'number' || !Number.isSafeInteger(pathRevision) || pathRevision < 0
    || typeof data.pathFingerprint !== 'string' || !data.pathFingerprint
    || data.accessType !== 'TRIAL'
    || typeof data.trialContentId !== 'string' || !data.trialContentId
    || typeof data.trialCourseVersionId !== 'string' || !data.trialCourseVersionId
    || !entries || !selectedEntry) {
    return {
      success: false,
      code: 502,
      message: 'Không thể xác nhận nội dung học thử. Hãy tải lại lộ trình rồi thử lại.',
      data: null,
      trace_id: result.trace_id,
    };
  }

  return result as unknown as ApiResponse<CreatorPathTrialDto>;
}

export interface LearnerCreatorPathManifestDto {
  id: string;
  pathId: string;
  pathRevision: number;
  pathFingerprint: string;
  sourceOrderId: string | null;
  /** Older manifests omit this field and represent full Path registration. */
  accessType?: 'FULL_PATH' | 'TRIAL';
  pathTitle?: string;
  pathSlug?: string;
  thumbnailUrl?: string | null;
  description?: string | null;
  estimatedHours?: number | null;
  lastAccessedAt?: string | null;
  nextContentId?: string | null;
  manifest: Record<string, unknown>;
  learningMode: 'FREE' | 'SEQUENTIAL';
  contentOrder: string[];
  completedContentIds: string[];
  unlockedContentIds: string[];
  entitledContentIds?: string[];
  createdAt: string;
}

export async function getMyLearnerCreatorPathManifestsAction(expectedUserId?: string) {
  return callApi<LearnerCreatorPathManifestDto[]>(
    `${LEARNING_API_PREFIX}/creator-paths/my/manifests`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getLearnerCreatorPathManifestAction(pathId: string, pathRevision?: number, expectedUserId?: string) {
  return callApi<LearnerCreatorPathManifestDto>(
    `${LEARNING_API_PREFIX}/creator-paths/${encodeURIComponent(pathId)}/manifest${pathRevision === undefined ? '' : `?pathRevision=${pathRevision}`}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getCreatorContentAnalyticsAction(days: 7 | 30 | 90 = 30) {
  return callApi<CreatorContentLearningAnalyticsDto>(
    `${LEARNING_API_PREFIX}/creator/content-analytics?days=${days}`,
    { method: 'GET' },
    true,
  );
}

export async function getCreatorLearnersAction(input: {
  courseId?: string;
  pathIds?: string[];
  search?: string;
  status?: CreatorLearnerStatus;
  page?: number;
  limit?: number;
}) {
  const params = new URLSearchParams({ page: String(input.page ?? 1), limit: String(input.limit ?? 20) });
  if (input.courseId) params.set('courseId', input.courseId);
  if (input.pathIds?.length) params.set('pathIds', input.pathIds.join(','));
  if (input.search?.trim()) params.set('search', input.search.trim().slice(0, 120));
  if (input.status) params.set('status', input.status);
  return callApi<CreatorLearnerListDto>(
    `${LEARNING_API_PREFIX}/creator/learners?${params.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function getCreatorLearnerDetailAction(learnerId: string, courseId?: string, pathIds?: string[]) {
  const params = new URLSearchParams();
  if (courseId) params.set('courseId', courseId);
  if (pathIds?.length) params.set('pathIds', pathIds.join(','));
  const query = params.size ? `?${params.toString()}` : '';
  return callApi<CreatorLearnerDetailDto>(
    `${LEARNING_API_PREFIX}/creator/learners/${encodeURIComponent(learnerId)}${query}`,
    { method: 'GET' },
    true,
  );
}

export async function sendCreatorLearningReminderAction(
  learnerId: string,
  input: CreatorLearningReminderRequestDto,
  idempotencyKey: string,
) {
  return callApi<CreatorLearningReminderResultDto>(
    `${LEARNING_API_PREFIX}/creator/learners/${encodeURIComponent(learnerId)}/reminders`,
    { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify(input) },
    true,
  );
}

export async function getCreatorPathAnalyticsAction(days: 7 | 30 | 90 = 30) {
  return callApi<CreatorPathLearningAnalyticsDto>(
    `${LEARNING_API_PREFIX}/creator/path-analytics?days=${days}`,
    { method: 'GET' },
    true,
  );
}

export async function saveCreatorQuestionNoteAction(questionId: string, note: string) {
  const result = await callApi<{ questionId: string; note: string | null }>(
    `${LEARNING_API_PREFIX}/creator/questions/${encodeURIComponent(questionId)}/note`,
    { method: 'PUT', body: JSON.stringify({ note }) },
    true,
  );
  revalidatePath('/creator/studio/learning-analytics');
  return result;
}

export interface CompletionDecisionSummary {
  outcome: 'COMPLETED' | 'INELIGIBLE';
  missingRequirements: string[];
  evaluatedAt: string;
}

export interface CourseProgressResponse {
  lessons: LessonProgressDto[];
  completionDecision: CompletionDecisionSummary | null;
}

export async function getLearnerActivityAction(
  days: 7 | 30 | 90,
  limit: number,
  category: 'ALL' | 'CREATOR',
  expectedUserId?: string,
) {
  const params = new URLSearchParams({ days: String(days), limit: String(limit), category });
  return callApi<LearnerActivityFeedDto>(
    `${LEARNING_API_PREFIX}/learner-activity?${params.toString()}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getCourseProgressAction(courseId: string) {
  return callApi<CourseProgressResponse>(
    `${LEARNING_API_PREFIX}/courses/${courseId}/progress`,
    { method: 'GET' },
    true,
  );
}

export async function updateLessonProgressAction(
  lessonId: string,
  data: { lastPosition: number; courseId: string; mediaDurationSec?: number; creatorPathId?: string; creatorPathRevision?: number } | boolean,
  lastPosition = 0,
) {
  const payload = typeof data === 'boolean'
    ? { isCompleted: data, lastWatched: Math.max(0, Math.floor(lastPosition)) }
    : {
        lastWatched: Math.max(
          0,
          Math.floor(
            Number.isFinite(data.lastPosition)
              ? data.lastPosition
              : 0,
          ),
        ),
        ...(data.courseId ? { courseId: data.courseId } : {}),
        ...(data.creatorPathId ? { creatorPathId: data.creatorPathId } : {}),
        ...(data.creatorPathRevision !== undefined ? { creatorPathRevision: data.creatorPathRevision } : {}),
        ...(typeof data.mediaDurationSec === 'number' && Number.isFinite(data.mediaDurationSec) && data.mediaDurationSec > 0
          ? { mediaDurationSec: Math.floor(data.mediaDurationSec) }
          : {}),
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

export async function completeLessonAction(lessonId: string, courseId?: string, mediaDurationSec?: number, creatorPathId?: string, creatorPathRevision?: number) {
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
    {
      method: 'POST',
      body: JSON.stringify({
        courseId,
        acknowledged: true,
        ...(creatorPathId ? { creatorPathId } : {}),
        ...(creatorPathRevision !== undefined ? { creatorPathRevision } : {}),
        ...(typeof mediaDurationSec === 'number' && Number.isFinite(mediaDurationSec) && mediaDurationSec > 0
          ? { mediaDurationSec: Math.floor(mediaDurationSec) }
          : {}),
      }),
      signal: AbortSignal.timeout(45_000),
    },
    true,
  );
}

export async function getMyCoursesAction(expectedUserId?: string) {
  return callApi<MyCourseSummary[]>(
    `${LEARNING_API_PREFIX}/my-enrollments`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getMyCertificatesAction(expectedUserId?: string) {
  return callApi<MyCertificateSummary[]>(
    `${LEARNING_API_PREFIX}/certificates`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export interface CertificateDetail {
  authorName?: string | null;
  certificateNumber: string;
  certificateType: 'COURSE' | 'CREATOR_PATH';
  valid: boolean;
  status: 'ISSUED' | 'REVOKED' | 'SUPERSEDED';
  recipientName: string | null;
  issuedAt: string;
  completedAt: string;
  revokedAt: string | null;
  courseId: string | null;
  courseVersionId: string | null;
  creatorPathRevision: number | null;
  courseTitle: string | null;
}

export async function getPracticalReviewQueueAction(limit = 25) {
  return callApi<PracticalReviewQueueItemDto[]>(
    `${LEARNING_API_PREFIX}/instructor/practical-reviews/queue?limit=${Math.min(50, Math.max(1, Math.trunc(limit)))}`,
    { method: 'GET' },
    true,
  );
}

export async function reviewPracticalSubmissionAction(submissionId: string, input: { score: number; reviewNotes?: string; rubricResult: Record<string, { score: number; note?: string }> }) {
  return callApi<PracticalReviewResultDto>(
    `${LEARNING_API_PREFIX}/practical-submissions/${encodeURIComponent(submissionId)}/review`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}

export async function getMediaDeliveryAction(mediaAssetId: string) {
  return callApi<MediaDeliveryPayload & { mediaId: string; expiresAt: string | null }>(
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

export async function getLearnerTranscriptsAction(lessonId: string, lessonVersionId: string) {
  const query = new URLSearchParams({ lessonVersionId });
  return callApi<LearnerTranscriptDto[]>(
    `/course/api/lessons/${encodeURIComponent(lessonId)}/transcripts?${query.toString()}`,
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

// ─── Observation & Effort Instrumentation (18-A2, M17-03, M17-08) ─────────────

export interface ObservationHeartbeatInput {
  targetType: 'UNIT' | 'PRACTICAL_TASK' | 'RETRIEVAL' | 'PRACTICAL_REVIEW';
  targetId: string;
  activeSeconds: number;
  visible: boolean;
  interacted: boolean;
  clientTimestamp?: string;
  clientSessionId?: string;
  clientOperationId?: string;
}

export interface ObservationExposureInput {
  targetType: 'UNIT' | 'PRACTICAL_TASK' | 'RETRIEVAL';
  targetId: string;
  unitKey?: string;
  renderedAt?: string;
}

export async function recordHeartbeatAction(input: ObservationHeartbeatInput) {
  return callApi<{ recorded: boolean; reason?: string; eventId?: string; activeSeconds?: number }>(
    `${LEARNING_API_PREFIX}/observations/heartbeat`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function recordExposureAction(input: ObservationExposureInput) {
  return callApi<{ recorded: boolean; eventId?: string; targetType: string; targetId: string }>(
    `${LEARNING_API_PREFIX}/observations/exposure`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    true,
  );
}
