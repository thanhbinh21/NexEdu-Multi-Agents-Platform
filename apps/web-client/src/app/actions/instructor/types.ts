
export interface BecomeInstructorInput {
  submissionType?: 'APPLICATION' | 'EVIDENCE_UPDATE';
  fullName: string;
  phone: string;
  expertise: string;
  specialization?: string;
  experienceYears: number;
  bio: string;
  courseTitle?: string;
  courseCategory?: string;
  courseDescription?: string;
  email?: string;
  dateOfBirth?: string;
  address?: string;
  currentJob?: string;
  github?: string;
  linkedin?: string;
  website?: string;
  youtube?: string;
  cvFile?: string;
  certificateFile?: string;
  cvMediaId?: string;
  certificateMediaId?: string;
  supportingDocumentMediaIds?: string[];
  identityCard?: string;
  avatar?: string;
  professionalEvidence?: ProfessionalEvidenceDto[];
  targetStudents?: string;
}

export type ProfessionalEvidenceKind = 'TEACHING_SAMPLE' | 'PROJECT' | 'ARTICLE' | 'TEACHING_ORGANIZATION' | 'PROFESSIONAL_PROFILE';

export interface ProfessionalEvidenceDto {
  kind: ProfessionalEvidenceKind;
  url: string;
  description: string;
}

export interface InstructorRequestDto {
  id: string;
  userId: string;
  requestType?: 'APPLICATION' | 'EVIDENCE_UPDATE';
  fullName: string;
  phone: string;
  email: string;
  dateOfBirth?: string | null;
  address?: string | null;
  expertise: string;
  specialization: string;
  experienceYears: number;
  currentJob?: string | null;
  bio: string;
  github?: string | null;
  linkedin?: string | null;
  website?: string | null;
  youtube?: string | null;
  cvFile?: string | null;
  certificateFile?: string | null;
  cvMediaId?: string | null;
  certificateMediaId?: string | null;
  supportingDocumentMediaIds?: string[] | null;
  identityCard?: string | null;
  avatar?: string | null;
  professionalEvidence?: ProfessionalEvidenceDto[] | null;
  courseTitle?: string | null;
  courseCategory?: string | null;
  courseDescription?: string | null;
  targetStudents?: string | null;
  status: string;
  applicantRole?: string | null;
  applicantEmail?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
}

export interface CreatorEligibilityDto {
  eligible: boolean;
  role: string;
  accountStatus: string;
  credentialStatus: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  credential: {
    id: string;
    status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
    version: number;
    policyVersion: string;
    reason?: string | null;
    effectiveAt?: string | null;
    appealStatus?: string | null;
  } | null;
  applicationStatus: string;
  applicationId: string | null;
  applicationType: 'APPLICATION' | 'EVIDENCE_UPDATE' | string;
}

export interface InstructorRequestStatsDto {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

export interface CourseDto {
  creatorResourceKind?: import('@lms/types').CreatorResourceKind;
  contentFormat?: 'VIDEO' | 'ARTICLE';
  contentHasPdf?: boolean;
  creatorName?: string | null;
  creatorSlug?: string | null;
  creatorComposition?: import('@lms/types').CreatorSkillComposition | null;
  creatorContent?: import('@lms/types').CreatorContentSnapshot | null;
  creatorContentDocument?: import('@lms/types').CreatorContentDocument | null;
  id: string;
  title: string;
  slug: string;
  description?: string | null;
  thumbnail?: string | null;
  price: number;
  draftPrice?: number | null;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  categoryId?: string | null;
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  reviewStatus?: 'SUBMITTED' | 'CHANGES_REQUESTED' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | null;
  latestSubmission?: { id: string; status: string; reason: string | null; revision: number } | null;
  instructorId: string;
  totalLessons: number;
  totalDuration: number;
  createdAt: string;
  updatedAt?: string;
  draftRevision?: number;
  qaEnabled?: boolean | null;
  qaConfigurationRevision?: number;
  qaUsage?: Array<{courseId:string;title:string;versionNumber:number;effectiveQaEnabled:boolean}>;
  activeVersionId?: string | null;
  activeVersionNumber?: number | null;
  publishedVersions?: Array<{
    id: string;
    versionNumber: number;
    title: string;
    status: string;
    publishedAt: string | null;
    lessons?: Array<{ id: string; stableLessonKey: string; title: string }>;
  }>;
  promise?: CourseCurriculumDto['promise'] | null;
  completionPolicy?: { completionMode?: 'CONTENT_ONLY' | 'ASSESSED'; requiredAssessmentKeys?: string[]; outcomeMappings?: import('@lms/types').CourseOutcomeMapping[] } | null;
  authoringDraft?: {
    metadata?: {
      title?: string;
      description?: string;
      level?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
      thumbnail?: string;
      categoryId?: string | null;
    };
    creatorContentFormat?: 'VIDEO' | 'ARTICLE';
    creatorContentPartial?: {
      values: import('@/components/instructor/course-authoring/creator-content-editor-state').ContentEditorValues;
      practices: import('@lms/types').CreatorContentPractice[];
    };
    creatorContentDocument?: import('@lms/types').CreatorContentDocument;
    creatorContent?: import('@lms/types').CreatorContentSnapshot | null;
    creatorComposition?: import('@lms/types').CreatorSkillComposition | null;
    promise: import('@lms/types').CoursePromise;
    completionPolicy: { requiredAssessmentKeys: string[]; outcomeMappings: import('@lms/types').CourseOutcomeMapping[] };
  } | null;
  publishedVersionLessons?: Array<{ id: string; stableLessonKey: string; title: string }>;
  enrollmentCount: number;
  _count?: {
    chapters: number;
  };
}

export interface ChapterDto {
  id: string;
  title: string;
  order: number;
  isPublished: boolean;
  lessons: LessonDto[];
}

export interface LessonDto {
  id: string;
  title: string;
  order: number;
  duration: number;
  type?: 'VIDEO' | 'ARTICLE';
  videoUrl?: string | null;
  mediaAssetId?: string | null;
  content?: string | null;
  sourceType: 'UPLOAD' | 'YOUTUBE';
  isPublished: boolean;
  isFree: boolean;
}

export interface MediaUploadDto {
  id: string;
  filename: string;
  sourceType: 'UPLOAD' | 'YOUTUBE';
  status: 'PENDING' | 'UPLOADED' | 'PROCESSED' | 'FAILED';
  url?: string | null;
  lessonId?: string | null;
}


export interface PresignedUploadDto {
  mediaId: string;
  presignedUrl: string;
  storageKey?: string;
  expiresAt: string;
  uploadMethod?: 'POST_FORM' | 'PUT';
  uploadFields?: Record<string, string>;
}

export interface MediaUploadRequestInput {
  filename: string;
  mimeType: string;
  size: number;
  type: 'VIDEO' | 'IMAGE' | 'DOCUMENT';
  accessClass?: 'PUBLIC_CATALOG' | 'CREATOR_APPLICATION_EVIDENCE';
  courseId?: string;
  lessonId?: string;
  creatorPathId?: string;
}

export interface CourseCurriculumDto {
  creatorResourceKind?: import('@lms/types').CreatorResourceKind;
  includedSkills?: Array<{ title: string; versionNumber: number; lessonCount: number }>;
  creatorContent?: import('@lms/types').CreatorContentSnapshot | null;
  id: string;
  title: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  slug?: string;
  description?: string | null;
  thumbnail?: string | null;
  price?: number;
  level?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  instructorId?: string;
  createdAt?: string;
  updatedAt?: string;
  activeVersionId?: string;
  activeVersionNumber?: number;
  promise?: {
    outcomes: string[];
    targetLearners: string[];
    prerequisites: string[];
    workload: string;
    workloadBreakdown?: import('@lms/types').CourseWorkloadBreakdown | null;
    language: string;
    completionSummary: string;
    accessibilitySummary?: string | null;
    supportPromise?: import('@lms/types').CourseSupportPromise | null;
    instructorRelevanceStatement?: string | null;
  };
  completionPolicy?: import('@lms/types').CompletionPolicySnapshot | null;
  instructor?: {
    id: string;
    displayName: string;
    bio?: string | null;
    avatar?: string | null;
    slug?: string | null;
  } | null;
  relatedCourses?: Array<{
    id: string;
    slug: string;
    title: string;
    description?: string | null;
    level?: string;
    totalLessons?: number;
    totalDuration?: number;
    thumbnail?: string | null;
    price: number;
    averageRating?: number;
    ratingCount?: number;
  }>;
  chapters: ChapterDto[];
}

export interface InstructorProfileDto {
  id: string;
  instructorId: string;
  slug: string;
  displayName: string;
  headline?: string | null;
  bio?: string | null;
  avatar?: string | null;
  effectiveAvatar?: string | null;
  socialLinks: Record<string, string>;
  createdAt: string;
  updatedAt: string;
  creatorCredibility?: CreatorCredibilityDto | null;
}

export interface CreatorCredibilityDto {
  status: 'REVIEWED' | 'APPROVED';
  applicationId: string;
  expertise: string;
  specialization: string;
  experienceYears: number;
  currentJob?: string | null;
  bio: string;
  proofOfWork: Array<{ label: string; url: string; evidenceType?: 'PROOF_LINK' }>;
  selfReportedFields?: string[];
  reviewedAt?: string | null;
}

export interface PublicInstructorCardDto {
  id: string;
  instructorId: string;
  slug: string;
  displayName: string;
  headline?: string | null;
  bio?: string | null;
  avatar?: string | null;
  socialLinks: Record<string, string>;
  courseCount: number;
  contentCount: number;
  pathCount: number;
  averageRating: number;
  reviewCount: number;
  createdAt: string;
  updatedAt: string;
  creatorCredibility?: CreatorCredibilityDto | null;
}

export interface InstructorCourseSummaryDto {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  thumbnail?: string | null;
  price: number;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  averageRating: number;
  ratingCount: number;
  enrollmentCount: number;
  createdAt: string;
  creatorResourceKind?: import('@lms/types').CreatorResourceKind;
  contentFormat?: 'VIDEO' | 'ARTICLE';
  contentHasPdf?: boolean;
}

export interface InstructorPublicProfileDto {
  profile: InstructorProfileDto;
  courseCount: number;
  averageRating: number;
  courses: InstructorCourseSummaryDto[];
}

export interface CertificateTemplateDto {
  id: string;
  name: string;
  description?: string | null;
  previewUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CoursePublishInput {
  completionMode?: 'CONTENT_ONLY' | 'ASSESSED';
  thumbnail?: string;
  expectedSourceFingerprint?: string;
  expectedDraftRevision?: number;
  requiredAssessmentKeys?: string[];
  outcomeMappings?: import('@lms/types').CourseOutcomeMapping[];
  promise: {
    outcomes: string[];
    targetLearners: string[];
    prerequisites: string[];
    workload: string;
    guidedLearningMinutes?: number | null;
    optionalPracticeMinutes?: number | null;
    language: string;
    completionSummary: string;
    accessibilitySummary?: string;
    supportPromise?: import('@lms/types').CourseSupportPromise | null;
    instructorRelevanceStatement?: string | null;
  };
}

export interface CoursePublishPreflightDto {
  draftRevision?: number;
  ready: boolean;
  blockers: Array<{ code: string; message: string }>;
  sourceFingerprint?: string;
  lessonCount?: number;
  assessmentCount?: number;
}

export interface InstructorEarningDto {
  id: string;
  orderId: string;
  courseId: string | null;
  creatorPathId: string | null;
  courseTitle: string | null;
  orderAmount: number | null;
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  revenueSharePct: number;
  platformFeePct: number;
  status: string;
  orderStatus: string | null;
  payoutStatus: string | null;
  payoutAllocationAmount: number | null;
  reservedAmount: number;
  withdrawnAmount: number;
  availableAt: string | null;
  createdAt: string;
}

export interface InstructorEarningsSummary {
  grossSales: number;
  platformFees: number;
  totalEarned: number;
  availableBalance: number;
  pendingBalance: number;
  allocatedBalance: number;
  withdrawnBalance: number;
  totalOrders: number;
  refundGrossAmount: number;
  refundNetAmount: number;
  refundOrderCount: number;
  refundedAfterPayoutGrossAmount: number;
  refundedAfterPayoutNetAmount: number;
  refundedAfterPayoutCount: number;
}

export interface InstructorPayoutProfileDto {
  bankName: string;
  bankAccountMasked: string;
  accountHolder: string;
  updatedAt: string;
  profileVersion: string;
}

export interface InstructorPayoutCapabilityDto {
  enabled: boolean;
  minimumAmount: number;
  maximumAmount: number;
}

export interface InstructorCourseLearnerDto {
  enrollmentId: string;
  userId: string;
  name: string;
  email: string;
  courseVersionId: string | null;
  versionNumber: number | null;
  enrolledAt: string;
  totalRequiredLessons: number;
  completedLessons: number;
  progressPercent: number;
  completionOutcome: 'COMPLETED' | 'IN_PROGRESS' | 'INELIGIBLE' | 'REVOKED';
  passedAssessmentCount: number;
  certificateNumber: string | null;
  certificateStatus: string | null;
  lastActivityAt: string;
  status: 'in-progress' | 'stalled' | 'completed' | 'revoked';
  attention: 'none' | 'stalled' | 'assessment-needed';
}

export interface InstructorCourseLearnersResponseDto {
  courseId: string;
  courseTitle: string;
  totalLearners: number;
  page: number;
  pageSize: number;
  totalPages: number;
  filters?: {
    search: string;
    status: string;
    attention: string;
    inactiveDays: number;
  };
  learners: InstructorCourseLearnerDto[];
}

export interface InstructorPayoutDto {
  id: string;
  instructorId: string;
  amount: number;
  bankAccountMasked: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID';
  simulation?: true;
  processedAt?: string | null;
  settledAt?: string | null;
  transferStartedAt?: string | null;
  attemptCount?: number;
  attempts?: Array<{ id: string; status: string; attemptNumber: number }>;
  createdAt: string;
  updatedAt?: string;
}

export interface TranscriptDto {
  id: string;
  lessonId: string;
  sourceType: string;
  status: string;
  reviewStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'NOT_REQUIRED';
  reviewedAt?: string | null;
  fullText: string | null;
  segments: unknown[];
  language: string | null;
}
