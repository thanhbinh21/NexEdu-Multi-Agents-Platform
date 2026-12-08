// Shared domain models and contracts for Phase 2

export type CourseVersionStatus = 'DRAFT' | 'PUBLISHED' | 'RETIRED';

export type LessonType = 'VIDEO' | 'ARTICLE';

export type VideoSource = 'UPLOAD' | 'YOUTUBE';

export interface CourseWorkloadBreakdown {
  mediaDurationSeconds: number;
  mediaDurationSource: 'LESSON_VERSION_VIDEO_DURATION_SUM';
  guidedLearningMinutes: number | null;
  guidedLearningSource: 'CREATOR_ESTIMATE' | 'UNKNOWN';
  optionalPracticeMinutes: number | null;
  optionalPracticeSource: 'CREATOR_ESTIMATE' | 'UNKNOWN';
}

export type CourseSupportType = 'QA_QUESTION' | 'PRACTICAL_REVIEW' | 'COMMUNITY_DISCUSSION';

export interface CourseSupportPromise {
  hasDirectSupport: boolean;
  supportedTypes?: CourseSupportType[];
  expectedResponseWindowHours?: number | null;
  supportTermsSummary?: string;
  exclusions?: string[];
}

export interface CoursePromise {
  outcomes: string[];
  targetLearners: string[];
  prerequisites: string[];
  workload: string;
  guidedLearningMinutes?: number | null;
  optionalPracticeMinutes?: number | null;
  language: string;
  completionSummary: string;
  accessibilitySummary?: string;
  supportPromise?: CourseSupportPromise | null;
  instructorRelevanceStatement?: string | null;
}

export interface LessonCompletionRule {
  type: 'WATCH_THRESHOLD' | 'ACKNOWLEDGE' | 'ASSESSMENT_PASS';
  thresholdPercent?: number; // e.g. 80 for 80% video watched
}

export interface CourseOutcomeMapping {
  outcome: string;
  lessonKeys: string[];
  /** Published COURSE_COMPLETION assessments; their pinned pass policy is the criterion. */
  assessmentVersionIds: string[];
  /** Exact assessment items that demonstrate this outcome, grouped by immutable version. */
  assessmentEvidence?: Array<{ assessmentVersionId: string; itemKeys: string[] }>;
}

export interface CompletionPolicySnapshot {
  /** New versioned consumption policy; absent keeps historical issuance semantics. */
  certificateEligible?: boolean;
  completionMode?: 'CONTENT_ONLY' | 'ASSESSED';
  schemaVersion: number;
  evaluatorVersion: string;
  requiredLessonKeys: string[];
  requiredAssessmentKeys: string[];
  minPassScore?: number;
  outcomeMappings?: CourseOutcomeMapping[];
}

export interface LessonVersionSnapshot {
  id: string;
  stableLessonKey: string;
  title: string;
  order: number;
  type: LessonType;
  videoSource?: VideoSource | null;
  mediaAssetId?: string | null;
  videoUrl?: string | null;
  content?: string | null;
  duration: number;
  isRequired: boolean;
  isFree: boolean;
  completionRule: LessonCompletionRule;
}

export interface SectionVersionSnapshot {
  id: string;
  stableSectionKey: string;
  title: string;
  order: number;
  lessons: LessonVersionSnapshot[];
}

export interface CourseVersionDto {
  creatorContent?: import('./creator-content.js').CreatorContentSnapshot | null;
  id: string;
  courseId: string;
  versionNumber: number;
  status: CourseVersionStatus;
  title: string;
  description?: string | null;
  thumbnail?: string | null;
  price: number;
  level: string;
  promise: CoursePromise;
  completionPolicy: CompletionPolicySnapshot;
  sections: SectionVersionSnapshot[];
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Assessment Domain Contracts ──────────────────────────────────────────────

export type AssessmentScope = 'LESSON' | 'FINAL_COURSE';

export type AttemptStatus = 'CREATED' | 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED' | 'EXPIRED';

export interface AssessmentItemChoice {
  key: string; // e.g. "A", "B", "C"
  text: string;
}

export interface AssessmentItemSnapshot {
  id: string;
  key: string;
  prompt: string;
  choices: AssessmentItemChoice[];
  correctKey: string; // Server-only, hidden until feedback policy permits
  rationale?: string | null;
  points: number;
}

export interface AttemptAnswerDto {
  itemKey: string;
  selectedKey: string;
  revision: number;
  savedAt: string;
}

export interface ItemGradingResult {
  itemKey: string;
  selectedKey: string;
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints?: number;
  rationale?: string | null;
}

export interface GradingDecisionDto {
  id: string;
  attemptId: string;
  totalPoints: number;
  scoreEarned: number;
  percentage: number;
  isPassed: boolean;
  gradedBy: 'SYSTEM_DETERMINISTIC' | 'INSTRUCTOR_REGRADE';
  supersedesDecisionId?: string | null;
  itemResults: ItemGradingResult[];
  gradedAt: string;
}

// ─── Completion & Certificate Contracts ───────────────────────────────────────

export type CompletionOutcome = 'COMPLETED' | 'INELIGIBLE';

export type CertificateStatus = 'ISSUED' | 'REVOKED' | 'SUPERSEDED';

export interface CompletionDecisionDto {
  id: string;
  enrollmentId: string;
  courseId: string;
  courseVersionId: string;
  outcome: CompletionOutcome;
  decisionFingerprint: string;
  completedLessonKeys: string[];
  passedAssessmentKeys: string[];
  missingRequirements: string[];
  evaluatedAt: string;
}

export interface CertificateDto {
  id: string;
  certificateNumber: string;
  userId: string;
  courseId: string;
  courseVersionId: string;
  enrollmentId: string;
  completionDecisionId: string;
  status: CertificateStatus;
  recipientName: string;
  courseTitle: string;
  issuedAt: string;
  revokedAt?: string | null;
  revokeReason?: string | null;
}

export interface CertificateVerificationResult {
  valid: boolean;
  status: CertificateStatus;
  certificateNumber: string;
  courseTitle: string;
  versionNumber: number;
  recipientName: string;
  issuedAt: string;
  verifiedAt: string;
}

// ─── Media & Transcript Contracts ─────────────────────────────────────────────

export type TranscriptContentKind = 'VERBATIM_TRANSCRIPT' | 'TRANSLATED_TRANSCRIPT' | 'AI_CONTEXT';

export type TranscriptReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type TranscriptSourceType = 'MANUAL' | 'SUBTITLE_UPLOAD' | 'AUTO_STT' | 'AUTO_CONTEXT';

export interface TranscriptDto {
  id: string;
  lessonVersionId: string;
  sourceType: TranscriptSourceType;
  contentKind: TranscriptContentKind;
  reviewStatus: TranscriptReviewStatus;
  language: string;
  fullText: string;
  segments?: Array<{ start: number; end: number; text: string }>;
  confidence?: number;
  contentHash: string;
  createdAt: string;
}
