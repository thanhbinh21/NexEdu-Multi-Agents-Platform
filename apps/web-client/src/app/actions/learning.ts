'use server';

import { revalidatePath } from 'next/cache';
import type {
  CatalogSelectionSnapshot,
  ContentSourceReference,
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
  LearningPathCatalogDto,
  PersonalPathItem,
  PersonalPathSnapshot,
  SavePersonalPathInput,
  PublicContributionEditorialReview,
  CreatorContributionMetadata,
  StudyGuide,
} from '@lms/types';
import { callApi, readRequestAccountId, type ApiResponse } from '@/lib/server/api-client';
import type { MediaDeliveryPayload } from '@/lib/learning/lesson-media-delivery';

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
    level?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | string;
  };
}

export interface GoalPlanDto {
  packLifecycle?: import('@lms/types').GoalPackLifecycleDto | null;
  catalogLifecycle?: { status: 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN' | 'MISSING' | 'UNAVAILABLE' | 'PERSONALIZED'; notice: string | null } | null;
  catalogSelection?: CatalogSelectionSnapshot | null;
  personalPath?: PersonalPathSnapshot | null;
  personalPathRevision?: number;
  resumeAllowed?: boolean;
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
  blockingClaimKeys: string[];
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
  packLifecycle?: import('@lms/types').GoalPackLifecycleDto | null;
  catalogSelection?: CatalogSelectionSnapshot | null;
  catalogNotice?: string | null;
  catalogProgression?: { recorded: number; total: number; completedSelfPractice: boolean; planned?: number };
  personalPath?: PersonalPathSnapshot;
  personalPathRevision?: number;
  originalTemplate?: { catalogVersionId: string; compositionHash: string; title: string; mode: 'KNOWLEDGE' | 'INTERVIEW'; topicKey?: string; roleKey?: string; focus?: string; focusModuleKey?: string; status?: string; notice?: string };
  items?: Array<PersonalPathItem & {
    title: string; sourceTitle?: string; availability: 'AVAILABLE' | 'UNAVAILABLE' | 'UNKNOWN'; access?: 'AVAILABLE' | 'LOCKED' | 'UNKNOWN';
    reason: string | null; estimatedMinutes?: number | null; missingPrerequisites?: string[]; resourceHref?: string; publicCourseHref?: string;
    sourceModuleTitle?: string;
    creator?: { courseSlug: string; courseTitle: string; courseVersionNumber: number; price: number; accessRequirement: 'FREE' | 'ENROLLMENT_REQUIRED'; resourceKind?: 'FILE' | 'CODE' | 'LINK'; resourceSummary?: string | null };
    selfPractice: { attempted: number; total: number | null; needsRevisit: boolean; completed: boolean; historyCount: number } | null;
  }>;
  personalProgression?: { recorded: number; total: number; completedSelfPractice: boolean };
  modules?: Array<{
    key: string;
    title: string;
    order: number;
    prerequisites: string[];
    references: Array<{ packVersionId: string; unitId: string; unitKey: string }>;
    canStart: boolean;
    status: 'AVAILABLE' | 'PLANNED' | 'UNAVAILABLE';
    progression: 'NOT_STARTED' | 'IN_PROGRESS' | 'NEEDS_REVISIT' | 'SELF_CHECK_RECORDED' | 'UNAVAILABLE';
    attempted: number;
    totalAttempts: number;
  }>;
  resumeAllowed?: boolean;
  reason?: string;
  recentExploration?: { unitId: string; unitKey: string; packVersionId: string; attemptedAt: string } | null;
  status: 'READY' | 'NO_ACTIVE_GOAL' | 'NEEDS_PUBLISHED_PACK' | 'PACK_RETIRED' | 'CATALOG_UNAVAILABLE';
  goalPlanId: string | null;
  mode?: 'GUIDED_GOAL' | 'EXPLORATION' | 'CATALOG_SELECTION' | 'PERSONAL_PATH';
  availability?: import('@lms/types').JourneyAvailability;
  progression?: import('@lms/types').FoundationProgression;
  coverage?: ReturnType<typeof import('@lms/types').getFoundationCoverage>;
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
      conceptKey?: string | null;
      prerequisiteKeys: string[];
      status: 'KEEP' | 'SKIP' | 'BLOCKED';
      reasonCodes: string[];
      coveredClaimKeys: string[];
      estimatedMinutes?: number;
      courseId?: string | null;
      entitled: boolean;
      lifecycleAllowed: boolean;
      freshness: 'CURRENT' | 'STALE' | 'UNKNOWN';
    }>;
  } | null;
  placement?: {
    focus: {
      status: 'PACK_SCOPE' | 'SUPPORTED' | 'OUTSIDE_COVERAGE';
      requestedKey: string | null;
      matchedUnitKey: string | null;
      supportedUnitKeys: string[];
      currentPackTitle: string;
    };
    entryMode: 'FOUNDATION_FIRST' | 'EVIDENCE_FIRST';
    schedule: {
      remainingUnitMinutes: number;
      weeklyBudgetMinutes: number;
      estimatedWeeksAtBudget: number;
      timeframeWeeks: number | null;
      requiredWeeklyBudgetMinutes: number | null;
      meetsTimeframe: boolean | null;
    };
  };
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
  prerequisiteKeys?: string[];
  access?: 'AVAILABLE' | 'ENROLLMENT_REQUIRED' | 'UNAVAILABLE';
}

export interface GoalLearningPackDto {
  isFoundation?: boolean;
  contributionReview?: PublicContributionEditorialReview | null;
  coverage?: ReturnType<typeof import('@lms/types').getFoundationCoverage>;
  contributionMetadata?: CreatorContributionMetadata | null;
  versionId: string;
  key: string;
  title: string;
  description: string | null;
  goalId: string;
  version: number;
  status?: 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN';
  notice?: string;
  replacementVersionId?: string | null;
  publishedAt: string | null;
  targetClaims: string[];
  outcomes?: Array<{ claimKey: string; label: string }>;
  requirements?: Array<{ claimKey: string; description: string; conceptKeys: string[]; skillKeys: string[]; unitKeys: string[]; criteria: Array<{ key: string; source: 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL'; minScore?: number }>; verification?: { requiresDelayedRecall?: boolean } }>;
  prerequisites: string[];
  units: GoalLearningUnitSummaryDto[];
}

export interface FoundationPracticeQuestionDto {
  key: string;
  type: 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'TEXT';
  prompt: string;
  stimulus?: string;
  choices?: Array<{ key: string; text: string }>;
}

export interface FoundationContinuityNoticeDto {
  status: 'RETIRED' | 'WITHDRAWN';
  contentAvailable: boolean;
  reason: string;
  replacement: { unitId: string; key: string; title: string; version: number; href: string | null; packVersionId: string; status: 'DRAFT' | 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN'; contentAvailable: boolean } | null;
}

export interface GoalLearningUnitNoticeDto {
  kind: 'CONTINUITY_NOTICE';
  id: string;
  packVersionId?: string;
  key: string;
  title: string;
  pack: { key: string; title: string; version: number; isFoundation?: boolean; contributionMetadata?: CreatorContributionMetadata | null };
  continuityNotice: FoundationContinuityNoticeDto;
}

export interface GoalLearningUnitDto {
  kind?: 'LEARNING_UNIT';
  id: string;
  key: string;
  title: string;
  order: number;
  conceptKey: string;
  summary: string;
  outcomes?: string[];
  mentalModel: string;
  examples: string[];
  counterexamples: string[];
  misconceptions: string[];
  tradeoffs: string[];
  verificationCues: string[];
  prerequisiteKeys: string[];
  assessmentBlueprint?: { claims?: string[]; rubric?: Array<{ criterion: string; evidence: string }> };
  workedExample?: { input: string; expectedOutput: string; explanation: string } | null;
  practiceItems?: FoundationPracticeQuestionDto[];
  studyGuide?: StudyGuide | null;
  continuityNotice?: FoundationContinuityNoticeDto | null;
  sourceReferences: Array<ContentSourceReference & { reviewedAt: string; useBasis?: string; attribution?: string }>;
  freshnessAt: string | null;
  estimatedMinutes: number;
  courseId: string | null;
  courseVersionId: string | null;
  lessonVersionId: string | null;
  packVersionId?: string | null;
  pack: {
    isFoundation?: boolean;
    coverage?: ReturnType<typeof import('@lms/types').getFoundationCoverage>;
    key: string;
    title: string;
    version: number;
    goalId: string;
    id?: string;
    targetClaims?: string[];
    contributionMetadata?: CreatorContributionMetadata | null;
    contributionReview?: PublicContributionEditorialReview | null;
    requirements?: Array<{ claimKey: string; description: string; unitKeys: string[] }>;
  };
  courseVersion: { id: string; courseId: string; versionNumber: number; status: string; title: string } | null;
}

export type GoalLearningUnitResponseDto = GoalLearningUnitDto | GoalLearningUnitNoticeDto;

export type UnitAssistanceIntent = 'SUMMARY' | 'EXPLAIN' | 'QA_MEANING' | 'QA_HOW' | 'QA_WHY' | 'QA_COMPARE';
export type UnitAssistanceCitationDto = {
  sourceId: string;
  uri: string;
  version: string;
  locator?: string;
  excerptHash: string;
  quote: string;
};
export type UnitAssistanceClaimDto = {
  text: string;
  supports: UnitAssistanceCitationDto[];
};
export type UnitAssistanceGroundingDiagnosticDto = {
  stage: 'OUTPUT_VALIDATION' | 'CITATION_VALIDATION' | 'LEXICAL_SUPPORT' | 'SEMANTIC_SUPPORT';
  reason:
    | 'INVALID_JSON' | 'UNSAFE_OUTPUT' | 'INVALID_SCHEMA' | 'DUPLICATE_CLAIM'
    | 'EMPTY_CLAIMS' | 'SOURCE_NOT_FOUND' | 'VERSION_MISMATCH' | 'SOURCE_VERSION_MISMATCH'
    | 'LOCATOR_MISMATCH' | 'QUOTE_NOT_IN_SOURCE' | 'QUOTE_SPAN_NOT_FOUND'
    | 'QUOTE_SPAN_SOURCE_MISMATCH' | 'DUPLICATE_CITATION'
    | 'NO_GROUNDED_TERMS' | 'LOW_CONTENT_TERM_OVERLAP' | 'UNSUPPORTED_QUANTITY'
    | 'UNSUPPORTED_SCOPE' | 'UNSUPPORTED_NAME' | 'NEGATION_MISMATCH'
    | 'CLAIMS_INVALID' | 'VERIFIER_OUTPUT_INVALID' | 'VERDICT_IDS_INVALID'
    | 'VERIFIER_UNSUPPORTED' | 'VERIFIER_UNCERTAIN';
};
export interface UnitAssistanceResultDto {
  intent: UnitAssistanceIntent;
  question: string;
  answer: string;
  claims: UnitAssistanceClaimDto[];
  status: 'PROPOSED' | 'DISABLED' | 'FALLBACK';
  fallback: { kind: 'READ_UNIT'; unitId: string };
  label?: string;
  provider?: string;
  model?: string;
  reason?: string;
  diagnostic?: UnitAssistanceGroundingDiagnosticDto;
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

export interface LearnerCreatorPathManifestDto {
  id: string;
  pathId: string;
  pathRevision: number;
  pathFingerprint: string;
  sourceOrderId: string | null;
  pathTitle?: string;
  pathSlug?: string;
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

export async function getCurrentGoalPlanAction(expectedUserId?: string) {
  return callApi<GoalPlanDto | null>(
    `${LEARNING_API_PREFIX}/goal-plans/current`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getGoalHistoryAction(expectedUserId?: string) {
  return callApi<GoalPlanDto[]>(`${LEARNING_API_PREFIX}/goal-plans/history`, { method: 'GET' }, true, undefined, expectedUserId);
}

export async function resumeGoalAction(planId: string, expectedActivePlanId: string | null, idempotencyKey: string, expectedUserId?: string) {
  return callApi<GoalPlanDto>(`${LEARNING_API_PREFIX}/goal-plans/${encodeURIComponent(planId)}/resume`, { method: 'POST', body: JSON.stringify({ expectedActivePlanId, idempotencyKey }) }, true, undefined, expectedUserId);
}

export interface CreatorCandidateDto {
  status: 'AVAILABLE' | 'UNSUPPORTED' | 'MISSING';
  selectable?: boolean;
  manifest?: import('@lms/types').CreatorResourceManifest;
  access?: 'AVAILABLE' | 'LOCKED';
  accessReason?: string | null;
}

export interface PersonalPathProjectionDto {
  planId: string;
  status: string;
  revision: number;
  snapshot: PersonalPathSnapshot;
  items: NonNullable<GoalJourneyDto['items']>;
  originalTemplate: NonNullable<GoalJourneyDto['originalTemplate']>;
  progression: { recorded: number; total: number; completedSelfPractice: boolean };
  nextAction: { action: 'START_PERSONAL_ITEM' | 'NO_ACTION'; reasonCode: string; itemId: string | null };
  isSaved: boolean;
}

export async function getPersonalPathAction(planId: string, expectedUserId?: string) {
  return callApi<PersonalPathProjectionDto>(`${LEARNING_API_PREFIX}/goal-plans/${encodeURIComponent(planId)}/personal-path`, { method: 'GET' }, true, undefined, expectedUserId);
}

export async function getCreatorCandidateAction(planId: string, courseId: string, courseVersionId: string, expectedUserId?: string) {
  const query = new URLSearchParams({ courseId, courseVersionId });
  return callApi<CreatorCandidateDto>(
    `${LEARNING_API_PREFIX}/goal-plans/${encodeURIComponent(planId)}/personal-path/creator-candidate?${query.toString()}`,
    { method: 'GET' }, true, undefined, expectedUserId,
  );
}

export async function savePersonalPathAction(planId: string, input: SavePersonalPathInput, expectedUserId?: string) {
  return callApi<{ planId: string; revision: number; snapshot: PersonalPathSnapshot }>(
    `${LEARNING_API_PREFIX}/goal-plans/${encodeURIComponent(planId)}/personal-path`,
    { method: 'PUT', body: JSON.stringify(input) }, true, undefined, expectedUserId,
  );
}

export async function getPersonalPathHistoryAction(planId: string, page = 1, pageSize = 20, expectedUserId?: string) {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  return callApi<{ items: Array<{ eventId: string; revision: number; occurredAt: string; snapshot: PersonalPathSnapshot }>; page: number; pageSize: number; hasMore: boolean }>(
    `${LEARNING_API_PREFIX}/goal-plans/${encodeURIComponent(planId)}/personal-path/history?${query.toString()}`, { method: 'GET' }, true, undefined, expectedUserId,
  );
}

export async function getNextRecommendationAction() {
  // Compatibility endpoint; server derives this payload from the canonical learning journey.
  return callApi<NextLearningActionDto>(
    `${LEARNING_API_PREFIX}/recommendations/next`,
    { method: 'GET' },
    true,
  );
}

export async function getCurrentLearningJourneyAction(packVersionId?: string, publicRead = false, goalPlanId?: string, expectedUserId?: string) {
  return callApi<GoalJourneyDto>(
    `${LEARNING_API_PREFIX}/${publicRead ? 'public/learning-journey' : 'learning-journey/current'}${packVersionId ? `?packVersionId=${encodeURIComponent(packVersionId)}${goalPlanId ? `&goalPlanId=${encodeURIComponent(goalPlanId)}` : ''}` : ''}`,
    { method: 'GET' },
    !publicRead,
    undefined,
    expectedUserId,
  );
}

export async function getCurrentKnowledgeStateAction(goalPlanId?: string, expectedUserId?: string) {
  const query = goalPlanId ? `?goalPlanId=${encodeURIComponent(goalPlanId)}` : '';
  return callApi<KnowledgeStateDto>(
    `${LEARNING_API_PREFIX}/knowledge-state/current${query}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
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

export async function getPublicLearningPathCatalogAction() {
  return callApi<LearningPathCatalogDto[]>(`/course/api/public/learning-paths`, { method: 'GET' });
}

export async function getPublicLearningPathAction(key: string, version?: number) {
  const query = version ? `?version=${encodeURIComponent(String(version))}` : '';
  return callApi<LearningPathCatalogDto>(`/course/api/public/learning-paths/${encodeURIComponent(key)}${query}`, { method: 'GET' });
}

export async function getGoalLearningPackAction(key: string, versionId?: string) {
  return callApi<GoalLearningPackDto>(
    `/course/api/goal-packs/${encodeURIComponent(key)}${versionId ? `?versionId=${encodeURIComponent(versionId)}` : ''}`,
    { method: 'GET' },
    true,
  );
}

export async function getPublicGoalLearningPackAction(key: string, versionId?: string) {
  return callApi<GoalLearningPackDto>(`/course/api/public/goal-packs/${encodeURIComponent(key)}${versionId ? `?versionId=${encodeURIComponent(versionId)}` : ''}`, { method: 'GET' });
}

export async function getLearningUnitAction(unitId: string, expectedUserId?: string) {
  return callApi<GoalLearningUnitResponseDto>(
    `/course/api/learning-units/${encodeURIComponent(unitId)}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getPublicLearningUnitAction(unitId: string) {
  return callApi<GoalLearningUnitResponseDto>(`/course/api/public/learning-units/${encodeURIComponent(unitId)}`, { method: 'GET' });
}

export async function requestLearningUnitAssistanceAction(unitId: string, intent: UnitAssistanceIntent, expectedUserId?: string) {
  return callApi<UnitAssistanceResultDto>(
    `/course/api/learning-units/${encodeURIComponent(unitId)}/assistance`,
    { method: 'POST', body: JSON.stringify({ intent }) },
    true,
    undefined,
    expectedUserId,
  );
}

export async function gradeFoundationPracticeAction(unitId: string, itemKey: string, answer: string) {
  return callApi<{ isCorrect: boolean; expectedAnswer: string; successFeedback: string; explanation: string; packVersionId: string; unitId: string; unitKey: string; practiceKey: string }>(
    `/course/api/public/learning-units/${encodeURIComponent(unitId)}/practice/${encodeURIComponent(itemKey)}/answer`,
    { method: 'POST', body: JSON.stringify({ itemKey, answer }) },
  );
}

export async function saveFoundationPracticeAttemptAction(input: {
  goalPlanId?: string | null;
  expectedPersonalPathRevision?: number;
  packVersionId: string;
  unitId: string;
  unitKey: string;
  practiceKey: string;
  response: string;
  selfReportedCorrect: boolean;
  idempotencyKey: string;
}, expectedUserId?: string) {
  return callApi<{ id: string; attemptedAt: string; isCorrect: boolean; authority: 'SELF_REPORTED'; affectsMastery: false }>(
    `${LEARNING_API_PREFIX}/foundation/practice-attempts`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getFoundationPracticeAttemptsAction(packVersionId?: string, unitKey?: string, expectedUserId?: string, goalPlanId?: string) {
  const query = new URLSearchParams();
  if (packVersionId) query.set('packVersionId', packVersionId);
  if (unitKey) query.set('unitKey', unitKey);
  if (goalPlanId) query.set('goalPlanId', goalPlanId);
  const queryString = query.toString();
  return callApi<Array<{ id: string; goalPlanId: string | null; personalPathRevision: number | null; packVersionId: string; unitId: string; unitKey: string; practiceKey: string; response: string; isCorrect: boolean; attemptedAt: string; authority: 'SELF_REPORTED'; affectsMastery: false }>>(
    `${LEARNING_API_PREFIX}/foundation/practice-attempts${queryString ? `?${queryString}` : ''}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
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

export async function getPracticalTasksAction(goalId?: string, expectedUserId?: string) {
  const query = goalId ? `?goalId=${encodeURIComponent(goalId)}` : '';
  return callApi<PracticalTaskDto[]>(
    `${LEARNING_API_PREFIX}/practical-tasks${query}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function submitPracticalTaskAction(taskId: string, input: { textContent?: string; linkUrl?: string }, idempotencyKey = `practical:${taskId}:${crypto.randomUUID()}`) {
  return callApi<PracticalSubmissionDto>(
    `${LEARNING_API_PREFIX}/practical-tasks/${encodeURIComponent(taskId)}/submissions`,
    { method: 'POST', headers: { 'x-idempotency-key': idempotencyKey }, body: JSON.stringify(input) },
    true,
  );
}

export async function getSpacedReviewQueueAction(expectedUserId?: string) {
  return callApi<SpacedReviewItemDto[]>(
    `${LEARNING_API_PREFIX}/spaced-review/queue?limit=5`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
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
