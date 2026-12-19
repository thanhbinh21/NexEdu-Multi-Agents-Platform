import { z } from 'zod';

export interface CreatorLearningPathCourseEntry {
  id: string;
  kind: 'COURSE';
  courseId: string;
  context: string;
}

export interface CreatorLearningPathSystemItemEntry {
  id: string;
  kind: 'SYSTEM_ITEM';
  itemId: string;
  context: string;
}

export interface CreatorLearningPathExternalEntry {
  id: string;
  kind: 'EXTERNAL_FREE';
  url: string;
  title: string;
  context: string;
}

export interface CreatorLearningPathContentEntry {
  id: string;
  kind: 'CONTENT';
  contentId: string;
  context: string;
}

export type CreatorLearningPathEntry =
  | CreatorLearningPathCourseEntry
  | CreatorLearningPathSystemItemEntry
  | CreatorLearningPathExternalEntry
  | CreatorLearningPathContentEntry;

export interface CreatorLearningPathStage {
  id: string;
  title: string;
  description?: string;
  entries: CreatorLearningPathEntry[];
}

export const CREATOR_PATH_MAX_LEARNING_OUTCOMES = 20;
export const CREATOR_PATH_MAX_LEARNING_OUTCOME_LENGTH = 300;

/** A versioned, reference-only Creator path document owned by Course service. */
export interface CreatorLearningPathDocument {
  /** Omitted documents are legacy; schemaVersion 2 paths contain Creator Content only. */
  schemaVersion?: 2;
  /** Missing on historical documents; new Content-only paths use one fixed Path offer. */
  pricingModel?: 'PATH_FIXED';
  /** Required with pricingModel PATH_FIXED. VND, including explicit zero for a free Path. */
  priceVnd?: number;
  /** Omitted means the first Content in published stage/entry order. */
  trialContentId?: string;
  learningMode?: 'FREE' | 'SEQUENTIAL';
  title: string;
  description: string;
  goal: string;
  targetAudience: string;
  /** Optional, added after legacy paths used prerequisites for input requirements. */
  learningOutcomes?: string[];
  prerequisites: string[];
  estimatedHours: number | null;
  thumbnailMediaId?: string;
  /** Present only in a review or published snapshot. */
  thumbnailUrl?: string;
  stages: CreatorLearningPathStage[];
}

export interface CreatorLearningPathCommandInput {
  commandId: string;
  expectedRevision: number;
}

export interface CreatorLearningPathOwnerDto {
  /** A historical offer was resolved for editing and must be saved before publish. */
  offerNeedsSave?: boolean;
  id: string;
  slug: string;
  creatorId: string;
  /** Null keeps legacy Content-level Q&A policy until the Creator chooses a Path override. */
  qaEnabled?: boolean | null;
  qaConfigurationRevision?: number;
  status: 'DRAFT' | 'SUBMITTED' | 'CHANGES_REQUESTED' | 'REJECTED' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED' | 'DELETED';
  moderationStatus: CreatorLearningPathModerationStatus;
  moderationVersion: number;
  moderationReason: string | null;
  moderatedBy: string | null;
  moderatedAt: string | null;
  draftRevision: number;
  /** Fingerprint of the parsed draft; null only when a legacy draft cannot be parsed. */
  draftFingerprint: string | null;
  document: CreatorLearningPathDocument;
  thumbnailUrl?: string | null;
  canDelete?: boolean;
  publicRevision: number | null;
  publicFingerprint: string | null;
  archivedAt: string | null;
  updatedAt: string;
  latestSubmission?: {
    id: string;
    status: string;
    revision: number;
    draftRevision: number;
    fingerprint: string;
    reason: string | null;
  } | null;
}

/** Owner-verified exact Path context used by Learning to authorize Q&A in a Path. */
export interface CreatorPathQaContextDto {
  pathId: string;
  pathRevision: number;
  qaConfigurationRevision: number;
  creatorId: string;
  membershipValid: boolean;
  courseId: string;
  courseVersionId: string;
  qaEnabled: boolean | null;
  actorCanManage: boolean;
}

export interface CreatorLearningPathQaConfigurationDto {
  pathId: string;
  qaEnabled: boolean | null;
  qaConfigurationRevision: number;
}

export interface CreatorLearningPathQaConfigurationInput {
  commandId: string;
  expectedQaConfigurationRevision: number;
  enabled: boolean | null;
}

export type CreatorLearningPathModerationStatus = 'VISIBLE' | 'HIDDEN';
export type CreatorLearningPathModerationAction = 'HIDE' | 'UNHIDE';

export type CreatorLearningPathPublishInput = CreatorLearningPathCommandInput & {
  expectedFingerprint: string;
};

export interface CreatorLearningPathModerationDto {
  moderationStatus: CreatorLearningPathModerationStatus;
  moderationVersion: number;
  moderationReason: string | null;
  moderatedBy: string | null;
  moderatedAt: string | null;
}

export interface CreatorLearningPathPublicationDto {
  id: string;
  revision: number;
  draftRevision: number;
  fingerprint: string;
  snapshot: CreatorLearningPathDocument;
  publishedBy: string;
  publishedAt: string;
}

export interface CreatorLearningPathModerationHistoryDto {
  id: string;
  pathId: string;
  action: CreatorLearningPathModerationAction;
  fromStatus: CreatorLearningPathModerationStatus;
  toStatus: CreatorLearningPathModerationStatus;
  moderationVersion: number;
  reason: string;
  actorId: string;
  createdAt: string;
  commandId: string;
}

export interface CreatorLearningPathAdminListItemDto extends CreatorLearningPathModerationDto {
  id: string;
  slug: string;
  title: string;
  creatorId: string;
  creatorName: string | null;
  creatorAvatar: string | null;
  contentCount: number;
  learningMode: 'FREE' | 'SEQUENTIAL';
  priceVnd: number | null;
  status: CreatorLearningPathOwnerDto['status'];
  publicRevision: number | null;
  publicFingerprint: string | null;
  publishedAt: string | null;
  archivedAt: string | null;
  adminHiddenAt: string | null;
  openFeedbackCount: number;
}

export interface CreatorLearningPathAdminListDto {
  items: CreatorLearningPathAdminListItemDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  summary: { publishedCount: number; hiddenCount: number; openFeedbackCount: number };
}

export interface CreatorLearningPathAdminDetailDto {
  path: CreatorLearningPathAdminListItemDto & { publicSnapshot: CreatorLearningPathDocument | null };
  publicationHistory: CreatorLearningPathPublicationDto[];
  moderationHistory: CreatorLearningPathModerationHistoryDto[];
  submissionHistory: CreatorLearningPathSubmissionHistoryDto[];
  feedbackThreads: CreatorPathFeedbackThreadDto[];
}

export interface CreatorLearningPathSubmissionHistoryDto {
  id: string;
  pathId: string;
  submittedBy: string;
  draftRevision: number;
  fingerprint: string;
  snapshot: CreatorLearningPathDocument;
  revision: number;
  status: string;
  reason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface CreatorLearningPathAdminModerationInput {
  commandId: string;
  expectedModerationVersion: number;
  action: CreatorLearningPathModerationAction;
  reason: string;
}

export type CreatorPathFeedbackStatus = 'WAITING_CREATOR' | 'WAITING_ADMIN' | 'RESOLVED';
export type CreatorPathFeedbackReportState = 'OPEN' | 'UPDATED';

export interface CreatorPathFeedbackMessageDto {
  id: string;
  authorId: string;
  authorRole: 'CREATOR' | 'ADMIN';
  message: string;
  reportUpdated: boolean;
  updatedPublicRevision: number | null;
  createdAt: string;
}

export interface CreatorPathFeedbackThreadDto {
  id: string;
  pathId: string;
  pathSlug: string;
  pathTitle: string;
  creatorId: string;
  subject: string;
  status: CreatorPathFeedbackStatus;
  publicRevision: number;
  publicFingerprint: string;
  reportState: CreatorPathFeedbackReportState;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  messages: CreatorPathFeedbackMessageDto[];
}

export interface CreatorPathFeedbackThreadCreateInput {
  commandId: string;
  expectedPublicRevision: number;
  subject: string;
  message: string;
}

export interface CreatorPathFeedbackReplyInput {
  commandId: string;
  message: string;
  reportUpdated?: boolean;
  updatedPublicRevision?: number;
}

export interface CreatorPathFeedbackResolveInput {
  commandId: string;
  status: 'RESOLVED';
}

export interface CreatorPathFeedbackAdminListDto {
  items: CreatorPathFeedbackThreadDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export const creatorPathThumbnailInputSchema = z.object({
  requestId: z.string().uuid(),
  expectedRevision: z.number().int().min(0).max(2_147_483_647),
  title: z.string().trim().min(3).max(150).regex(/^[^\u0000-\u001f\u007f]+$/u),
}).strict();
export type CreatorPathThumbnailInput = z.infer<typeof creatorPathThumbnailInputSchema>;

export const CREATOR_PATH_THUMBNAIL_MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
export const creatorPathThumbnailImageSchema = z.object({
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  imageBase64: z.string().min(16).max(CREATOR_PATH_THUMBNAIL_MAX_RESPONSE_BYTES - 1024)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/u).refine((value) => value.length % 4 === 0),
}).strict();
export type CreatorPathThumbnailImage = z.infer<typeof creatorPathThumbnailImageSchema>;

export interface CreatorPathLearningAnalyticsDto {
  from: string;
  to: string;
  days: 7 | 30 | 90;
  paths: Array<{
    pathId: string;
    pathRevision: number;
    title: string;
    startedLearners: number;
    completedLearners: number;
  }>;
}

export interface CreatorLearningPathReferencesDto {
  courses: Array<{ id: string; title: string; slug: string; price: number; thumbnailUrl?: string | null }>;
  contents: Array<{
    id: string;
    title: string;
    slug: string;
    price: number;
    courseVersionId: string | null;
    thumbnailUrl?: string | null;
    contentFormat?: 'VIDEO' | 'ARTICLE' | null;
  }>;
  items: Array<{ id: string; title: string; href: string }>;
}

export interface CreatorLearningPathPublicEntryView {
  id: string;
  kind: 'COURSE' | 'SYSTEM_ITEM' | 'EXTERNAL_FREE' | 'CONTENT';
  title: string;
  context: string;
  contentId?: string;
  courseVersionId?: string;
  /** Stable lesson key inside the exact published Content version. */
  lessonKey?: string;
  href: string | null;
  availability: 'AVAILABLE' | 'UNAVAILABLE';
  access: 'FREE' | 'PAID' | 'EXTERNAL' | 'UNKNOWN';
  price: number | null;
  reason: string | null;
}

export interface CreatorLearningPathPublicStageView {
  id: string;
  title: string;
  description?: string;
  entries: CreatorLearningPathPublicEntryView[];
}

export interface CreatorLearningPathPublicDto {
  id: string;
  slug: string;
  revision: number;
  creatorId: string;
  creatorName: string | null;
  creatorAvatar?: string | null;
  creatorProfileSlug?: string | null;
  schemaVersion?: 2;
  pricingModel?: 'PATH_FIXED';
  priceVnd?: number | null;
  trialContentId?: string | null;
  learningMode: 'FREE' | 'SEQUENTIAL';
  title: string;
  description: string;
  goal: string;
  targetAudience: string;
  /** What learners can expect to gain; absent on historical public snapshots. */
  learningOutcomes?: string[];
  prerequisites: string[];
  estimatedHours: number | null;
  thumbnailUrl?: string | null;
  stages: CreatorLearningPathPublicStageView[];
  publishedAt: string;
  fingerprint: string;
}

export type CreatorLearningPathPublicCardDto = Omit<CreatorLearningPathPublicDto, 'stages'> & {
  stageCount: number;
  stageTitles: string[];
  contentCount: number;
  freeContentCount: number;
  listedPrice: number | null;
};

export interface CreatorLearningPathPublicCardPageDto {
  items: CreatorLearningPathPublicCardDto[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  priceCounts: { all: number; free: number; paid: number };
}

export interface CreatorLearningPathPurchaseCatalog {
  pathId: string;
  pathSlug: string;
  pathRevision: number;
  pathFingerprint: string;
  creatorId: string;
  title: string;
  pricingModel: 'PATH_FIXED';
  priceVnd: number | null;
  trialContentId: string;
  learningMode: 'FREE' | 'SEQUENTIAL';
  contentOrder: string[];
  contents: Array<{
    contentId: string;
    courseVersionId: string | null;
    title: string;
    slug: string | null;
    available: boolean;
  }>;
}

export class CreatorLearningPathContractError extends Error {
  constructor(readonly code: string, message: string) {
    super(`${code}: ${message}`);
    this.name = 'CreatorLearningPathContractError';
  }
}

type RecordValue = Record<string, unknown>;

const ID_PATTERN = /^[A-Za-z0-9._:-]{1,160}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_PATTERN = /[\u0000-\u001f\u007f]/;
const DESCRIPTION_CONTROL_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const CREATOR_PATH_MAX_PRICE_VND = 1_000_000_000;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertKeys(value: RecordValue, keys: string[], path: string): void {
  const unknown = Object.keys(value).find((key) => !keys.includes(key));
  if (unknown) throw new CreatorLearningPathContractError('UNKNOWN_FIELDS', `${path}.${unknown} is not supported`);
}

function boundedText(value: unknown, field: string, min: number, max: number, allowEmpty = false, allowNewlinesAndTabs = false): string {
  if (typeof value !== 'string') throw new CreatorLearningPathContractError('INVALID_TEXT', `${field} must be text`);
  const trimmed = value.trim();
  const hasUnsafeControls = (allowNewlinesAndTabs ? DESCRIPTION_CONTROL_PATTERN : CONTROL_PATTERN).test(value);
  if ((!allowEmpty && trimmed.length < min) || trimmed.length > max || hasUnsafeControls) {
    throw new CreatorLearningPathContractError('INVALID_TEXT', `${field} must contain ${min} to ${max} safe characters`);
  }
  return value;
}

function boundedId(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
    throw new CreatorLearningPathContractError('INVALID_ID', `${field} is invalid`);
  }
  return value;
}

function publicHttpsUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2_048) {
    throw new CreatorLearningPathContractError('INVALID_EXTERNAL_URL', 'External links must be public HTTPS URLs');
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new CreatorLearningPathContractError('INVALID_EXTERNAL_URL', 'External links must be public HTTPS URLs');
  }
  const host = parsed.hostname.toLowerCase();
  const ipv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
  if (parsed.protocol !== 'https:' || !host.includes('.') || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || ipv4 || parsed.username || parsed.password) {
    throw new CreatorLearningPathContractError('INVALID_EXTERNAL_URL', 'External links must be public HTTPS URLs');
  }
  return value;
}

function safeThumbnailUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2_048) {
    throw new CreatorLearningPathContractError('INVALID_THUMBNAIL', 'Thumbnail URL is invalid');
  }
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
    return value;
  } catch {
    throw new CreatorLearningPathContractError('INVALID_THUMBNAIL', 'Thumbnail URL is invalid');
  }
}

function parseEntry(value: unknown, path: string, draft: boolean): CreatorLearningPathEntry {
  if (!isRecord(value)) throw new CreatorLearningPathContractError('INVALID_ENTRY', `${path} must be an object`);
  const id = boundedId(value.id, `${path}.id`);
  const context = boundedText(value.context, `${path}.context`, 1, 1_000, draft);
  if (value.kind === 'CONTENT') {
    assertKeys(value, ['id', 'kind', 'contentId', 'context'], path);
    if (typeof value.contentId !== 'string' || !UUID_PATTERN.test(value.contentId)) {
      throw new CreatorLearningPathContractError('INVALID_CONTENT_REFERENCE', `${path}.contentId must be a Content UUID`);
    }
    return { id, kind: 'CONTENT', contentId: value.contentId, context };
  }
  if (value.kind === 'COURSE') {
    assertKeys(value, ['id', 'kind', 'courseId', 'context'], path);
    if (typeof value.courseId !== 'string' || !UUID_PATTERN.test(value.courseId)) {
      throw new CreatorLearningPathContractError('INVALID_COURSE_REFERENCE', `${path}.courseId must be a course UUID`);
    }
    return { id, kind: 'COURSE', courseId: value.courseId, context };
  }
  if (value.kind === 'SYSTEM_ITEM') {
    assertKeys(value, ['id', 'kind', 'itemId', 'context'], path);
    return { id, kind: 'SYSTEM_ITEM', itemId: boundedId(value.itemId, `${path}.itemId`), context };
  }
  if (value.kind === 'EXTERNAL_FREE') {
    assertKeys(value, ['id', 'kind', 'url', 'title', 'context'], path);
    return {
      id,
      kind: 'EXTERNAL_FREE',
      url: publicHttpsUrl(value.url),
      title: boundedText(value.title, `${path}.title`, 1, 200),
      context,
    };
  }
  throw new CreatorLearningPathContractError('INVALID_ENTRY_KIND', `${path}.kind is not supported`);
}

export function parseCreatorLearningPathDocument(value: unknown, { draft = false }: { draft?: boolean } = {}): CreatorLearningPathDocument {
  if (!isRecord(value)) throw new CreatorLearningPathContractError('INVALID_DOCUMENT', 'document must be an object');
  assertKeys(value, ['schemaVersion', 'pricingModel', 'priceVnd', 'trialContentId', 'learningMode', 'title', 'description', 'goal', 'targetAudience', 'learningOutcomes', 'prerequisites', 'estimatedHours', 'thumbnailMediaId', 'thumbnailUrl', 'stages'], 'document');
  if (value.schemaVersion !== undefined && value.schemaVersion !== 2) {
    throw new CreatorLearningPathContractError('INVALID_SCHEMA_VERSION', 'Only Creator path schema version 2 is supported for new documents');
  }
  if (value.pricingModel !== undefined && (value.schemaVersion !== 2 || value.pricingModel !== 'PATH_FIXED')) {
    throw new CreatorLearningPathContractError('INVALID_PRICING_MODEL', 'Only Content-only Paths may use the PATH_FIXED pricing model');
  }
  let priceVnd: number | undefined;
  if (value.priceVnd !== undefined) {
    if (value.pricingModel !== 'PATH_FIXED' || !Number.isSafeInteger(value.priceVnd)
      || Number(value.priceVnd) < 0 || Number(value.priceVnd) > CREATOR_PATH_MAX_PRICE_VND) {
      throw new CreatorLearningPathContractError('INVALID_PATH_PRICE', 'priceVnd must be an integer VND amount for a PATH_FIXED offer');
    }
    priceVnd = Number(value.priceVnd);
  }
  if (value.pricingModel === 'PATH_FIXED' && priceVnd === undefined) {
    throw new CreatorLearningPathContractError('PATH_PRICE_REQUIRED', 'An explicit VND price is required for a PATH_FIXED offer');
  }
  let trialContentId: string | undefined;
  if (value.trialContentId !== undefined) {
    if (value.schemaVersion !== 2 || typeof value.trialContentId !== 'string' || !UUID_PATTERN.test(value.trialContentId)) {
      throw new CreatorLearningPathContractError('INVALID_TRIAL_CONTENT', 'trialContentId must be a Content UUID on a Content-only Path');
    }
    trialContentId = value.trialContentId;
  }
  const learningMode = value.learningMode === undefined ? 'FREE' : value.learningMode;
  if (learningMode !== 'FREE' && learningMode !== 'SEQUENTIAL') {
    throw new CreatorLearningPathContractError('INVALID_LEARNING_MODE', 'learningMode must be FREE or SEQUENTIAL');
  }
  let learningOutcomes: string[] | undefined;
  if (value.learningOutcomes !== undefined) {
    if (!Array.isArray(value.learningOutcomes) || value.learningOutcomes.length > CREATOR_PATH_MAX_LEARNING_OUTCOMES) {
      throw new CreatorLearningPathContractError('INVALID_LEARNING_OUTCOMES', `learningOutcomes must contain at most ${CREATOR_PATH_MAX_LEARNING_OUTCOMES} entries`);
    }
    learningOutcomes = value.learningOutcomes.map((entry, index) =>
      boundedText(entry, `learningOutcomes[${index}]`, 1, CREATOR_PATH_MAX_LEARNING_OUTCOME_LENGTH, draft));
  }
  if (!Array.isArray(value.prerequisites) || value.prerequisites.length > 20) {
    throw new CreatorLearningPathContractError('INVALID_PREREQUISITES', 'prerequisites must contain at most 20 entries');
  }
  const prerequisites = value.prerequisites.map((entry, index) => boundedText(entry, `prerequisites[${index}]`, 1, 300, draft));
  if (!Array.isArray(value.stages) || value.stages.length > 50) {
    throw new CreatorLearningPathContractError('INVALID_STAGES', 'stages must contain at most 50 entries');
  }
  let entryCount = 0;
  const seenIds = new Set<string>();
  const stages = value.stages.map((stageValue, index): CreatorLearningPathStage => {
    const path = `stages[${index}]`;
    if (!isRecord(stageValue)) throw new CreatorLearningPathContractError('INVALID_STAGE', `${path} must be an object`);
    assertKeys(stageValue, ['id', 'title', 'description', 'entries'], path);
    const id = boundedId(stageValue.id, `${path}.id`);
    const title = boundedText(stageValue.title, `${path}.title`, 1, 200, draft);
    const description = stageValue.description === undefined ? undefined : boundedText(stageValue.description, `${path}.description`, 0, 1_000, true);
    if (!Array.isArray(stageValue.entries) || stageValue.entries.length > 50) {
      throw new CreatorLearningPathContractError('INVALID_ENTRIES', `${path}.entries must contain at most 50 entries`);
    }
    const entries = stageValue.entries.map((entry, entryIndex) => parseEntry(entry, `${path}.entries[${entryIndex}]`, draft));
    entryCount += entries.length;
    if (entryCount > 200) throw new CreatorLearningPathContractError('PATH_TOO_LARGE', 'A path may contain at most 200 entries');
    for (const item of [{ id }, ...entries]) {
      if (seenIds.has(item.id)) throw new CreatorLearningPathContractError('DUPLICATE_ID', `Stable IDs must be unique: ${item.id}`);
      seenIds.add(item.id);
    }
    return { id, title, ...(description === undefined ? {} : { description }), entries };
  });
  if (value.schemaVersion === 2 && stages.some((stage) => stage.entries.some((entry) => entry.kind !== 'CONTENT'))) {
    throw new CreatorLearningPathContractError('CONTENT_PATH_ENTRY_REQUIRED', 'New Creator paths may contain only Creator Content');
  }
  if (trialContentId && !stages.some((stage) => stage.entries.some((entry) => entry.kind === 'CONTENT' && entry.contentId === trialContentId))) {
    throw new CreatorLearningPathContractError('TRIAL_CONTENT_NOT_IN_PATH', 'The selected trial Content must belong to the Path');
  }
  let estimatedHours: number | null;
  if (value.estimatedHours === null) estimatedHours = null;
  else if (typeof value.estimatedHours === 'number' && Number.isFinite(value.estimatedHours) && value.estimatedHours >= 0 && value.estimatedHours <= 10_000) estimatedHours = value.estimatedHours;
  else throw new CreatorLearningPathContractError('INVALID_ESTIMATE', 'estimatedHours must be null or from 0 to 10000');
  const thumbnailMediaId = value.thumbnailMediaId === undefined
    ? undefined
    : UUID_PATTERN.test(String(value.thumbnailMediaId))
      ? String(value.thumbnailMediaId)
      : (() => { throw new CreatorLearningPathContractError('INVALID_THUMBNAIL', 'Thumbnail media reference is invalid'); })();
  const thumbnailUrl = value.thumbnailUrl === undefined ? undefined : safeThumbnailUrl(value.thumbnailUrl);

  return {
    ...(value.schemaVersion === 2 ? { schemaVersion: 2 as const } : {}),
    ...(value.pricingModel === 'PATH_FIXED' ? { pricingModel: 'PATH_FIXED' as const, priceVnd: priceVnd! } : {}),
    ...(trialContentId ? { trialContentId } : {}),
    learningMode,
    title: boundedText(value.title, 'title', 3, 150, draft),
    description: boundedText(value.description, 'description', 0, 2_000, true, true),
    goal: boundedText(value.goal, 'goal', 0, 1_000, true),
    targetAudience: boundedText(value.targetAudience, 'targetAudience', 0, 1_000, true),
    ...(learningOutcomes === undefined ? {} : { learningOutcomes }),
    prerequisites,
    estimatedHours,
    ...(thumbnailMediaId ? { thumbnailMediaId } : {}),
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    stages,
  };
}

export function resolveCreatorPathTrialContentId(document: CreatorLearningPathDocument): string | null {
  if (document.trialContentId) return document.trialContentId;
  for (const stage of document.stages) {
    for (const entry of stage.entries) {
      if (entry.kind === 'CONTENT') return entry.contentId;
    }
  }
  return null;
}

export function validateCreatorLearningPathForSubmission(value: unknown): CreatorLearningPathDocument {
  const document = parseCreatorLearningPathDocument(value);
  const entryCount = document.stages.reduce((total, stage) => total + stage.entries.length, 0);
  if (entryCount === 0 || document.stages.some((stage) => stage.entries.length === 0)) {
    throw new CreatorLearningPathContractError('PATH_CONTENT_REQUIRED', 'Add at least one entry to every stage before submitting');
  }
  if (document.schemaVersion === 2 && document.stages.some((stage) => stage.entries.some((entry) => entry.kind !== 'CONTENT'))) {
    throw new CreatorLearningPathContractError('CONTENT_PATH_ENTRY_REQUIRED', 'New Creator paths may contain only Creator Content');
  }
  if (document.schemaVersion === 2 && (document.pricingModel !== 'PATH_FIXED' || document.priceVnd === undefined)) {
    throw new CreatorLearningPathContractError('PATH_PRICE_REQUIRED', 'Set an explicit VND price for this Creator Path before publishing');
  }
  return document;
}
