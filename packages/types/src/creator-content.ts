import { z } from 'zod';

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const NON_TEXT_CONTROL_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Stable lesson keys are currently namespaced as `lesson:<uuid>` by Course.
const KEY_PATTERN = /^[a-z0-9][a-z0-9._:-]{1,159}$/;

const safeText = (minimum: number, maximum: number) => z.string()
  .trim()
  .min(minimum)
  .max(maximum)
  .refine((value) => !CONTROL_CHARACTERS.test(value), 'INVALID_TEXT');

const safeMultilineText = (minimum: number, maximum: number) => z.string()
  .trim()
  .min(minimum)
  .max(maximum)
  .refine((value) => !NON_TEXT_CONTROL_CHARACTERS.test(value), 'INVALID_TEXT');

const mediaId = z.string().regex(UUID_PATTERN, 'INVALID_MEDIA_ID');
const youtubeSource = z.string().url().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname.toLowerCase())
      && !url.username && !url.password && !url.port;
  } catch { return false; }
}, 'INVALID_VIDEO_URL');

const lessonSchema = z.discriminatedUnion('format', [
  z.object({
    stableLessonKey: z.string().regex(KEY_PATTERN),
    title: safeText(3, 200),
    format: z.literal('VIDEO'),
    source: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('MEDIA'), mediaAssetId: mediaId }).strict(),
      z.object({ kind: z.literal('YOUTUBE'), url: youtubeSource }).strict(),
    ]),
  }).strict(),
  z.object({
    stableLessonKey: z.string().regex(KEY_PATTERN),
    title: safeText(3, 200),
    format: z.literal('ARTICLE'),
    source: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('TEXT'), body: safeMultilineText(1, 100_000) }).strict(),
      z.object({ kind: z.literal('PDF'), mediaAssetId: mediaId, filename: safeText(1, 200) }).strict(),
    ]),
  }).strict(),
]);

const attachmentSchema = z.object({
  title: safeText(2, 200),
  filename: safeText(1, 200),
  mediaAssetId: mediaId,
}).strict();

const practiceSchema = z.object({
  key: z.string().regex(KEY_PATTERN),
  title: safeText(3, 200),
  prompt: safeMultilineText(5, 10_000),
  successCriteria: z.array(safeMultilineText(0, 12_011)).max(12)
    .refine(items => items.join('\n').length <= 12_011, 'CRITERIA_TOO_LONG')
    .transform(items => items.filter(Boolean)),
  starterMaterials: z.array(z.object({
    title: safeText(2, 200),
    mediaAssetId: mediaId,
  }).strict()).max(5).default([]),
  hint: safeMultilineText(0, 10_000).optional(),
  solution: safeMultilineText(0, 20_000).optional(),
  order: z.number().int().min(0).max(49),
}).strict();

/** Shared Creator practice validation for authoring forms and API contracts. */
export const CreatorContentPracticeSchema = practiceSchema;

const creatorContentSchema = z.object({
  title: safeText(3, 150),
  description: safeMultilineText(10, 4_000),
  /** Historical compatibility data only; new Creator Content has no individual price. */
  priceVnd: z.number().int().min(0).max(1_000_000_000).optional(),
  lesson: lessonSchema,
  attachments: z.array(attachmentSchema).max(10).default([]),
  practice: z.array(CreatorContentPracticeSchema).max(50).default([]),
}).strict().superRefine((document, context) => {
  const keys = new Set<string>();
  const orders = new Set<number>();
  const attachmentMediaIds = document.attachments.map((attachment) => attachment.mediaAssetId);
  if (new Set(attachmentMediaIds).size !== attachmentMediaIds.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['attachments'], message: 'DUPLICATE_ATTACHMENT_MEDIA' });
  }
  document.practice.forEach((practice, index) => {
    if (keys.has(practice.key)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['practice', index, 'key'], message: 'DUPLICATE_PRACTICE_KEY' });
    }
    keys.add(practice.key);
    if (orders.has(practice.order)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['practice', index, 'order'], message: 'DUPLICATE_PRACTICE_ORDER' });
    }
    orders.add(practice.order);
    const mediaIds = practice.starterMaterials.map((material) => material.mediaAssetId);
    if (new Set(mediaIds).size !== mediaIds.length) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['practice', index, 'starterMaterials'], message: 'DUPLICATE_PRACTICE_MEDIA' });
    }
  });
});

export const CreatorContentDocumentSchema = creatorContentSchema;

export type CreatorContentLesson = z.infer<typeof lessonSchema>;
export type CreatorContentPractice = z.infer<typeof practiceSchema>;
export type CreatorContentDocument = z.infer<typeof creatorContentSchema>;
export type CreatorContentPracticeLearningView = Omit<CreatorContentPractice, 'solution'> & {
  sourceCourseVersionId?: string;
  sourceLessonVersionId?: string;
  solutionAvailable: boolean;
  selfChecked: boolean;
  solutionViewed: boolean;
};
export type CreatorContentLearningDocument = Omit<CreatorContentDocument, 'practice'> & {
  practice: CreatorContentPracticeLearningView[];
};

export class CreatorContentContractError extends Error {
  constructor(readonly code: string, message: string) {
    super(`${code}: ${message}`);
    this.name = 'CreatorContentContractError';
  }
}

export function parseCreatorContentDocument(value: unknown): CreatorContentDocument {
  const parsed = creatorContentSchema.safeParse(value);
  if (parsed.success) return parsed.data;

  const issue = parsed.error.issues[0];
  const path = issue.path.join('.');
  const code = issue.message.startsWith('DUPLICATE_')
    ? issue.message
    : path === 'priceVnd'
      ? 'INVALID_PRICE'
      : path.endsWith('mediaAssetId')
        ? 'INVALID_MEDIA_ID'
        : issue.code === z.ZodIssueCode.unrecognized_keys
          ? 'UNKNOWN_FIELDS'
          : 'INVALID_CONTENT';
  throw new CreatorContentContractError(code, issue.message || `Invalid field: ${path}`);
}

/** A line bound to the immutable Content version chosen when a path is purchased. */
export interface CreatorLearningPathPurchaseLine {
  contentId: string;
  courseId: string;
  courseVersionId: string;
  priceVnd: number;
  disposition: 'PURCHASE' | 'ALREADY_OWNED' | 'FREE';
}

/** Frozen course/content selection and commercial values for one completed path order. */
export interface CreatorLearningPathPurchaseManifest {
  pathId: string;
  pathRevision: number;
  pathFingerprint: string;
  creatorId: string;
  currency: 'VND';
  totalPriceVnd: number;
  lines: CreatorLearningPathPurchaseLine[];
}

export interface CreatorContentLearningAnalyticsDto {
  from: string;
  to: string;
  days: 7 | 30 | 90;
  timeZone: 'Asia/Bangkok';
  dailySeries: Array<{ date: string; enrollments: number; contentStarts: number }>;
  contents: Array<{
    contentId: string;
    title: string;
    slug: string;
    versions: Array<{
      courseVersionId: string;
      isCurrent: boolean;
      startedLearners: number;
      completedLearners: number;
      questionCount: number;
      unansweredQuestionCount: number;
    }>;
  }>;
  topics: Array<{ topic: string; questionCount: number; unansweredQuestionCount: number }>;
  questions: Array<{
    id: string;
    contentId: string;
    courseVersionId: string;
    title: string;
    topic: string;
    tags: string[];
    isAnswered: boolean;
    answerCount: number;
    creatorAnswerId: string | null;
    createdAt: string;
    privateNote: string | null;
  }>;
}

export interface CreatorQaInboxQuestionDto {
  creatorPathTitle?: string | null;
  lastOfficialAnswerAt?: string | null;
  id: string;
  courseId: string;
  courseVersionId: string | null;
  creatorPathId: string | null;
  creatorPathRevision: number | null;
  lessonId: string | null;
  courseTitle: string | null;
  lessonTitle: string | null;
  title: string;
  content: string;
  userName?: string;
  createdAt: string;
  state: QaBusinessState;
  permissions: QaPermissions;
  effectiveQaEnabled: boolean;
  lockedAt: string | null;
  isUnread: boolean;
  answerCount: number;
  lastActivityAt: string;
  videoTimestampSeconds: number | null;
  isAnswered: boolean;
  answers: Array<{
    id: string;
    content: string;
    isOfficialAnswer: boolean;
    isCreator?: boolean;
    isInstructor?: boolean;
    userRole: string;
    userName?: string;
    createdAt: string;
  }>;
}

export type QaBusinessState = 'PENDING' | 'ANSWERED' | 'FOLLOW_UP' | 'RESOLVED' | 'CLOSED';

export interface QaPermissions {
  canView: boolean;
  canAsk: boolean;
  canReply: boolean;
  canFollowUp: boolean;
  canResolve: boolean;
  canReopen: boolean;
  canClose: boolean;
  canModerate: boolean;
  canCreateOfficialAnswer: boolean;
  canManagePrivateNotes: boolean;
  canCreateFaq: boolean;
  canReadHistory: boolean;
}

export interface QaHistoryItemDto {
  id: string;
  eventType: string;
  actorId: string;
  actorName?: string | null;
  fromState: QaBusinessState | null;
  toState: QaBusinessState | null;
  createdAt: string;
}

export interface QaQuestionDto extends CreatorQaInboxQuestionDto {
  userId: string;
  answersPagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface QaQuestionListDto {
  items: CreatorQaInboxQuestionDto[];
  status: string;
  effectiveQaEnabled: boolean | null;
  permissions: QaPermissions;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface CreatorQaQuestionNoteDto {
  questionId: string;
  note: string | null;
  updatedAt: string | null;
}

export interface CreatorQaReplyTemplateDto {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorQaInboxDto {
  courses: Array<{ id: string; title: string }>;
  counts: {
    all: number;
    unanswered: number;
    answered: number;
    resolved: number;
    closed: number;
    moderation: number;
    unread: number;
  };
  statistics: {
    total: number;
    needsReply: number;
    resolved: number;
    averageResponseSeconds: number | null;
  };
  questions: CreatorQaInboxQuestionDto[];
  pinnedQuestion: CreatorQaInboxQuestionDto | null;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface ContentSourceReference {
  title: string;
  uri: string;
  owner?: string;
  version?: string;
  locator?: string;
  accessedAt?: string;
}

export interface StudyGuide {
  schemaVersion: 1;
  coreIdeas: string[];
  deepStudyPrompts: string[];
  quizCountReason?: string;
}

export interface CreatorResource {
  key: string;
  title: string;
  kind: 'FILE' | 'CODE' | 'LINK';
  description?: string;
  uri?: string;
  mediaAssetId?: string;
}

export interface CreatorContentSnapshot {
  schemaVersion: 1;
  format: 'SINGLE_VIDEO';
  primaryLessonKey: string;
  tips: string[];
  resources: CreatorResource[];
  sources: ContentSourceReference[];
  support: { mode: 'NONE' | 'INCLUDED'; types?: Array<'QA_QUESTION'>; termsSummary?: string };
}

/** Sanitized exact-version metadata; it does not grant access to resource bodies. */
export interface CreatorResourceManifest {
  courseId: string;
  slug: string;
  title: string;
  courseVersionId: string;
  versionNumber: number;
  publicationStatus: 'PUBLISHED' | 'RETIRED';
  saleStatus: 'OPEN' | 'STOPPED';
  servingStatus: 'AVAILABLE' | 'UNAVAILABLE';
  discoveryStatus: 'VISIBLE' | 'REMOVED';
  price: number;
  access: 'FREE' | 'ENROLLMENT_REQUIRED';
  newSelectable: boolean;
  retainedDeliverable: boolean;
  selectionReason: string | null;
  resources: Array<{
    resourceKey: string;
    kind: CreatorResource['kind'];
    title: string;
    summary: string | null;
  }>;
}

export function isSingleVideoContent(value: unknown): value is CreatorContentSnapshot {
  if (!value || typeof value !== 'object') return false;
  const content = value as Partial<CreatorContentSnapshot>;
  return content.schemaVersion === 1 && content.format === 'SINGLE_VIDEO'
    && typeof content.primaryLessonKey === 'string' && content.primaryLessonKey.length > 0
    && Array.isArray(content.tips) && Array.isArray(content.resources) && Array.isArray(content.sources)
    && (content.support?.mode === 'NONE' || content.support?.mode === 'INCLUDED');
}

/** Explicit malformed metadata fails closed; only absent metadata is legacy. */
export function creatorAllowsDedicatedQa(value: unknown, supportPromise?: unknown): boolean {
  const contentPolicy = value === null || value === undefined
    ? undefined
    : isSingleVideoContent(value)
      ? value.support.mode === 'INCLUDED'
        && Array.isArray(value.support.types) && value.support.types.includes('QA_QUESTION')
        && typeof value.support.termsSummary === 'string' && value.support.termsSummary.trim().length > 0
      : false;
  const promisePolicy = supportPromise === null || supportPromise === undefined
    ? undefined
    : Boolean(supportPromise && typeof supportPromise === 'object' && !Array.isArray(supportPromise)
      && (supportPromise as { hasDirectSupport?: unknown }).hasDirectSupport === true
      && Array.isArray((supportPromise as { supportedTypes?: unknown }).supportedTypes)
      && (supportPromise as { supportedTypes: unknown[] }).supportedTypes.includes('QA_QUESTION'));

  if (contentPolicy !== undefined && promisePolicy !== undefined) {
    return contentPolicy && promisePolicy;
  }
  return contentPolicy ?? promisePolicy ?? true;
}

export function isCertificateEligible(policy: { schemaVersion?: number; certificateEligible?: boolean }): boolean {
  const version = policy.schemaVersion ?? 1;
  return version === 1 ? policy.certificateEligible !== false : version === 2 && policy.certificateEligible === true;
}
