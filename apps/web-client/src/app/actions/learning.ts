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
  topicKey?: string | null;
  targetOutcome?: string | null;
  weeklyBudgetMinutes?: number | null;
  implementationObstacle?: string | null;
  implementationAction?: string | null;
  pathVersionId?: string | null;
  packVersionId?: string | null;
  requirementVersion?: string | null;
  requirementHash?: string | null;
  requirementSnapshot?: unknown;
  policyVersion?: string | null;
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
  rubric: Array<{ key: string; label: string; skillKey?: string; weight?: number; description: string }>;
  estimatedMinutes: number;
  status: string;
  definitionVersion?: string;
  rubricVersion?: string;
  submissions?: PracticalSubmissionDto[];
}

export interface KnowledgeStateProjectionDto {
  claimKey: string;
  description: string;
  achievement: 'UNOBSERVED' | 'BELOW' | 'ATTAINED';
  evidenceSufficiency: 'MISSING' | 'SUFFICIENT' | 'CONFLICT';
  freshness: 'CURRENT' | 'STALE' | 'UNKNOWN';
  state: 'UNKNOWN' | 'INSUFFICIENT' | 'DEMONSTRATED' | 'VERIFIED' | 'STALE' | 'CONFLICT';
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  evidenceRefs: string[];
  excludedEvidence: Array<{ id: string; reason: string }>;
  reasonCodes: string[];
  missingCriteria: string[];
  verified: boolean;
}

export interface KnowledgeStateDto {
  goalPlanId: string | null;
  status: 'READY' | 'NO_ACTIVE_GOAL' | 'NEEDS_PUBLISHED_PACK';
  packVersionId?: string | null;
  requirementVersion?: string | null;
  requirementHash?: string | null;
  policyVersion?: string;
  revision: string | null;
  projections: KnowledgeStateProjectionDto[];
  excludedEvidence?: Array<{ id: string; reason?: string }>;
}

export interface PracticalSubmissionDto {
  id: string;
  attemptNumber: number;
  status: string;
  score: number | null;
  taskDefinitionVersion?: string;
  rubricVersion?: string;
  reviewNotes?: string | null;
  rubricResult?: unknown;
  submittedAt?: string;
  reviewedAt?: string | null;
}

export interface SpacedReviewItemDto {
  id: string;
  skillKey: string;
  prompt: string;
  dueAt: string;
  repetitions: number;
  itemVersion?: string;
  schedulerVersion?: string;
  purpose?: 'PERSONAL' | 'TRAINING' | 'DELAYED_RECALL' | 'OUTCOME';
  lastCorrect?: boolean | null;
}

export interface SpacedReviewFeedbackDto {
  item: SpacedReviewItemDto;
  grading: {
    isCorrect: boolean;
    serverGraded: boolean;
    attemptType: 'TRAINING' | 'DELAYED_RECALL' | 'OUTCOME';
    graderVersion: string;
    schedulerVersion: string;
    nextDueAt: string | null;
    replayed: boolean;
  };
}

export interface LearningPathVersionDto {
  id: string;
  pathKey: string;
  version: number;
  goalId: string;
  topicKey: string | null;
  title: string;
  description: string | null;
  frameworkVersionId: string;
  frameworkVersion: number;
  items: Array<{
    id: string;
    courseId: string;
    courseVersionId: string | null;
    order: number;
    purpose: string | null;
    skillKeys: unknown;
    prerequisiteKeys: unknown;
    outcomes: unknown;
    evidenceMapping: unknown;
    estimatedMinutes: number;
    courseVersion: { id: string; courseId: string; versionNumber: number; status: string; title: string } | null;
  }>;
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

export interface SkillGapProjectionDto {
  skillKey: string;
  requiredLevel: number;
  observedLevel: number | null;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  gapStatus: 'UNKNOWN' | 'GAP' | 'READY' | 'EXCEEDS';
  evidenceRefs: string[];
  policyVersion: string;
  computedAt: string;
}

export interface LearnerPathSnapshotDto {
  id: string;
  pathVersionId: string;
  pathVersion: number;
  frameworkVersionId: string | null;
  snapshot: { items: Array<{ id: string; eligibility: 'ELIGIBLE' | 'BLOCKED'; blockedReason?: string; estimatedMinutes?: number }>; blockedItemIds: string[] };
  computedAt: string;
}

export interface NextLearningActionDto {
  action: string;
  targetType: string;
  targetId: string | null;
  reasonCode: string;
  blockingSkillIds: string[];
  estimatedMinutes: number;
  alternatives: Array<{ action: string; targetType: string; targetId: string | null; reasonCode: string }>;
  policyVersion: string;
  definitionVersions: string[];
  generatedAt: string;
  reason: string;
  goalPlan: GoalPlanDto | null;
}

export interface GoalJourneyDto {
  status: 'READY' | 'NO_ACTIVE_GOAL' | 'NEEDS_PUBLISHED_PACK' | 'PACK_RETIRED';
  goalPlanId: string | null;
  goalId?: string;
  packVersionId?: string | null;
  knowledgeStateRevision?: string | null;
  pathRevision?: string;
  knowledgeStatePolicyVersion?: string;
  pathPolicyVersion?: string;
  actionPolicyVersion?: string;
  claims?: KnowledgeStateProjectionDto[];
  path?: {
    policyVersion: string;
    blockedUnitKeys: string[];
    reasonCodes: string[];
    units: Array<{
      id: string;
      key: string;
      title: string;
      order: number;
      status: 'KEEP' | 'SKIP' | 'BLOCKED';
      reasonCodes: string[];
      coveredClaimKeys: string[];
      estimatedMinutes?: number;
      courseId?: string | null;
    }>;
  } | null;
  nextAction: {
    action: string;
    targetType: string;
    targetId: string | null;
    reasonCode: string;
    estimatedMinutes: number;
    blockingClaimKeys: string[];
    generatedAt: string;
  };
  goalAchievement?: { achieved: boolean; claimKeys: string[] };
}

export interface GoalLearningUnitSummaryDto {
  id: string;
  key: string;
  title: string;
  order: number;
  conceptKey: string;
  summary: string;
  estimatedMinutes: number;
  courseId: string | null;
  courseVersionId?: string | null;
  access?: 'AVAILABLE' | 'ENROLLMENT_REQUIRED' | 'UNAVAILABLE';
}

export interface GoalLearningPackDto {
  versionId: string;
  key: string;
  title: string;
  description: string | null;
  goalId: string;
  version: number;
  publishedAt: string | null;
  targetClaims: string[];
  outcomes?: Array<{ claimKey: string; label: string }>;
  requirements?: Array<{ claimKey: string; description: string; conceptKeys: string[]; skillKeys: string[]; unitKeys: string[]; criteria: Array<{ key: string; source: 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL'; minScore?: number }>; verification?: { requiresDelayedRecall?: boolean } }>;
  prerequisites: string[];
  units: GoalLearningUnitSummaryDto[];
}

export interface GoalLearningUnitDto {
  id: string;
  key: string;
  title: string;
  order: number;
  conceptKey: string;
  summary: string;
  mentalModel: string;
  examples: string[];
  counterexamples: string[];
  misconceptions: string[];
  tradeoffs: string[];
  verificationCues: string[];
  prerequisiteKeys: string[];
  assessmentBlueprint?: { claims?: string[]; rubric?: Array<{ criterion: string; evidence: string }> };
  sourceReferences: Array<{ title: string; uri: string; version: string; reviewedAt: string }>;
  freshnessAt: string | null;
  estimatedMinutes: number;
  courseId: string | null;
  courseVersionId: string | null;
  lessonVersionId: string | null;
  packVersionId?: string | null;
  pack: {
    key: string;
    title: string;
    version: number;
    goalId: string;
    id?: string;
    targetClaims?: string[];
    requirements?: Array<{ claimKey: string; description: string; unitKeys: string[] }>;
  };
  courseVersion: { id: string; courseId: string; versionNumber: number; status: string; title: string } | null;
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

export interface CompletionDecisionSummary {
  outcome: 'COMPLETED' | 'INELIGIBLE';
  missingRequirements: string[];
  evaluatedAt: string;
}

export interface CourseProgressResponse {
  lessons: LessonProgressDto[];
  completionDecision: CompletionDecisionSummary | null;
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
    { method: 'POST', body: JSON.stringify({ courseId, acknowledged: true }), signal: AbortSignal.timeout(45_000) },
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

export async function saveGoalPlanAction(input: Pick<GoalPlanDto, 'goalId' | 'timeframe' | 'experience'> & Partial<Pick<GoalPlanDto, 'topicKey' | 'targetOutcome' | 'weeklyBudgetMinutes' | 'implementationObstacle' | 'implementationAction' | 'pathVersionId' | 'packVersionId'>>) {
  const { implementationObstacle, implementationAction, ...planInput } = input;
  return callApi<GoalPlanDto>(
    `${LEARNING_API_PREFIX}/goal-plans`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...planInput,
        ...(implementationObstacle && implementationAction
          ? { implementationIntention: { obstacle: implementationObstacle, action: implementationAction } }
          : {}),
      }),
    },
    true,
  );
}

export async function getNextRecommendationAction() {
  return callApi<NextLearningActionDto>(
    `${LEARNING_API_PREFIX}/recommendations/next`,
    { method: 'GET' },
    true,
  );
}

export async function getCurrentLearningJourneyAction() {
  return callApi<GoalJourneyDto>(
    `${LEARNING_API_PREFIX}/learning-journey/current`,
    { method: 'GET' },
    true,
  );
}

export async function getCurrentKnowledgeStateAction(goalPlanId?: string) {
  const query = goalPlanId ? `?goalPlanId=${encodeURIComponent(goalPlanId)}` : '';
  return callApi<KnowledgeStateDto>(
    `${LEARNING_API_PREFIX}/knowledge-state/current${query}`,
    { method: 'GET' },
    true,
  );
}

export async function getGoalLearningPacksAction(goalId?: string) {
  const query = goalId ? `?goalId=${encodeURIComponent(goalId)}` : '';
  return callApi<GoalLearningPackDto[]>(
    `/course/api/goal-packs${query}`,
    { method: 'GET' },
    true,
  );
}

export async function getPublicGoalLearningPacksAction(goalId?: string) {
  const query = goalId ? `?goalId=${encodeURIComponent(goalId)}` : '';
  return callApi<GoalLearningPackDto[]>(`/course/api/public/goal-packs${query}`, { method: 'GET' });
}

export async function getGoalLearningPackAction(key: string) {
  return callApi<GoalLearningPackDto>(
    `/course/api/goal-packs/${encodeURIComponent(key)}`,
    { method: 'GET' },
    true,
  );
}

export async function getPublicGoalLearningPackAction(key: string) {
  return callApi<GoalLearningPackDto>(`/course/api/public/goal-packs/${encodeURIComponent(key)}`, { method: 'GET' });
}

export async function getLearningUnitAction(unitId: string) {
  return callApi<GoalLearningUnitDto>(
    `/course/api/learning-units/${encodeURIComponent(unitId)}`,
    { method: 'GET' },
    true,
  );
}

export async function getPublicLearningUnitAction(unitId: string) {
  return callApi<GoalLearningUnitDto>(`/course/api/public/learning-units/${encodeURIComponent(unitId)}`, { method: 'GET' });
}

export async function getCurrentSkillGapsAction() {
  return callApi<{ goalPlanId: string | null; projections: SkillGapProjectionDto[] }>(
    `${LEARNING_API_PREFIX}/skill-gaps/current`,
    { method: 'GET' },
    true,
  );
}

export async function projectSkillGapsAction(input: { goalPlanId?: string; targets: Array<{ skillKey: string; requiredLevel: number }>; selfReports?: Array<{ skillKey: string; observedLevel: number }> }) {
  return callApi<{ goalPlanId: string; policyVersion: string; projections: SkillGapProjectionDto[] }>(
    `${LEARNING_API_PREFIX}/skill-gaps/project`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}

export async function createLearnerPathAction(pathVersionId: string) {
  return callApi<{ id: string; projection: LearnerPathSnapshotDto['snapshot'] }>(
    `${LEARNING_API_PREFIX}/learner-paths`,
    { method: 'POST', body: JSON.stringify({ pathVersionId }) },
    true,
  );
}

export async function getCurrentLearningPlanAction() {
  return callApi<LearnerPathSnapshotDto | null>(
    `${LEARNING_API_PREFIX}/learning-plan/current`,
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

export async function submitPracticalTaskAction(taskId: string, input: { textContent?: string; linkUrl?: string }, idempotencyKey = `practical:${taskId}:${crypto.randomUUID()}`) {
  return callApi<PracticalSubmissionDto>(
    `${LEARNING_API_PREFIX}/practical-tasks/${encodeURIComponent(taskId)}/submissions`,
    { method: 'POST', headers: { 'x-idempotency-key': idempotencyKey }, body: JSON.stringify(input) },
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

export async function answerSpacedReviewAction(itemId: string, response: string, idempotencyKey = `review:${itemId}:${Date.now()}`) {
  return callApi<SpacedReviewFeedbackDto>(
    `${LEARNING_API_PREFIX}/spaced-review/${encodeURIComponent(itemId)}/review`,
    { method: 'POST', headers: { 'x-idempotency-key': idempotencyKey }, body: JSON.stringify({ response }) },
    true,
  );
}

export async function getLearningPathVersionsAction(goalId?: string, topicKey?: string) {
  const params = new URLSearchParams();
  if (goalId) params.set('goalId', goalId);
  if (topicKey) params.set('topicKey', topicKey);
  const query = params.toString() ? `?${params.toString()}` : '';
  return callApi<LearningPathVersionDto[]>(
    `/course/api/learning-path-versions${query}`,
    { method: 'GET' },
    true,
  );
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

// ─── Observation & Effort Instrumentation (18-A2, M17-03, M17-08) ─────────────

export interface ObservationHeartbeatInput {
  targetType: 'UNIT' | 'PRACTICAL_TASK' | 'RETRIEVAL' | 'PRACTICAL_REVIEW';
  targetId: string;
  goalPlanId?: string;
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
  goalPlanId?: string;
  packVersionId?: string;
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
