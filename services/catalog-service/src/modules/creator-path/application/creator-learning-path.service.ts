import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  CreatorLearningPathDocument,
  CreatorLearningPathOwnerDto,
  CreatorLearningPathQaConfigurationDto,
  CreatorLearningPathQaConfigurationInput,
  CreatorLearningPathPurchaseCatalog,
  CreatorLearningPathPublicDto,
  CreatorLearningPathPublicCardDto,
  CreatorLearningPathReferencesDto,
  CreatorLearningPathPublishInput,
  CreatorPathQaContextDto,
  CreatorPathThumbnailImage,
  CreatorPathThumbnailInput,
} from '@lms/types';
import { CreatorContentDocumentSchema, parseCreatorContentDocument } from '@lms/types';
import { readRuntimeSystemConfig } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { Prisma } from '../../../generated/prisma/index.js';
import { fetchInternalUsersBatch, fetchPublicCreators, checkCreatorMutationEligibility, resolveCreatorAvatar } from '../../../infrastructure/clients/auth-client.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { CourseVersionService } from '../../course/application/course-version.service.js';
import { RoadmapService } from '../../roadmap-catalog/application/roadmap.service.js';
import { enqueueCourseNotificationIntent } from '../../../infrastructure/messaging/notification-outbox/notification-outbox.js';
import { fetchInternalMediaReadiness, type InternalMediaReadiness } from '../../../infrastructure/clients/media-client.js';
import { requestCreatorPathThumbnail } from '../../../infrastructure/clients/ai-creator-path-thumbnail-client.js';
import {
  parseCreatorLearningPathDocument,
  resolveCreatorPathTrialContentId,
  validateCreatorLearningPathForSubmission,
} from '@lms/types';

type Actor = { id: string; role: string; traceId: string };
type PublicPathAuthor = { creatorName: string | null; creatorAvatar: string | null; creatorProfileSlug?: string | null };
type CreateInput = { commandId: string; expectedRevision: number; document: unknown };
type SaveInput = { commandId: string; expectedRevision: number; document: unknown };
type SubmitInput = { commandId: string; expectedRevision: number };
type ReviewInput = {
  commandId: string;
  submissionId: string;
  expectedRevision: number;
  expectedFingerprint: string;
  decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
  reason: string;
};
type PublishInput = CreatorLearningPathPublishInput;
type ArchiveInput = { commandId: string; expectedRevision: number; reason: string };
type CreatorPathQaContextInput = {
  pathId: string;
  revision: number;
  courseId: string;
  courseVersionId: string;
  actorId: string;
  actorRole: string;
};
type PathRecord = {
  id: string;
  slug: string;
  creatorId: string;
  status: string;
  draftDocument: unknown;
  draftRevision: number;
  publicSnapshot: unknown | null;
  publicRevision: number | null;
  publicFingerprint: string | null;
  publishedAt: Date | null;
  archivedAt: Date | null;
  qaEnabled: boolean | null;
  qaConfigurationRevision: number;
  moderationStatus?: string;
  moderationVersion?: number;
  moderationReason?: string | null;
  moderatedBy?: string | null;
  moderatedAt?: Date | null;
  updatedAt: Date;
};

export class CreatorLearningPathError extends Error {
  constructor(readonly code: string, readonly statusCode: number, message: string) {
    super(`${code}: ${message}`);
    this.name = 'CreatorLearningPathError';
  }
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
}

function hash(value: unknown): string {
  return crypto.createHash('sha256').update(canonical(value)).digest('hex');
}

function safeSlug(value: string): string {
  const base = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72);
  return base || 'creator-path';
}

function ownerView(path: PathRecord, thumbnailUrl: string | null = null): CreatorLearningPathOwnerDto {
  const latest = (path as PathRecord & { submissions?: Array<{ id: string; status: string; revision: number; draftRevision: number; fingerprint: string; reason: string | null }> }).submissions?.[0];
  const document = path.draftDocument as { schemaVersion?: unknown } | null;
  let draftFingerprint: string | null = null;
  try { draftFingerprint = hash(parseDraftDocument(path.draftDocument)); } catch { /* Keep malformed legacy drafts readable; publish validation will reject them. */ }
  const canDelete = path.status !== 'DELETED' && document?.schemaVersion === 2
    && path.publishedAt === null && path.publicRevision === null
    && path.publicFingerprint === null && path.publicSnapshot === null;
  return {
    id: path.id,
    slug: path.slug,
    creatorId: path.creatorId,
    qaEnabled: path.qaEnabled ?? null,
    qaConfigurationRevision: path.qaConfigurationRevision ?? 0,
    status: path.status as CreatorLearningPathOwnerDto['status'],
    moderationStatus: (path.moderationStatus ?? 'VISIBLE') as CreatorLearningPathOwnerDto['moderationStatus'],
    moderationVersion: path.moderationVersion ?? 0,
    moderationReason: path.moderationReason ?? null,
    moderatedBy: path.moderatedBy ?? null,
    moderatedAt: path.moderatedAt?.toISOString() ?? null,
    draftRevision: path.draftRevision,
    draftFingerprint,
    document: path.draftDocument as CreatorLearningPathDocument,
    thumbnailUrl,
    canDelete,
    publicRevision: path.publicRevision,
    publicFingerprint: path.publicFingerprint,
    archivedAt: path.archivedAt?.toISOString() ?? null,
    updatedAt: path.updatedAt.toISOString(),
    latestSubmission: latest ? {
      id: latest.id, status: latest.status, revision: latest.revision, draftRevision: latest.draftRevision,
      fingerprint: latest.fingerprint, reason: latest.reason,
    } : null,
  };
}

function parseDraftDocument(value: unknown): CreatorLearningPathDocument {
  const parsed = parseCreatorLearningPathDocument(value, { draft: true });
  const draft = { ...parsed };
  delete draft.thumbnailUrl;
  return draft;
}

function safeMediaUrl(value: string | null | undefined): string | null {
  if (!value || value.length > 2_048) return null;
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? value : null;
  } catch {
    return null;
  }
}

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com']);
const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

function youtubeThumbnailUrl(videoUrl: string | null | undefined): string | null {
  if (!videoUrl || videoUrl.length > 2_048) return null;
  try {
    const parsed = new URL(videoUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;
    let id = '';
    if (host === 'youtu.be') {
      id = parsed.pathname.slice(1).split('/')[0] ?? '';
    } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
      id = parsed.pathname.split('/')[2] ?? '';
    } else {
      id = parsed.searchParams.get('v') ?? '';
    }
    return YOUTUBE_VIDEO_ID_PATTERN.test(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
  } catch {
    return null;
  }
}

type CourseVisualRow = {
  id: string;
  instructorId?: string;
  thumbnail?: string | null;
  authoringDraft?: unknown;
  chapters?: Array<{ lessons?: Array<{ mediaAssetId?: string | null; videoUrl?: string | null; sourceType?: string | null }> }>;
};

export function creatorContentPartialMissingFields(partial: unknown): string[] {
  const record = partial && typeof partial === 'object' && !Array.isArray(partial) ? partial as Record<string, unknown> : {};
  const values = record.values && typeof record.values === 'object' && !Array.isArray(record.values)
    ? record.values as Record<string, unknown>
    : {};
  const format = values.format;
  const source = format === 'VIDEO'
    ? values.videoKind === 'MEDIA'
      ? { kind: 'MEDIA', mediaAssetId: values.mediaAssetId }
      : { kind: 'YOUTUBE', url: values.youtubeUrl }
    : format === 'ARTICLE'
      ? values.articleSource === 'PDF'
        ? { kind: 'PDF', ...(values.pdf && typeof values.pdf === 'object' ? values.pdf as Record<string, unknown> : {}) }
        : { kind: 'TEXT', body: values.body }
      : {};
  const parsed = CreatorContentDocumentSchema.safeParse({
    title: values.title,
    description: values.description,
    lesson: { stableLessonKey: 'lesson:partial-content', title: values.title, format, source },
    attachments: Array.isArray(values.attachments) ? values.attachments : [],
    practice: Array.isArray(record.practices) ? record.practices.map((item, order) => ({ ...(item as Record<string, unknown>), order })) : [],
  });
  if (parsed.success) return ['draft'];
  const fields = new Set<string>();
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field === 'title') fields.add('title');
    else if (field === 'description') fields.add('description');
    else if (field === 'lesson') fields.add('mainContent');
    else if (field === 'attachments') fields.add('attachments');
    else if (field === 'practice') fields.add('practices');
  }
  return fields.size ? [...fields] : ['draft'];
}

function extractContentVisualSource(content: CourseVisualRow): {
  contentFormat: 'VIDEO' | 'ARTICLE' | null;
  mediaAssetId: string | null;
  youtubeUrl: string | null;
  courseThumbnail: string | null;
} {
  let contentFormat: 'VIDEO' | 'ARTICLE' | null = null;
  let mediaAssetId: string | null = null;
  let youtubeUrl: string | null = null;

  const draft = content.authoringDraft && typeof content.authoringDraft === 'object'
    ? (content.authoringDraft as Record<string, unknown>)
    : null;
  if (draft?.creatorContentDocument && typeof draft.creatorContentDocument === 'object') {
    try {
      const parsed = parseCreatorContentDocument(draft.creatorContentDocument);
      contentFormat = parsed.lesson.format;
      if (parsed.lesson.format === 'VIDEO') {
        if (parsed.lesson.source.kind === 'MEDIA') mediaAssetId = parsed.lesson.source.mediaAssetId;
        else if (parsed.lesson.source.kind === 'YOUTUBE') youtubeUrl = parsed.lesson.source.url;
      }
    } catch {
      const rawDoc = draft.creatorContentDocument as Record<string, unknown>;
      const lesson = rawDoc.lesson && typeof rawDoc.lesson === 'object' ? (rawDoc.lesson as Record<string, unknown>) : null;
      if (lesson?.format === 'VIDEO' || lesson?.format === 'ARTICLE') contentFormat = lesson.format;
      const source = lesson?.source && typeof lesson.source === 'object' ? (lesson.source as Record<string, unknown>) : null;
      if (source?.kind === 'MEDIA' && typeof source.mediaAssetId === 'string') mediaAssetId = source.mediaAssetId;
      if (source?.kind === 'YOUTUBE' && typeof source.url === 'string') youtubeUrl = source.url;
    }
  }

  const primaryLesson = content.chapters?.[0]?.lessons?.[0];
  if (primaryLesson) {
    if (!mediaAssetId && primaryLesson.mediaAssetId && primaryLesson.sourceType !== 'YOUTUBE') {
      mediaAssetId = primaryLesson.mediaAssetId;
      contentFormat ??= 'VIDEO';
    }
    if (!youtubeUrl && primaryLesson.videoUrl && primaryLesson.sourceType === 'YOUTUBE') {
      youtubeUrl = primaryLesson.videoUrl;
      contentFormat ??= 'VIDEO';
    }
  }

  return {
    contentFormat,
    mediaAssetId,
    youtubeUrl,
    courseThumbnail: safeMediaUrl(content.thumbnail),
  };
}

function resolveCourseVisualThumbnail(
  course: CourseVisualRow,
  assets: Map<string, InternalMediaReadiness>,
  ownerId: string,
): { thumbnailUrl: string | null; contentFormat: 'VIDEO' | 'ARTICLE' | null } {
  const source = extractContentVisualSource(course);
  if (course.instructorId && course.instructorId !== ownerId) {
    return { thumbnailUrl: null, contentFormat: source.contentFormat };
  }
  if (source.mediaAssetId) {
    const asset = assets.get(source.mediaAssetId);
    if (
      asset
      && asset.uploaderId === ownerId
      && asset.courseId === course.id
      && asset.type === 'VIDEO'
      && ['UPLOADED', 'PROCESSED'].includes(asset.status)
    ) {
      const signed = safeMediaUrl(asset.thumbnailUrl);
      if (signed) return { thumbnailUrl: signed, contentFormat: source.contentFormat };
    }
  }
  const yt = youtubeThumbnailUrl(source.youtubeUrl);
  if (yt) return { thumbnailUrl: yt, contentFormat: source.contentFormat };
  return { thumbnailUrl: source.courseThumbnail, contentFormat: source.contentFormat };
}

function assertCommand(commandId: string, expectedRevision: number): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(commandId)) {
    throw new BadRequestException('commandId must be a UUID');
  }
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision > 2_147_483_647) {
    throw new BadRequestException('expectedRevision must be a non-negative integer');
  }
}

function commandWasReused(): never {
  throw new ConflictException('COMMAND_REUSED: Command ID has already been executed with different parameters');
}

function qaConfigurationState(value: boolean | null): string {
  return value === null ? 'UNCONFIGURED' : value ? 'ENABLED' : 'DISABLED';
}

@Injectable()
export class CreatorLearningPathService {
  constructor(private readonly prisma: PrismaService, private readonly roadmaps: RoadmapService) {}

  private async assertEligible(actor: Actor): Promise<void> {
    const decision = await checkCreatorMutationEligibility(actor.id, actor.role, actor.traceId);
    if (decision.allowed) return;
    if (decision.statusCode === 503) throw new ServiceUnavailableException(decision.message);
    throw new ForbiddenException(decision.message);
  }

  private async findReceipt(actorId: string, commandId: string, operation: string, subjectId: string, requestHash: string) {
    const receipt = await this.prisma.creatorLearningPathCommand.findUnique({
      where: { actorId_commandId: { actorId, commandId } },
    });
    if (!receipt) return null;
    if (receipt.operation !== operation || receipt.subjectId !== subjectId || receipt.requestHash !== requestHash) commandWasReused();
    return receipt.result as Record<string, unknown>;
  }

  private async validateReferences(actorId: string, document: CreatorLearningPathDocument): Promise<void> {
    const entries = document.stages.flatMap((stage) => stage.entries);
    const courseIds = [...new Set(entries.filter((entry) => entry.kind === 'COURSE').map((entry) => entry.courseId))];
    if (courseIds.length) {
      const courses = await this.prisma.course.findMany({
        where: { id: { in: courseIds }, instructorId: actorId, creatorResourceKind: 'COURSE', status: 'PUBLISHED', discoveryStatus: 'VISIBLE' },
        select: { id: true },
      });
      const available = new Set(courses.map((course) => course.id));
      if (courseIds.some((id) => !available.has(id))) {
        throw new BadRequestException('COURSE_REFERENCE_INVALID: Only your currently published Courses can be added');
      }
    }
    const contentEntries = entries.filter((entry) => entry.kind === 'CONTENT');
    if (contentEntries.length) {
      if (new Set(contentEntries.map((entry) => entry.contentId)).size !== contentEntries.length) {
        throw new BadRequestException('CONTENT_REFERENCE_DUPLICATE: Mỗi Content chỉ được thêm một lần vào lộ trình.');
      }
      const contentIds = [...new Set(contentEntries.map((entry) => entry.contentId))];
      const contents = await this.prisma.course.findMany({
        where: {
          id: { in: contentIds },
          instructorId: actorId,
          status: { in: ['DRAFT', 'PUBLISHED'] },
          creatorResourceKind: 'CONTENT',
          creatorDeletedAt: null,
          discoveryStatus: 'VISIBLE',
        },
        select: { id: true },
      });
      const available = new Set(contents.map((content) => content.id));
      if (contentEntries.some((entry) => !available.has(entry.contentId))) {
        throw new BadRequestException('CONTENT_REFERENCE_INVALID: Chỉ chọn Content còn hiệu lực trong thư viện riêng của bạn.');
      }
    }
    const itemIds = [...new Set(entries.filter((entry) => entry.kind === 'SYSTEM_ITEM').map((entry) => entry.itemId))];
    const items = await Promise.all(itemIds.map((id) => this.roadmaps.getPublicItemReference(id)));
    if (items.some((item) => item === null)) {
      throw new BadRequestException('SYSTEM_ITEM_REFERENCE_INVALID: Choose a currently published canonical Item');
    }
  }

  /** A Path publishes a serving snapshot of its owner's library, never a standalone Content product. */
  private async preparePrivateContentSnapshots(actor: Actor, document: CreatorLearningPathDocument): Promise<void> {
    const ids = [...new Set(document.stages.flatMap(stage => stage.entries.flatMap(entry => entry.kind === 'CONTENT' ? [entry.contentId] : [])))];
    if (!ids.length) return;
    const contents = await this.prisma.course.findMany({
      where: { id: { in: ids }, instructorId: actor.id, creatorResourceKind: 'CONTENT', creatorDeletedAt: null, discoveryStatus: 'VISIBLE', status: { in: ['DRAFT', 'PUBLISHED'] } },
      include: { chapters: { where: { draftRemovedAt: null }, include: { lessons: { where: { draftRemovedAt: null }, select: { duration: true } } } } },
    });
    if (contents.length !== ids.length || contents.some(content => content.instructorId !== actor.id)) {
      throw new BadRequestException('Content không còn trong thư viện riêng của bạn. Hãy chọn lại.');
    }
    const incomplete = contents.find((content) => {
      const draft = content.authoringDraft as Record<string, unknown> | null;
      return draft?.creatorContentPartial !== undefined && draft.creatorContentPartial !== null;
    });
    if (incomplete) {
      const draft = incomplete.authoringDraft as Record<string, unknown>;
      const fields = creatorContentPartialMissingFields(draft.creatorContentPartial);
      throw new BadRequestException(`CREATOR_CONTENT_PARTIAL:${incomplete.id}:${fields.join(',')}`);
    }
    const versions = new CourseVersionService(this.prisma);
    for (const content of contents) {
      const draft = content.authoringDraft as Record<string, unknown> | null;
      // A previously published Content can have no authoring draft to refresh.
      // Keep its current immutable snapshot in that case; when a draft exists,
      // CourseVersionService reuses an unchanged fingerprint or publishes the update.
      if (content.status === 'PUBLISHED' && !draft?.creatorContentDocument) continue;
      let source;
      try { source = parseCreatorContentDocument(draft?.creatorContentDocument); }
      catch { throw new BadRequestException('Content chưa đủ nội dung để đưa vào lộ trình. Hãy hoàn thiện trong thư viện.'); }
      const minutes = Math.round(content.chapters.flatMap(chapter => chapter.lessons).reduce((sum, lesson) => sum + lesson.duration, 0) / 60);
      const input = {
        completionMode: 'CONTENT_ONLY' as const, requiredAssessmentKeys: [], outcomeMappings: [], traceId: actor.traceId,
        promise: {
          outcomes: [], targetLearners: ['Người học tham gia lộ trình Creator'], prerequisites: [],
          workload: `${minutes} phút học và thực hành có hướng dẫn`, guidedLearningMinutes: minutes, optionalPracticeMinutes: 0,
          language: 'vi', completionSummary: `Hoàn thành nội dung: ${source.title}`,
          accessibilitySummary: source.lesson.format === 'ARTICLE' ? 'Bài đọc có cấu trúc và nội dung văn bản.' : 'Video theo nguồn và điều kiện truy cập đã xác minh.',
          supportPromise: { hasDirectSupport: false, exclusions: ['Hỏi đáp được cấu hình theo lộ trình đã ghi danh.'] },
        },
      };
      const readiness = await versions.preflight(content.id, input);
      await versions.publish(content.id, { ...input, expectedSourceFingerprint: readiness.sourceFingerprint, expectedDraftRevision: readiness.draftRevision });
    }
  }

  private async readOwnedThumbnails(paths: PathRecord[], traceId: string): Promise<Map<string, string | null>> {
    const result = new Map<string, string | null>();
    const ids = [...new Set(paths.flatMap((path) => {
      const id = (path.draftDocument as CreatorLearningPathDocument | null)?.thumbnailMediaId;
      return typeof id === 'string' ? [id] : [];
    }))];
    if (ids.length > 0) {
      let assets: Map<string, InternalMediaReadiness>;
      try {
        assets = await fetchInternalMediaReadiness(ids, traceId);
      } catch (error) {
        if (!(error instanceof ServiceUnavailableException)) throw error;
        logger.warn({
          errorCode: 'CREATOR_PATH_OWNER_THUMBNAIL_READINESS_UNAVAILABLE',
          traceId,
          pathCount: paths.length,
          mediaCount: ids.length,
        }, 'Optional Creator Path thumbnails unavailable');
        const unavailable = new Map<string, string | null>();
        for (const path of paths) unavailable.set(path.id, null);
        return unavailable;
      }
      for (const path of paths) {
        const mediaId = (path.draftDocument as CreatorLearningPathDocument | null)?.thumbnailMediaId;
        if (!mediaId) continue;
        const asset = assets.get(mediaId);
        result.set(path.id, asset?.uploaderId === path.creatorId && asset.creatorPathId === path.id
          && asset.type === 'IMAGE' && ['UPLOADED', 'PROCESSED'].includes(asset.status)
          && asset.accessClass === 'PUBLIC_CATALOG' && !asset.courseId && !asset.lessonId
          ? safeMediaUrl(asset.url) : null);
      }
    }

    const unresolvedPaths = paths.filter((path) => !result.get(path.id));
    if (unresolvedPaths.length === 0 || !this.prisma.course?.findMany) return result;

    const refIds = [...new Set(unresolvedPaths.flatMap((path) => {
      const stages = (path.draftDocument as CreatorLearningPathDocument | null)?.stages;
      if (!Array.isArray(stages)) return [];
      return stages.flatMap((stage) => Array.isArray(stage.entries) ? stage.entries.flatMap((entry) =>
        entry.kind === 'CONTENT' && entry.contentId ? [entry.contentId]
          : entry.kind === 'COURSE' && entry.courseId ? [entry.courseId] : [],
      ) : []);
    }))];
    if (refIds.length === 0) return result;

    const creatorIds = [...new Set(unresolvedPaths.map((path) => path.creatorId))];
    const refCourses = await this.prisma.course.findMany({
      where: { id: { in: refIds }, instructorId: { in: creatorIds }, creatorDeletedAt: null },
      select: {
        id: true,
        instructorId: true,
        thumbnail: true,
        authoringDraft: true,
        chapters: {
          where: { draftRemovedAt: null },
          orderBy: { order: 'asc' },
          take: 1,
          select: {
            lessons: {
              where: { draftRemovedAt: null },
              orderBy: { order: 'asc' },
              take: 1,
              select: { mediaAssetId: true, videoUrl: true, sourceType: true },
            },
          },
        },
      },
    }) as CourseVisualRow[];

    const videoMediaIds = [...new Set(refCourses.flatMap((course) => {
      const id = extractContentVisualSource(course).mediaAssetId;
      return id ? [id] : [];
    }))];
    let videoAssets = new Map<string, InternalMediaReadiness>();
    if (videoMediaIds.length > 0) {
      try {
        videoAssets = await fetchInternalMediaReadiness(videoMediaIds, traceId);
      } catch (error) {
        if (!(error instanceof ServiceUnavailableException)) throw error;
        logger.warn({
          errorCode: 'CREATOR_PATH_OWNER_THUMBNAIL_READINESS_UNAVAILABLE',
          traceId,
          pathCount: unresolvedPaths.length,
          mediaCount: videoMediaIds.length,
        }, 'Optional Creator Path fallback thumbnails unavailable');
      }
    }

    const courseById = new Map(refCourses.map((course) => [course.id, course]));
    for (const path of unresolvedPaths) {
      const stages = (path.draftDocument as CreatorLearningPathDocument | null)?.stages;
      if (!Array.isArray(stages)) continue;
      for (const stage of stages) {
        if (!Array.isArray(stage.entries)) continue;
        let found: string | null = null;
        for (const entry of stage.entries) {
          const refId = entry.kind === 'CONTENT' ? entry.contentId : entry.kind === 'COURSE' ? entry.courseId : null;
          if (!refId) continue;
          const course = courseById.get(refId);
          if (!course) continue;
          const visual = resolveCourseVisualThumbnail(course, videoAssets, path.creatorId);
          if (visual.thumbnailUrl) {
            found = visual.thumbnailUrl;
            break;
          }
        }
        if (found) {
          result.set(path.id, found);
          break;
        }
      }
    }

    return result;
  }

  private async requireOwnedThumbnail(actorId: string, pathId: string, mediaId: string | undefined, traceId: string): Promise<string | null> {
    if (!mediaId) return null;
    const assets = await fetchInternalMediaReadiness([mediaId], traceId);
    const asset = assets.get(mediaId) as InternalMediaReadiness | undefined;
    const url = safeMediaUrl(asset?.url);
    if (!asset || asset.uploaderId !== actorId || asset.creatorPathId !== pathId || asset.type !== 'IMAGE'
      || !['UPLOADED', 'PROCESSED'].includes(asset.status) || asset.accessClass !== 'PUBLIC_CATALOG'
      || asset.courseId || asset.lessonId || !url) {
      throw new BadRequestException('Ảnh bìa chưa sẵn sàng hoặc không thuộc lộ trình này. Hãy tải ảnh lên lại.');
    }
    return url;
  }

  private async loadOwned(actorId: string, pathId: string): Promise<PathRecord> {
    const path = await this.prisma.creatorLearningPath.findFirst({ where: { id: pathId, creatorId: actorId, status: { not: 'DELETED' } } });
    if (!path) throw new NotFoundException('Creator path not found');
    return path as unknown as PathRecord;
  }

  async listOwner(actor: Actor): Promise<CreatorLearningPathOwnerDto[]> {
    await this.assertEligible(actor);
    const paths = await this.prisma.creatorLearningPath.findMany({
      where: { creatorId: actor.id, status: { not: 'DELETED' } }, orderBy: { updatedAt: 'desc' }, take: 100,
      include: {
        feedbackThreads: {
          where: { creatorId: actor.id, status: 'WAITING_CREATOR' },
          select: { id: true, subject: true, updatedAt: true },
        },
        submissions: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, status: true, revision: true, draftRevision: true, fingerprint: true, reason: true } },
      },
    });
    const records = paths as unknown as (PathRecord & Pick<typeof paths[number], 'feedbackThreads'>)[];
    const thumbnails = await this.readOwnedThumbnails(records, actor.traceId);
    return records.map((path) => ({
      ...ownerView(path, thumbnails.get(path.id) ?? null),
      pendingFeedback: path.feedbackThreads,
    }));
  }

  async getOwner(actor: Actor, pathId: string): Promise<CreatorLearningPathOwnerDto> {
    await this.assertEligible(actor);
    const path = await this.prisma.creatorLearningPath.findFirst({
      where: { id: pathId, creatorId: actor.id, status: { not: 'DELETED' } },
      include: { submissions: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, status: true, revision: true, draftRevision: true, fingerprint: true, reason: true } } },
    });
    if (!path) throw new NotFoundException('Creator path not found');
    const record = path as unknown as PathRecord;
    const thumbnails = await this.readOwnedThumbnails([record], actor.traceId);
    const result = ownerView(record, thumbnails.get(record.id) ?? null);
    if (result.document.schemaVersion === 2 && result.document.pricingModel === undefined && record.publishedAt) {
      const ids = [...new Set(result.document.stages.flatMap(stage => stage.entries.flatMap(entry => entry.kind === 'CONTENT' ? [entry.contentId] : [])))];
      const prices = await this.prisma.course.findMany({ where: { id: { in: ids }, instructorId: actor.id }, select: { id: true, price: true } });
      const amount = prices.reduce((sum, content) => sum + Number(content.price), 0);
      if (prices.length === ids.length && Number.isSafeInteger(amount) && amount >= 0) {
        result.document = { ...result.document, pricingModel: 'PATH_FIXED', priceVnd: amount };
        result.offerNeedsSave = true;
      }
    }
    return result;
  }

  async updateQaConfiguration(
    actor: Actor,
    pathId: string,
    input: CreatorLearningPathQaConfigurationInput,
  ): Promise<CreatorLearningPathQaConfigurationDto> {
    await this.assertEligible(actor);
    assertCommand(input.commandId, input.expectedQaConfigurationRevision);
    if (input.enabled !== null && typeof input.enabled !== 'boolean') {
      throw new BadRequestException('Cài đặt hỏi đáp không hợp lệ.');
    }
    if (input.expectedQaConfigurationRevision >= 2_147_483_647) {
      throw new ConflictException('QA_CONFIGURATION_REVISION_LIMIT: This path Q&A configuration can no longer be changed.');
    }

    const payload = { pathId, expectedQaConfigurationRevision: input.expectedQaConfigurationRevision, enabled: input.enabled };
    const requestHash = hash(payload);
    const receipt = await this.findReceipt(actor.id, input.commandId, 'SET_QA_CONFIGURATION', pathId, requestHash);
    if (receipt) return receipt as unknown as CreatorLearningPathQaConfigurationDto;

    const owned = await this.loadOwned(actor.id, pathId);
    if (owned.qaConfigurationRevision !== input.expectedQaConfigurationRevision) {
      throw new ConflictException(`QA_CONFIGURATION_CONFLICT: Current configuration revision is ${owned.qaConfigurationRevision}`);
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_learning_paths WHERE id = ${pathId} FOR UPDATE`;
        const raced = await tx.creatorLearningPathCommand.findUnique({
          where: { actorId_commandId: { actorId: actor.id, commandId: input.commandId } },
        });
        if (raced) {
          if (raced.operation !== 'SET_QA_CONFIGURATION' || raced.subjectId !== pathId || raced.requestHash !== requestHash) commandWasReused();
          return raced.result as unknown as CreatorLearningPathQaConfigurationDto;
        }

        const current = await tx.creatorLearningPath.findFirst({ where: { id: pathId, creatorId: actor.id } });
        if (!current || current.status === 'DELETED') throw new NotFoundException('Creator path not found');
        if (current.qaConfigurationRevision !== input.expectedQaConfigurationRevision) {
          throw new ConflictException(`QA_CONFIGURATION_CONFLICT: Current configuration revision is ${current.qaConfigurationRevision}`);
        }
        const updated = await tx.creatorLearningPath.update({
          where: { id: pathId },
          data: { qaEnabled: input.enabled, qaConfigurationRevision: { increment: 1 } },
        });
        const result: CreatorLearningPathQaConfigurationDto = {
          pathId,
          qaEnabled: updated.qaEnabled,
          qaConfigurationRevision: updated.qaConfigurationRevision,
        };
        await tx.creatorLearningPathAudit.create({ data: {
          pathId,
          actorId: actor.id,
          action: 'QA_CONFIGURATION_UPDATED',
          fromState: qaConfigurationState(current.qaEnabled),
          toState: qaConfigurationState(updated.qaEnabled),
          revision: current.draftRevision,
          traceId: actor.traceId,
        } });
        await tx.creatorLearningPathCommand.create({ data: {
          actorId: actor.id,
          commandId: input.commandId,
          operation: 'SET_QA_CONFIGURATION',
          subjectId: pathId,
          pathId,
          requestHash,
          result: result as unknown as Prisma.InputJsonValue,
          traceId: actor.traceId,
        } });
        return result;
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        const replay = await this.findReceipt(actor.id, input.commandId, 'SET_QA_CONFIGURATION', pathId, requestHash);
        if (replay) return replay as unknown as CreatorLearningPathQaConfigurationDto;
      }
      throw error;
    }
  }

  async getQaContext(input: CreatorPathQaContextInput): Promise<CreatorPathQaContextDto> {
    const path = await this.prisma.creatorLearningPath.findFirst({
      where: { id: input.pathId, publishedAt: { not: null }, status: { not: 'DELETED' } },
      select: { id: true, creatorId: true, qaEnabled: true, qaConfigurationRevision: true },
    });
    if (!path) throw new NotFoundException('Creator Path revision not found.');

    const publication = await this.prisma.creatorLearningPathPublication.findUnique({
      where: { pathId_revision: { pathId: path.id, revision: input.revision } },
      select: { snapshot: true },
    });
    if (!publication) throw new NotFoundException('Creator Path revision not found.');

    const invalidContext = (): CreatorPathQaContextDto => ({
      pathId: path.id,
      pathRevision: input.revision,
      qaConfigurationRevision: path.qaConfigurationRevision,
      creatorId: path.creatorId,
      membershipValid: false,
      courseId: input.courseId,
      courseVersionId: input.courseVersionId,
      qaEnabled: null,
      actorCanManage: false,
    });

    let document: CreatorLearningPathDocument;
    try {
      document = parseCreatorLearningPathDocument(publication.snapshot);
    } catch {
      return invalidContext();
    }
    const hasContentMembership = document.stages.some((stage) => stage.entries.some((entry) =>
      entry.kind === 'CONTENT' && entry.contentId === input.courseId));
    if (!hasContentMembership) return invalidContext();

    const [content, version] = await Promise.all([
      this.prisma.course.findFirst({
        where: { id: input.courseId, instructorId: path.creatorId, creatorResourceKind: 'CONTENT' },
        select: { id: true },
      }),
      this.prisma.courseVersion.findFirst({
        where: { id: input.courseVersionId, courseId: input.courseId, creatorResourceKind: 'CONTENT', publishedAt: { not: null } },
        select: { id: true },
      }),
    ]);
    if (!content || !version) return invalidContext();

    let actorCanManage = false;
    if (input.actorRole.trim().toUpperCase() === 'CREATOR' && input.actorId === path.creatorId) {
      const decision = await checkCreatorMutationEligibility(input.actorId, input.actorRole);
      if (!decision.allowed && decision.statusCode === 503) {
        throw new ServiceUnavailableException('Creator Path authorization is temporarily unavailable.');
      }
      actorCanManage = decision.allowed;
    }

    return {
      pathId: path.id,
      pathRevision: input.revision,
      qaConfigurationRevision: path.qaConfigurationRevision,
      creatorId: path.creatorId,
      membershipValid: true,
      courseId: input.courseId,
      courseVersionId: input.courseVersionId,
      qaEnabled: path.qaEnabled,
      actorCanManage,
    };
  }

  async listReferences(actor: Actor): Promise<CreatorLearningPathReferencesDto> {
    await this.assertEligible(actor);
    const [courses, contents, items] = await Promise.all([
      this.prisma.course.findMany({
        where: { instructorId: actor.id, creatorResourceKind: 'COURSE', status: 'PUBLISHED', discoveryStatus: 'VISIBLE' },
        orderBy: { updatedAt: 'desc' }, take: 100,
        select: { id: true, title: true, slug: true, price: true, thumbnail: true },
      }),
      this.prisma.course.findMany({
        where: { instructorId: actor.id, creatorResourceKind: 'CONTENT', creatorDeletedAt: null, discoveryStatus: 'VISIBLE', status: { in: ['DRAFT', 'PUBLISHED'] } },
        orderBy: { updatedAt: 'desc' }, take: 200,
        select: {
          id: true,
          title: true,
          slug: true,
          price: true,
          thumbnail: true,
          authoringDraft: true,
          versions: { where: { status: 'PUBLISHED', creatorResourceKind: 'CONTENT' }, orderBy: { versionNumber: 'desc' }, take: 1, select: { id: true } },
          chapters: {
            where: { draftRemovedAt: null },
            orderBy: { order: 'asc' },
            take: 1,
            select: {
              lessons: {
                where: { draftRemovedAt: null },
                orderBy: { order: 'asc' },
                take: 1,
                select: { mediaAssetId: true, videoUrl: true, sourceType: true },
              },
            },
          },
        },
      }),
      this.roadmaps.listPublicItemReferences(),
    ]);
    const videoMediaIds = [...new Set(contents.flatMap((content) => {
      const id = extractContentVisualSource(content as CourseVisualRow).mediaAssetId;
      return id ? [id] : [];
    }))];
    let videoAssets = new Map<string, InternalMediaReadiness>();
    if (videoMediaIds.length > 0) {
      try {
        videoAssets = await fetchInternalMediaReadiness(videoMediaIds, actor.traceId);
      } catch (error) {
        if (!(error instanceof ServiceUnavailableException)) throw error;
        logger.warn({
          errorCode: 'CREATOR_PATH_REFERENCE_THUMBNAIL_READINESS_UNAVAILABLE',
          traceId: actor.traceId,
          mediaCount: videoMediaIds.length,
        }, 'Optional Creator Content thumbnails unavailable');
      }
    }
    return {
      courses: courses.map((course) => ({
        id: course.id,
        title: course.title,
        slug: course.slug,
        price: Number(course.price),
        thumbnailUrl: safeMediaUrl(course.thumbnail),
      })),
      contents: contents.map((content) => {
        const visual = resolveCourseVisualThumbnail(content as CourseVisualRow, videoAssets, actor.id);
        return {
          id: content.id,
          title: content.title,
          slug: content.slug,
          price: Number(content.price),
          courseVersionId: content.versions[0]?.id ?? null,
          thumbnailUrl: visual.thumbnailUrl,
          contentFormat: visual.contentFormat,
        };
      }),
      items: items.slice(0, 200),
    };
  }

  async create(actor: Actor, input: CreateInput): Promise<CreatorLearningPathOwnerDto & { replayed: boolean }> {
    await this.assertEligible(actor);
    assertCommand(input.commandId, input.expectedRevision);
    if (input.expectedRevision !== 0) throw new ConflictException('New Creator paths start at revision 0');
    const document = parseDraftDocument(input.document);
    if (document.thumbnailMediaId) throw new BadRequestException('Thêm ảnh bìa sau khi tạo bản nháp lộ trình.');
    const payload = { expectedRevision: 0, document };
    const requestHash = hash(payload);
    const receipt = await this.findReceipt(actor.id, input.commandId, 'CREATE_PATH', 'new', requestHash);
    if (receipt) return { ...(receipt.path as CreatorLearningPathOwnerDto), replayed: true };
    await this.validateReferences(actor.id, document);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const raced = await tx.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId: actor.id, commandId: input.commandId } } });
        if (raced) {
          if (raced.operation !== 'CREATE_PATH' || raced.subjectId !== 'new' || raced.requestHash !== requestHash) commandWasReused();
          return { ...(raced.result as unknown as { path: CreatorLearningPathOwnerDto }).path, replayed: true };
        }
        const id = crypto.randomUUID();
        const path = await tx.creatorLearningPath.create({
          data: {
            id,
            slug: `${safeSlug(document.title)}-${id.slice(0, 8)}`,
            creatorId: actor.id,
            status: 'DRAFT',
            draftDocument: document as unknown as Prisma.InputJsonValue,
            draftRevision: 0,
          },
        });
        const data = ownerView(path as unknown as PathRecord);
        await tx.creatorLearningPathAudit.create({ data: { pathId: id, actorId: actor.id, action: 'CREATE', toState: 'DRAFT', revision: 0, traceId: actor.traceId } });
        await tx.creatorLearningPathCommand.create({ data: {
          actorId: actor.id, commandId: input.commandId, operation: 'CREATE_PATH', subjectId: 'new', pathId: id,
          requestHash, result: { path: data } as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
        } });
        return { ...data, replayed: false };
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        const replay = await this.findReceipt(actor.id, input.commandId, 'CREATE_PATH', 'new', requestHash);
        if (replay) return { ...(replay.path as CreatorLearningPathOwnerDto), replayed: true };
      }
      throw error;
    }
  }

  async save(actor: Actor, pathId: string, input: SaveInput): Promise<CreatorLearningPathOwnerDto & { replayed: boolean }> {
    await this.assertEligible(actor);
    assertCommand(input.commandId, input.expectedRevision);
    const document = parseDraftDocument(input.document);
    const payload = { pathId, expectedRevision: input.expectedRevision, document };
    const requestHash = hash(payload);
    const receipt = await this.findReceipt(actor.id, input.commandId, 'SAVE_PATH', pathId, requestHash);
    if (receipt) return { ...(receipt.path as CreatorLearningPathOwnerDto), replayed: true };
    const owned = await this.loadOwned(actor.id, pathId);
    if (owned.draftRevision !== input.expectedRevision) throw new ConflictException(`REVISION_CONFLICT: Current revision is ${owned.draftRevision}`);
    await this.validateReferences(actor.id, document);
    const thumbnailUrl = await this.requireOwnedThumbnail(actor.id, pathId, document.thumbnailMediaId, actor.traceId);

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_learning_paths WHERE id = ${pathId} FOR UPDATE`;
        const raced = await tx.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId: actor.id, commandId: input.commandId } } });
        if (raced) {
          if (raced.operation !== 'SAVE_PATH' || raced.subjectId !== pathId || raced.requestHash !== requestHash) commandWasReused();
          return { ...(raced.result as unknown as { path: CreatorLearningPathOwnerDto }).path, replayed: true };
        }
        const current = await tx.creatorLearningPath.findFirst({ where: { id: pathId, creatorId: actor.id } });
        if (!current || current.status === 'DELETED') throw new NotFoundException('Creator path not found');
        if (current.draftRevision !== input.expectedRevision) throw new ConflictException(`REVISION_CONFLICT: Current revision is ${current.draftRevision}`);
        if (current.draftRevision >= 2_147_483_647) throw new ConflictException('REVISION_LIMIT: This path can no longer be edited');
        await tx.creatorLearningPathSubmission.updateMany({ where: { pathId, status: { in: ['SUBMITTED', 'APPROVED'] } }, data: { status: 'WITHDRAWN', reason: 'Draft changed after review snapshot', revision: { increment: 1 } } });
        const updated = await tx.creatorLearningPath.update({
          where: { id: pathId },
          data: { draftDocument: document as unknown as Prisma.InputJsonValue, draftRevision: { increment: 1 }, status: 'DRAFT' },
        });
        const data = ownerView(updated as unknown as PathRecord, thumbnailUrl);
        await tx.creatorLearningPathAudit.create({ data: { pathId, actorId: actor.id, action: 'SAVE_DRAFT', fromState: current.status, toState: 'DRAFT', revision: updated.draftRevision, traceId: actor.traceId } });
        await tx.creatorLearningPathCommand.create({ data: {
          actorId: actor.id, commandId: input.commandId, operation: 'SAVE_PATH', subjectId: pathId, pathId,
          requestHash, result: { path: data } as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
        } });
        return { ...data, replayed: false };
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        const replay = await this.findReceipt(actor.id, input.commandId, 'SAVE_PATH', pathId, requestHash);
        if (replay) return { ...(replay.path as CreatorLearningPathOwnerDto), replayed: true };
      }
      throw error;
    }
  }

  async submit(actor: Actor, pathId: string, input: SubmitInput): Promise<Record<string, unknown>> {
    await this.assertEligible(actor);
    assertCommand(input.commandId, input.expectedRevision);
    const payload = { pathId, expectedRevision: input.expectedRevision };
    const requestHash = hash(payload);
    const receipt = await this.findReceipt(actor.id, input.commandId, 'SUBMIT_PATH', pathId, requestHash);
    if (receipt) return { ...receipt, replayed: true };
    const path = await this.loadOwned(actor.id, pathId);
    if (path.draftRevision !== input.expectedRevision) throw new ConflictException(`REVISION_CONFLICT: Current revision is ${path.draftRevision}`);
    const document = validateCreatorLearningPathForSubmission(parseDraftDocument(path.draftDocument));
    await this.validateReferences(actor.id, document);
    const thumbnailUrl = await this.requireOwnedThumbnail(actor.id, pathId, document.thumbnailMediaId, actor.traceId);
    const snapshot = { ...document, ...(thumbnailUrl ? { thumbnailUrl } : {}) };
    const fingerprint = hash(snapshot);

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_learning_paths WHERE id = ${pathId} FOR UPDATE`;
      const raced = await tx.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId: actor.id, commandId: input.commandId } } });
      if (raced) {
        if (raced.operation !== 'SUBMIT_PATH' || raced.subjectId !== pathId || raced.requestHash !== requestHash) commandWasReused();
        return { ...(raced.result as Record<string, unknown>), replayed: true };
      }
      const current = await tx.creatorLearningPath.findFirst({ where: { id: pathId, creatorId: actor.id } });
      if (!current || current.status === 'DELETED') throw new NotFoundException('Creator path not found');
      if (current.draftRevision !== input.expectedRevision) throw new ConflictException(`REVISION_CONFLICT: Current revision is ${current.draftRevision}`);
      const submission = await tx.creatorLearningPathSubmission.create({ data: {
        pathId, submittedBy: actor.id, draftRevision: current.draftRevision, fingerprint,
        snapshot: snapshot as unknown as Prisma.InputJsonValue, status: 'SUBMITTED',
      } });
      const noticeFlag = await readRuntimeSystemConfig({
        caller: 'course-service',
        key: 'feature_creator_self_publish_notices',
        fallback: true,
        validate: (value): value is boolean => typeof value === 'boolean',
        traceId: actor.traceId,
      });
      if (noticeFlag.value) {
        await enqueueCourseNotificationIntent(tx, {
          eventId: `creator-path-submission:${submission.id}`,
          type: 'CREATOR_PATH_SUBMITTED',
          title: 'CREATOR_PATH_SUBMITTED',
          body: '',
          metadata: {
            route: '/admin/creator-learning-paths',
            pathId,
            submissionId: submission.id,
            revision: submission.revision,
          },
          sourceResourceType: 'CREATOR_LEARNING_PATH_SUBMISSION',
          sourceResourceId: submission.id,
          traceId: actor.traceId,
        });
      }
      await tx.creatorLearningPath.update({ where: { id: pathId }, data: { status: 'SUBMITTED' } });
      const result = { pathId, submissionId: submission.id, status: 'SUBMITTED', draftRevision: current.draftRevision, fingerprint };
      await tx.creatorLearningPathAudit.create({ data: { pathId, actorId: actor.id, action: 'SUBMIT', fromState: current.status, toState: 'SUBMITTED', revision: submission.revision, fingerprint, traceId: actor.traceId } });
      await tx.creatorLearningPathCommand.create({ data: {
        actorId: actor.id, commandId: input.commandId, operation: 'SUBMIT_PATH', subjectId: pathId, pathId,
        requestHash, result: result as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
      } });
      return { ...result, replayed: false };
    });
  }

  async listReviewQueue(): Promise<Array<Record<string, unknown>>> {
    const submissions = await this.prisma.creatorLearningPathSubmission.findMany({
      where: { status: 'SUBMITTED' }, orderBy: { createdAt: 'asc' }, take: 100,
      include: { path: { select: { id: true, slug: true, creatorId: true, status: true, draftRevision: true } } },
    });
    return submissions.map((submission) => ({
      id: submission.id, pathId: submission.pathId, submittedBy: submission.submittedBy,
      draftRevision: submission.draftRevision, fingerprint: submission.fingerprint,
      revision: submission.revision, snapshot: submission.snapshot, createdAt: submission.createdAt.toISOString(),
      path: submission.path,
    }));
  }

  async getReviewSubmission(submissionId: string): Promise<Record<string, unknown>> {
    const submission = await this.prisma.creatorLearningPathSubmission.findUnique({
      where: { id: submissionId }, include: { path: { select: { id: true, slug: true, creatorId: true, status: true, draftRevision: true } } },
    });
    if (!submission) throw new NotFoundException('Creator path submission not found');
    return {
      id: submission.id, pathId: submission.pathId, submittedBy: submission.submittedBy,
      draftRevision: submission.draftRevision, fingerprint: submission.fingerprint,
      revision: submission.revision, status: submission.status, snapshot: submission.snapshot,
      reason: submission.reason, createdAt: submission.createdAt.toISOString(), path: submission.path,
    };
  }

  async review(actor: Actor, pathId: string, input: ReviewInput): Promise<Record<string, unknown>> {
    assertCommand(input.commandId, input.expectedRevision);
    if (!['APPROVE', 'REQUEST_CHANGES', 'REJECT'].includes(input.decision)) throw new BadRequestException('Review decision is invalid');
    if (input.reason.trim().length < 3 || input.reason.length > 2_000) throw new BadRequestException('A review reason is required');
    const payload = { pathId, submissionId: input.submissionId, expectedRevision: input.expectedRevision, expectedFingerprint: input.expectedFingerprint, decision: input.decision, reason: input.reason.trim() };
    const requestHash = hash(payload);
    const receipt = await this.findReceipt(actor.id, input.commandId, 'REVIEW_PATH', pathId, requestHash);
    if (receipt) return { ...receipt, replayed: true };

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_learning_paths WHERE id = ${pathId} FOR UPDATE`;
      const raced = await tx.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId: actor.id, commandId: input.commandId } } });
      if (raced) {
        if (raced.operation !== 'REVIEW_PATH' || raced.subjectId !== pathId || raced.requestHash !== requestHash) commandWasReused();
        return { ...(raced.result as Record<string, unknown>), replayed: true };
      }
      const path = await tx.creatorLearningPath.findUnique({ where: { id: pathId } });
      const submission = await tx.creatorLearningPathSubmission.findFirst({ where: { id: input.submissionId, pathId } });
      if (!path || !submission) throw new NotFoundException('Creator path submission not found');
      if (submission.submittedBy === actor.id) throw new ForbiddenException('A Creator cannot review their own path');
      if (submission.status !== 'SUBMITTED' || path.status !== 'SUBMITTED'
        || submission.revision !== input.expectedRevision || submission.fingerprint !== input.expectedFingerprint
        || path.draftRevision !== submission.draftRevision) {
        throw new ConflictException('REVIEW_STALE: The inspected submission is no longer current');
      }
      const nextStatus = input.decision === 'APPROVE' ? 'APPROVED' : input.decision === 'REQUEST_CHANGES' ? 'CHANGES_REQUESTED' : 'REJECTED';
      const updatedSubmission = await tx.creatorLearningPathSubmission.update({ where: { id: submission.id }, data: {
        status: nextStatus, reason: input.reason.trim(), reviewedBy: actor.id, reviewedAt: new Date(), revision: { increment: 1 },
      } });
      await tx.creatorLearningPath.update({ where: { id: pathId }, data: { status: nextStatus } });
      const result = { pathId, submissionId: submission.id, status: nextStatus, revision: updatedSubmission.revision, fingerprint: submission.fingerprint };
      await tx.creatorLearningPathAudit.create({ data: { pathId, actorId: actor.id, action: `REVIEW_${input.decision}`, fromState: 'SUBMITTED', toState: nextStatus, revision: updatedSubmission.revision, fingerprint: submission.fingerprint, reason: input.reason.trim(), traceId: actor.traceId } });
      await tx.creatorLearningPathCommand.create({ data: {
        actorId: actor.id, commandId: input.commandId, operation: 'REVIEW_PATH', subjectId: pathId, pathId,
        requestHash, result: result as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
      } });
      return { ...result, replayed: false };
    });
  }

  async publish(actor: Actor, pathId: string, input: PublishInput): Promise<CreatorLearningPathOwnerDto & { replayed: boolean }> {
    await this.assertEligible(actor);
    assertCommand(input.commandId, input.expectedRevision);
    if (!/^[a-f0-9]{64}$/i.test(input.expectedFingerprint)) throw new BadRequestException('Fingerprint bản nháp không hợp lệ. Hãy tải lại lộ trình.');
    const payload = { pathId, expectedRevision: input.expectedRevision, expectedFingerprint: input.expectedFingerprint.toLowerCase() };
    const requestHash = hash(payload);
    const receipt = await this.findReceipt(actor.id, input.commandId, 'PUBLISH_PATH', pathId, requestHash);
    if (receipt) return { ...(receipt.path as CreatorLearningPathOwnerDto), replayed: true };

    const owned = await this.loadOwned(actor.id, pathId);
    if (owned.draftRevision !== input.expectedRevision) throw new ConflictException(`REVISION_CONFLICT: Current revision is ${owned.draftRevision}`);
    const draft = parseDraftDocument(owned.draftDocument);
    const draftFingerprint = hash(draft);
    if (draftFingerprint !== input.expectedFingerprint.toLowerCase()) {
      throw new ConflictException('FINGERPRINT_CONFLICT: Bản nháp đã thay đổi. Hãy tải lại trước khi xuất bản.');
    }
    const document = validateCreatorLearningPathForSubmission(draft);
    await this.validateReferences(actor.id, document);
    await this.preparePrivateContentSnapshots(actor, document);
    const thumbnailUrl = await this.requireOwnedThumbnail(actor.id, pathId, document.thumbnailMediaId, actor.traceId);
    const snapshot = { ...document, ...(thumbnailUrl ? { thumbnailUrl } : {}) };
    const fingerprint = hash(snapshot);

    try {
      return await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_learning_paths WHERE id = ${pathId} FOR UPDATE`;
      const raced = await tx.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId: actor.id, commandId: input.commandId } } });
      if (raced) {
        if (raced.operation !== 'PUBLISH_PATH' || raced.subjectId !== pathId || raced.requestHash !== requestHash) commandWasReused();
        return { ...((raced.result as unknown as { path: CreatorLearningPathOwnerDto }).path), replayed: true };
      }
      const path = await tx.creatorLearningPath.findFirst({ where: { id: pathId, creatorId: actor.id } });
      if (!path || path.status === 'DELETED') throw new NotFoundException('Creator path not found');
      if (path.draftRevision !== input.expectedRevision) throw new ConflictException(`REVISION_CONFLICT: Current revision is ${path.draftRevision}`);
      const currentDraftFingerprint = hash(parseDraftDocument(path.draftDocument));
      if (currentDraftFingerprint !== input.expectedFingerprint.toLowerCase()) throw new ConflictException('FINGERPRINT_CONFLICT: Bản nháp đã thay đổi. Hãy tải lại trước khi xuất bản.');

      const existingPublication = await tx.creatorLearningPathPublication.findUnique({
        where: { pathId_revision: { pathId, revision: path.draftRevision } },
      });
      if (existingPublication && hash(existingPublication.snapshot) !== fingerprint) {
        throw new ConflictException('PUBLICATION_IMMUTABLE: Phiên bản này đã được xuất bản và không thể thay đổi.');
      }
      const publishedAt = existingPublication?.publishedAt ?? new Date();
      if (!existingPublication) {
        await tx.creatorLearningPathPublication.create({ data: {
          pathId, revision: path.draftRevision, draftRevision: path.draftRevision, fingerprint,
          snapshot: snapshot as unknown as Prisma.InputJsonValue, publishedBy: actor.id, publishedAt,
        } });
      }
      const updated = await tx.creatorLearningPath.update({ where: { id: pathId }, data: {
        status: 'PUBLISHED', publicSnapshot: snapshot as unknown as Prisma.InputJsonValue,
        publicRevision: path.draftRevision, publicFingerprint: fingerprint,
        publishedAt, archivedAt: null,
      } });
      const owner = ownerView(updated as unknown as PathRecord, thumbnailUrl);
      await tx.creatorLearningPathAudit.create({ data: { pathId, actorId: actor.id, action: 'PUBLISH', fromState: path.status, toState: 'PUBLISHED', revision: path.draftRevision, fingerprint, traceId: actor.traceId } });
      await tx.creatorLearningPathCommand.create({ data: {
        actorId: actor.id, commandId: input.commandId, operation: 'PUBLISH_PATH', subjectId: pathId, pathId,
        requestHash, result: { path: owner } as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
      } });
      return { ...owner, replayed: false };
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        const replay = await this.findReceipt(actor.id, input.commandId, 'PUBLISH_PATH', pathId, requestHash);
        if (replay) return { ...(replay.path as CreatorLearningPathOwnerDto), replayed: true };
      }
      throw error;
    }
  }

  async archive(actor: Actor, pathId: string, input: ArchiveInput): Promise<Record<string, unknown>> {
    await this.assertEligible(actor);
    assertCommand(input.commandId, input.expectedRevision);
    const reason = input.reason.trim();
    if (reason.length < 3 || reason.length > 2_000) throw new BadRequestException('Archive reason is required');
    const payload = { pathId, expectedRevision: input.expectedRevision, reason };
    const requestHash = hash(payload);
    const receipt = await this.findReceipt(actor.id, input.commandId, 'ARCHIVE_PATH', pathId, requestHash);
    if (receipt) return { ...receipt, replayed: true };
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_learning_paths WHERE id = ${pathId} FOR UPDATE`;
      const raced = await tx.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId: actor.id, commandId: input.commandId } } });
      if (raced) {
        if (raced.operation !== 'ARCHIVE_PATH' || raced.subjectId !== pathId || raced.requestHash !== requestHash) commandWasReused();
        return { ...(raced.result as Record<string, unknown>), replayed: true };
      }
      const path = await tx.creatorLearningPath.findFirst({ where: { id: pathId, creatorId: actor.id } });
      if (!path || path.status === 'DELETED') throw new NotFoundException('Creator path not found');
      if (path.draftRevision !== input.expectedRevision) throw new ConflictException(`REVISION_CONFLICT: Current revision is ${path.draftRevision}`);
      const archivedAt = path.archivedAt ?? new Date();
      await tx.creatorLearningPath.update({ where: { id: pathId }, data: { status: 'ARCHIVED', archivedAt } });
      const result = { pathId, status: 'ARCHIVED', archivedAt: archivedAt.toISOString() };
      await tx.creatorLearningPathAudit.create({ data: { pathId, actorId: actor.id, action: 'ARCHIVE', fromState: path.status, toState: 'ARCHIVED', revision: path.draftRevision, fingerprint: path.publicFingerprint, reason, traceId: actor.traceId } });
      await tx.creatorLearningPathCommand.create({ data: {
        actorId: actor.id, commandId: input.commandId, operation: 'ARCHIVE_PATH', subjectId: pathId, pathId,
        requestHash, result: result as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
      } });
      return { ...result, replayed: false };
    });
  }

  async delete(actor: Actor, pathId: string, input: SubmitInput): Promise<Record<string, unknown>> {
    await this.assertEligible(actor);
    assertCommand(input.commandId, input.expectedRevision);
    const payload = { pathId, expectedRevision: input.expectedRevision };
    const requestHash = hash(payload);
    const receipt = await this.findReceipt(actor.id, input.commandId, 'DELETE_PATH', pathId, requestHash);
    if (receipt) return { ...receipt, replayed: true };

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_learning_paths WHERE id = ${pathId} FOR UPDATE`;
      const raced = await tx.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId: actor.id, commandId: input.commandId } } });
      if (raced) {
        if (raced.operation !== 'DELETE_PATH' || raced.subjectId !== pathId || raced.requestHash !== requestHash) commandWasReused();
        return { ...(raced.result as Record<string, unknown>), replayed: true };
      }

      const path = await tx.creatorLearningPath.findFirst({ where: { id: pathId, creatorId: actor.id } });
      if (!path || path.status === 'DELETED') throw new NotFoundException('Creator path not found');
      if (path.draftRevision !== input.expectedRevision) throw new ConflictException(`REVISION_CONFLICT: Current revision is ${path.draftRevision}`);
      const document = path.draftDocument as { schemaVersion?: unknown } | null;
      const hasPublicationHistory = path.publishedAt !== null || path.publicSnapshot !== null
        || path.publicRevision !== null || path.publicFingerprint !== null;
      if (document?.schemaVersion !== 2 || hasPublicationHistory) {
        throw new ConflictException('PATH_DELETE_PROTECTED: Only new Creator paths that have never been published can be deleted. Hide a published path to preserve learner purchases and history.');
      }

      const deletedAt = new Date();
      await tx.creatorLearningPathSubmission.updateMany({
        where: { pathId, status: 'SUBMITTED' },
        data: { status: 'WITHDRAWN', reason: 'Creator deleted this unpublished path', revision: { increment: 1 } },
      });
      await tx.creatorLearningPath.update({
        where: { id: pathId },
        data: { status: 'DELETED', archivedAt: deletedAt },
      });
      const result = { pathId, status: 'DELETED', deletedAt: deletedAt.toISOString() };
      await tx.creatorLearningPathAudit.create({ data: {
        pathId, actorId: actor.id, action: 'DELETE_PATH', fromState: path.status, toState: 'DELETED',
        revision: path.draftRevision, reason: 'Creator deleted an unpublished Creator path', traceId: actor.traceId,
      } });
      await tx.creatorLearningPathCommand.create({ data: {
        actorId: actor.id, commandId: input.commandId, operation: 'DELETE_PATH', subjectId: pathId, pathId,
        requestHash, result: result as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
      } });
      return { ...result, replayed: false };
    });
  }

  async listPublic(query: { q?: string; limit?: number; page?: number; creatorId?: string }, traceId: string): Promise<CreatorLearningPathPublicDto[]> {
    const result = await this.listPublicPaginated(query, traceId);
    return result.items;
  }

  async listPublicPaginated(
    query: { q?: string; limit?: number; page?: number; creatorId?: string },
    traceId: string,
  ): Promise<{ items: CreatorLearningPathPublicDto[]; total: number; page: number; limit: number; hasMore: boolean }> {
    const limit = Number.isSafeInteger(query.limit) ? Math.min(Math.max(query.limit ?? 30, 1), 100) : 30;
    const page = Number.isSafeInteger(query.page) && (query.page ?? 1) > 0 ? (query.page as number) : 1;
    const q = query.q?.trim().toLocaleLowerCase();
    const creatorClause = query.creatorId
      ? Prisma.sql`AND creator_id = ${query.creatorId} AND public_snapshot->>'schemaVersion' = '2'`
      : Prisma.empty;
    const pattern = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : undefined;
    const searchClause = pattern
      ? Prisma.sql`AND (public_snapshot->>'title' ILIKE ${pattern} ESCAPE E'\\\\' OR public_snapshot->>'description' ILIKE ${pattern} ESCAPE E'\\\\' OR public_snapshot->>'goal' ILIKE ${pattern} ESCAPE E'\\\\' OR public_snapshot->>'targetAudience' ILIKE ${pattern} ESCAPE E'\\\\' OR EXISTS (
          SELECT 1 FROM instructor_profiles creator_profile
          WHERE creator_profile.instructor_id = creator_id
            AND (creator_profile.display_name ILIKE ${pattern} ESCAPE E'\\\\'
              OR creator_profile.headline ILIKE ${pattern} ESCAPE E'\\\\'
              OR creator_profile.bio ILIKE ${pattern} ESCAPE E'\\\\')
        ))`
      : Prisma.empty;
    const [countRow] = await this.prisma.$queryRaw<Array<{ total: bigint }>>(Prisma.sql`
      SELECT COUNT(*) AS total FROM creator_learning_paths
      WHERE published_at IS NOT NULL AND archived_at IS NULL AND moderation_status = 'VISIBLE'
      ${creatorClause} ${searchClause}
    `);
    const total = Number(countRow?.total ?? 0);
    const matches = await this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT id FROM creator_learning_paths
      WHERE published_at IS NOT NULL AND archived_at IS NULL AND moderation_status = 'VISIBLE'
      ${creatorClause} ${searchClause}
      ORDER BY published_at DESC, id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}
    `);
    const pagedDocs = await this.prisma.creatorLearningPath.findMany({
      where: { id: { in: matches.map(({ id }) => id) } },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    });
    const authors = await this.loadPublicAuthors(pagedDocs.map(({ creatorId }) => creatorId), traceId);
    const items = await Promise.all(pagedDocs.map((record) => {
      const path = record as unknown as PathRecord;
      return this.toPublicView(path, parseCreatorLearningPathDocument(record.publicSnapshot), authors.get(path.creatorId));
    }));
    return {
      items,
      total,
      page,
      limit,
      hasMore: (page - 1) * limit + items.length < total,
    };
  }

  async listPublicCardsPaginated(
    query: { q?: string; limit?: number; page?: number; creatorId?: string; price?: 'all' | 'free' | 'paid'; sortBy?: 'newest' | 'title' | 'price_asc' | 'price_desc' },
    traceId: string,
  ): Promise<{ items: CreatorLearningPathPublicCardDto[]; total: number; page: number; limit: number; hasMore: boolean; priceCounts: { all: number; free: number; paid: number } }> {
    const limit = Number.isSafeInteger(query.limit) ? Math.min(Math.max(query.limit ?? 30, 1), 50) : 30;
    const page = Number.isSafeInteger(query.page) && (query.page ?? 1) > 0 ? (query.page as number) : 1;
    const q = query.q?.trim();
    const pattern = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : undefined;
    const creatorClause = query.creatorId
      ? Prisma.sql`AND path.creator_id = ${query.creatorId}`
      : Prisma.empty;
    const searchClause = pattern
      ? Prisma.sql`AND (path.public_snapshot->>'title' ILIKE ${pattern} ESCAPE E'\\\\' OR path.public_snapshot->>'description' ILIKE ${pattern} ESCAPE E'\\\\' OR path.public_snapshot->>'goal' ILIKE ${pattern} ESCAPE E'\\\\' OR path.public_snapshot->>'targetAudience' ILIKE ${pattern} ESCAPE E'\\\\' OR EXISTS (
          SELECT 1 FROM instructor_profiles creator_profile
          WHERE creator_profile.instructor_id = path.creator_id
            AND (creator_profile.display_name ILIKE ${pattern} ESCAPE E'\\\\'
              OR creator_profile.headline ILIKE ${pattern} ESCAPE E'\\\\'
              OR creator_profile.bio ILIKE ${pattern} ESCAPE E'\\\\')
        ))`
      : Prisma.empty;
    const priceFilter = query.price === 'free' ? Prisma.sql`WHERE listed_price = 0`
      : query.price === 'paid' ? Prisma.sql`WHERE listed_price > 0` : Prisma.empty;
    const orderBy = query.sortBy === 'title' ? Prisma.sql`lower(title) ASC, id ASC`
      : query.sortBy === 'price_asc' ? Prisma.sql`listed_price ASC NULLS LAST, id ASC`
        : query.sortBy === 'price_desc' ? Prisma.sql`listed_price DESC NULLS LAST, id ASC`
          : Prisma.sql`published_at DESC, id DESC`;
    const legacyListedPrice = Prisma.sql`(SELECT CASE WHEN COUNT(*) = COUNT(available.course_id) THEN COALESCE(SUM(available.price), 0) ELSE NULL END
           FROM (
             SELECT DISTINCT entries.entry->>'contentId' AS content_id
             FROM jsonb_array_elements(path.public_snapshot->'stages') AS stages(stage),
                  jsonb_array_elements(stages.stage->'entries') AS entries(entry)
             WHERE entries.entry->>'kind' = 'CONTENT'
           ) content_refs
           LEFT JOIN LATERAL (
             SELECT course.id AS course_id, course.price
             FROM courses course
             JOIN LATERAL (
               SELECT version.id
               FROM course_versions version
               WHERE version.course_id = course.id AND version.status = 'PUBLISHED'
                 AND version.creator_resource_kind = 'CONTENT'
                 AND version.creator_content_document #>> '{lesson,stableLessonKey}' IS NOT NULL
               ORDER BY version.version_number DESC LIMIT 1
             ) version ON TRUE
             WHERE course.id = content_refs.content_id AND course.status = 'PUBLISHED'
               AND course.discovery_status = 'VISIBLE' AND course.serving_status = 'AVAILABLE'
           ) available ON TRUE
          )`;
    const cardCte = Prisma.sql`
      WITH path_cards AS (
        SELECT path.id, path.public_snapshot->>'title' AS title, path.published_at,
          CASE
            WHEN path.public_snapshot->>'pricingModel' = 'PATH_FIXED'
              AND path.public_snapshot->>'priceVnd' ~ '^[0-9]{1,10}$'
              THEN (path.public_snapshot->>'priceVnd')::numeric
            WHEN path.public_snapshot->>'pricingModel' IS NULL THEN ${legacyListedPrice}
            ELSE NULL
          END AS listed_price
        FROM creator_learning_paths path
        WHERE path.published_at IS NOT NULL AND path.archived_at IS NULL AND path.moderation_status = 'VISIBLE'
          AND path.public_snapshot->>'schemaVersion' = '2'
        ${creatorClause} ${searchClause}
      )
    `;
    const [countRow] = await this.prisma.$queryRaw<Array<{ all: bigint; free: bigint; paid: bigint }>>(Prisma.sql`${cardCte}
      SELECT COUNT(*) AS all,
        COUNT(*) FILTER (WHERE listed_price = 0) AS free,
        COUNT(*) FILTER (WHERE listed_price > 0) AS paid
      FROM path_cards
    `);
    const priceCounts = { all: Number(countRow?.all ?? 0), free: Number(countRow?.free ?? 0), paid: Number(countRow?.paid ?? 0) };
    const total = query.price === 'free' ? priceCounts.free : query.price === 'paid' ? priceCounts.paid : priceCounts.all;
    const matches = await this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`${cardCte}
      SELECT id FROM path_cards ${priceFilter}
      ORDER BY ${orderBy} LIMIT ${limit} OFFSET ${(page - 1) * limit}
    `);
    const paths = await this.prisma.creatorLearningPath.findMany({
      where: { id: { in: matches.map(({ id }) => id) } },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    });
    const records = paths.map((path) => ({
      path: path as unknown as PathRecord,
      doc: parseCreatorLearningPathDocument(path.publicSnapshot),
    }));
    const authors = await this.loadPublicAuthors(records.map(({ path }) => path.creatorId), traceId, true);
    const contentIds = [...new Set(records.flatMap(({ doc }) => doc.stages.flatMap((stage) => stage.entries.flatMap((entry) => entry.kind === 'CONTENT' ? [entry.contentId] : []))))];
    const contents = contentIds.length ? await this.prisma.course.findMany({
      where: { id: { in: contentIds } },
      select: {
        id: true, price: true, status: true, discoveryStatus: true, servingStatus: true,
        versions: { where: { status: 'PUBLISHED', creatorResourceKind: 'CONTENT' }, orderBy: { versionNumber: 'desc' }, take: 1, select: { creatorContentDocument: true } },
      },
    }) : [];
    const contentById = new Map(contents.map((content) => [content.id, content]));
    const items = records.map(({ path, doc }): CreatorLearningPathPublicCardDto => {
      const uniqueContentIds = [...new Set(doc.stages.flatMap((stage) => stage.entries.flatMap((entry) => entry.kind === 'CONTENT' ? [entry.contentId] : [])))];
      const prices = uniqueContentIds.map((id) => {
        const content = contentById.get(id);
        const version = content?.versions[0];
        try {
          if (!content || content.status !== 'PUBLISHED' || content.discoveryStatus !== 'VISIBLE' || content.servingStatus !== 'AVAILABLE' || !version
            || !parseCreatorContentDocument(version.creatorContentDocument).lesson.stableLessonKey) return null;
          return Number(content.price);
        } catch { return null; }
      });
      const hasCourseEntry = doc.stages.some((stage) => stage.entries.some((entry) => entry.kind === 'COURSE'));
      const legacyListedPrice = doc.schemaVersion === 2 && !hasCourseEntry && prices.every((price) => price !== null)
        ? prices.reduce<number>((sum, price) => sum + (price ?? 0), 0)
        : null;
      const listedPrice = doc.pricingModel === 'PATH_FIXED' ? doc.priceVnd ?? null : legacyListedPrice;
      const trialContentId = doc.schemaVersion === 2 ? resolveCreatorPathTrialContentId(doc) : null;
      return {
        id: path.id, slug: path.slug, revision: path.publicRevision ?? path.draftRevision, creatorId: path.creatorId,
        creatorName: authors.get(path.creatorId)?.creatorName ?? null,
        creatorAvatar: authors.get(path.creatorId)?.creatorAvatar ?? null,
        creatorProfileSlug: authors.get(path.creatorId)?.creatorProfileSlug ?? null,
        ...(doc.schemaVersion === 2 ? { schemaVersion: 2 as const } : {}),
        ...(doc.schemaVersion === 2 ? { pricingModel: 'PATH_FIXED' as const, priceVnd: listedPrice, trialContentId } : {}),
        learningMode: doc.learningMode ?? 'FREE', title: doc.title, description: doc.description, goal: doc.goal,
        targetAudience: doc.targetAudience,
        ...(doc.learningOutcomes === undefined ? {} : { learningOutcomes: doc.learningOutcomes }),
        prerequisites: doc.prerequisites, estimatedHours: doc.estimatedHours,
        thumbnailUrl: doc.thumbnailUrl ?? null, stageCount: doc.stages.length,
        stageTitles: doc.stages.slice(0, 3).map((stage) => stage.title),
        contentCount: doc.schemaVersion === 2 ? uniqueContentIds.length : doc.stages.reduce((count, stage) => count + stage.entries.length, 0),
        freeContentCount: doc.schemaVersion === 2
          ? listedPrice === 0 ? uniqueContentIds.length : Number(Boolean(trialContentId))
          : prices.filter((price) => price === 0).length,
        listedPrice, publishedAt: path.publishedAt?.toISOString() ?? '', fingerprint: path.publicFingerprint ?? '',
      };
    });
    return { items, total, page, limit, hasMore: page * limit < total, priceCounts };
  }

  async getPurchaseManifest(pathId: string): Promise<CreatorLearningPathPurchaseCatalog> {
    const path = await this.prisma.creatorLearningPath.findFirst({
      where: { id: pathId, publishedAt: { not: null }, archivedAt: null, moderationStatus: 'VISIBLE' },
    });
    if (!path) throw new NotFoundException('Creator path not found');
    const document = parseCreatorLearningPathDocument(path.publicSnapshot);
    const entries = document.stages.flatMap((stage) => stage.entries);
    if (document.schemaVersion !== 2 || entries.length === 0 || entries.some((entry) => entry.kind !== 'CONTENT')) {
      throw new BadRequestException('Only published Content-only Creator paths can be purchased as a bundle');
    }
    const contentIds = [...new Set(entries.flatMap((entry) => entry.kind === 'CONTENT' ? [entry.contentId] : []))];
    const contents = await this.prisma.course.findMany({
      where: { id: { in: contentIds } },
      select: {
        id: true, title: true, slug: true, price: true, status: true, discoveryStatus: true, servingStatus: true, saleStatus: true,
        creatorResourceKind: true, instructorId: true,
        versions: {
          where: { status: 'PUBLISHED', creatorResourceKind: 'CONTENT' }, orderBy: { versionNumber: 'desc' }, take: 1,
          select: { id: true, title: true, creatorContentDocument: true },
        },
      },
    });
    const contentById = new Map(contents.map((content) => [content.id, content]));
    const legacyPrices = contentIds.map((contentId) => {
      const content = contentById.get(contentId);
      const price = content ? Number(content.price) : Number.NaN;
      return Number.isSafeInteger(price) && price >= 0 ? price : null;
    });
    const legacyListedPrice = legacyPrices.length > 0 && legacyPrices.every((price) => price !== null)
      ? legacyPrices.reduce<number>((total, price) => total + (price ?? 0), 0)
      : null;
    const trialContentId = resolveCreatorPathTrialContentId(document);
    return {
      pathId: path.id,
      pathSlug: path.slug,
      pathRevision: path.publicRevision ?? path.draftRevision,
      pathFingerprint: path.publicFingerprint ?? '',
      creatorId: path.creatorId,
      title: document.title,
      pricingModel: 'PATH_FIXED',
      priceVnd: document.pricingModel === 'PATH_FIXED' ? document.priceVnd! : legacyListedPrice,
      trialContentId: trialContentId!,
      learningMode: document.learningMode ?? 'FREE',
      contentOrder: contentIds,
      contents: contentIds.map((contentId) => {
        const content = contentById.get(contentId);
        const version = content?.versions?.[0];
        let snapshotValid = false;
        try {
          if (version) {
            const snapshot = parseCreatorContentDocument(version.creatorContentDocument);
            snapshotValid = snapshot.lesson.stableLessonKey.length > 0;
          }
        } catch { /* Keep an invalid or deleted Content visible as unavailable in the manifest. */ }
        const available = Boolean(content && content.instructorId === path.creatorId && content.creatorResourceKind === 'CONTENT'
          && content.status === 'PUBLISHED' && content.discoveryStatus === 'VISIBLE' && content.servingStatus === 'AVAILABLE'
          && version && snapshotValid);
        return {
          contentId,
          courseVersionId: available && version ? version.id : null,
          title: available && version ? version.title : content?.title ?? 'Content không còn khả dụng',
          slug: content?.slug ?? null,
          available,
        };
      }),
    };
  }

  async getOwnerPathMetadata(pathId: string, creatorId: string): Promise<{ pathId: string; creatorId: string }> {
    const path = await this.prisma.creatorLearningPath.findFirst({
      where: { id: pathId, creatorId, status: { not: 'DELETED' }, publishedAt: { not: null }, archivedAt: null },
      select: { id: true, creatorId: true },
    });
    if (!path) throw new NotFoundException('Creator path not found');
    return { pathId: path.id, creatorId: path.creatorId };
  }

  async getThumbnailUploadAuthorization(pathId: string, creatorId: string): Promise<{ id: string; creatorId: string }> {
    const path = await this.prisma.creatorLearningPath.findFirst({
      where: { id: pathId, creatorId, status: { not: 'DELETED' } },
      select: { id: true, creatorId: true },
    });
    if (!path) throw new NotFoundException('Creator path not found');
    return path;
  }

  async generateThumbnail(actor: Actor, pathId: string, input: CreatorPathThumbnailInput): Promise<CreatorPathThumbnailImage> {
    await this.assertEligible(actor);
    const path = await this.loadOwned(actor.id, pathId);
    if (path.draftRevision !== input.expectedRevision) {
      throw new ConflictException('Bản nháp đã thay đổi. Hãy tải lại trước khi tạo ảnh.');
    }
    return requestCreatorPathThumbnail({ ...input, pathId: path.id }, actor.traceId);
  }

  async getPublic(slug: string, traceId: string): Promise<CreatorLearningPathPublicDto | null> {
    const path = await this.prisma.creatorLearningPath.findFirst({ where: { slug, publishedAt: { not: null }, archivedAt: null, moderationStatus: 'VISIBLE' } });
    if (!path) return null;
    const doc = parseCreatorLearningPathDocument(path.publicSnapshot);
    const [authors, projection] = await Promise.all([
      this.loadPublicAuthors([path.creatorId], traceId),
      fetchPublicCreators(traceId),
    ]);
    const profile = projection.available && projection.creatorIds.includes(path.creatorId)
      ? await this.prisma.instructorProfile.findUnique({ where: { instructorId: path.creatorId }, select: { slug: true } })
      : null;
    const author = authors.get(path.creatorId);
    return this.toPublicView(path as unknown as PathRecord, doc, {
      creatorName: author?.creatorName ?? null,
      creatorAvatar: author?.creatorAvatar ?? null,
      creatorProfileSlug: profile?.slug ?? null,
    });
  }

  private async loadPublicAuthors(creatorIds: string[], traceId: string, includeProfileSlug = false): Promise<Map<string, PublicPathAuthor>> {
    const ids = [...new Set(creatorIds)];
    const users = await fetchInternalUsersBatch(ids, traceId);
    const legacyIds = ids.filter((id) => {
      const account = users[id];
      return account && !account.avatar && !account.avatarCustomized;
    });
    const profiles = legacyIds.length ? await this.prisma.instructorProfile.findMany({
      where: { instructorId: { in: legacyIds } },
      select: { instructorId: true, avatar: true },
    }) : [];
    const legacyAvatars = new Map(profiles.map(({ instructorId, avatar }) => [instructorId, avatar]));
    const slugs = includeProfileSlug && ids.length ? await this.prisma.instructorProfile.findMany({
      where: { instructorId: { in: ids } },
      select: { instructorId: true, slug: true },
    }) : [];
    const profileByCreator = new Map(slugs.map((profile) => [profile.instructorId, profile]));

    return new Map(ids.map((id) => [id, {
      creatorName: users[id]?.name ?? null,
      creatorAvatar: resolveCreatorAvatar(users[id], legacyAvatars.get(id)),
      ...(profileByCreator.get(id)?.slug ? { creatorProfileSlug: profileByCreator.get(id)!.slug } : {}),
    }]));
  }

  private async toPublicView(path: PathRecord, document: CreatorLearningPathDocument, author?: PublicPathAuthor): Promise<CreatorLearningPathPublicDto> {
    const entries = document.stages.flatMap((stage) => stage.entries);
    const courseIds = [...new Set(entries.flatMap((entry) => entry.kind === 'COURSE' ? [entry.courseId] : entry.kind === 'CONTENT' ? [entry.contentId] : []))];
    const courses = await this.prisma.course.findMany({
      where: { id: { in: courseIds } }, select: {
        id: true, title: true, slug: true, price: true, status: true, discoveryStatus: true, servingStatus: true, saleStatus: true,
        versions: { where: { status: 'PUBLISHED', creatorResourceKind: 'CONTENT' }, orderBy: { versionNumber: 'desc' }, take: 1, select: { id: true, title: true, creatorContentDocument: true } },
      },
    });
    const courseById = new Map(courses.map((course) => [course.id, course]));
    const contentIds = [...new Set(entries.flatMap((entry) => entry.kind === 'CONTENT' ? [entry.contentId] : []))];
    const trialContentId = document.schemaVersion === 2 ? resolveCreatorPathTrialContentId(document) : null;
    const legacyContentPrices = contentIds.map((contentId) => {
      const course = courseById.get(contentId);
      const price = course ? Number(course.price) : Number.NaN;
      return Number.isSafeInteger(price) && price >= 0 ? price : null;
    });
    const legacyListedPrice = document.schemaVersion === 2 && legacyContentPrices.length > 0 && legacyContentPrices.every((price) => price !== null)
      ? legacyContentPrices.reduce<number>((total, price) => total + (price ?? 0), 0)
      : null;
    const pathPriceVnd = document.pricingModel === 'PATH_FIXED' ? document.priceVnd ?? null : legacyListedPrice;
    const itemIds = [...new Set(entries.filter((entry) => entry.kind === 'SYSTEM_ITEM').map((entry) => entry.itemId))];
    const itemRefs = await Promise.all(itemIds.map(async (id) => [id, await this.roadmaps.getPublicItemReference(id)] as const));
    const itemById = new Map(itemRefs);
    const stages = document.stages.map((stage) => ({
      id: stage.id,
      title: stage.title,
      ...(stage.description === undefined ? {} : { description: stage.description }),
      entries: stage.entries.map((entry) => {
        if (entry.kind === 'EXTERNAL_FREE') return {
          id: entry.id, kind: entry.kind, title: entry.title, context: entry.context, href: entry.url,
          availability: 'AVAILABLE' as const, access: 'EXTERNAL' as const, price: null, reason: null,
        };
        if (entry.kind === 'SYSTEM_ITEM') {
          const item = itemById.get(entry.itemId);
          return {
            id: entry.id, kind: entry.kind, title: item?.title ?? 'Nội dung hiện không khả dụng', context: entry.context,
            href: item ? `${item.href}?returnTo=${encodeURIComponent(`/creator-paths/${path.slug}`)}` : null,
            availability: item ? 'AVAILABLE' as const : 'UNAVAILABLE' as const,
            access: 'FREE' as const, price: 0, reason: item ? null : 'Nội dung đã rời khỏi danh mục công khai.',
          };
        }
        if (entry.kind === 'CONTENT') {
          const course = courseById.get(entry.contentId);
          const version = course?.versions?.[0];
          let stableLessonKey: string | null = null;
          try {
            if (version) stableLessonKey = parseCreatorContentDocument(version.creatorContentDocument).lesson.stableLessonKey;
          } catch { /* A malformed legacy snapshot remains unavailable in this public view. */ }
          const available = Boolean(course && course.status === 'PUBLISHED' && course.discoveryStatus === 'VISIBLE'
            && course.servingStatus === 'AVAILABLE' && version && stableLessonKey);
          const returnTo = `/creator-paths/${path.slug}`;
          const href = available && course && stableLessonKey && version
            ? `/learn/${encodeURIComponent(course.id)}?creatorVersionId=${encodeURIComponent(version.id)}&returnTo=${encodeURIComponent(returnTo)}`
            : null;
          return {
            id: entry.id, kind: entry.kind, contentId: entry.contentId, ...(version ? { courseVersionId: version.id } : {}),
            ...(stableLessonKey ? { lessonKey: stableLessonKey } : {}),
            title: available && version ? version.title : 'Content hiện không khả dụng', context: entry.context, href,
            availability: available ? 'AVAILABLE' as const : 'UNAVAILABLE' as const,
            access: available
              ? pathPriceVnd === 0 || entry.contentId === trialContentId ? 'FREE' as const : 'PAID' as const
              : 'UNKNOWN' as const,
            price: null, reason: available ? null : 'Content hoặc phiên bản đã chọn không còn khả dụng.',
          };
        }
        const course = courseById.get(entry.courseId);
        const available = Boolean(course && course.status === 'PUBLISHED' && course.discoveryStatus === 'VISIBLE' && course.servingStatus === 'AVAILABLE');
        const price = available && course ? Number(course.price) : null;
        return {
          id: entry.id, kind: entry.kind, title: available && course ? course.title : 'Khóa học hiện không khả dụng', context: entry.context,
          href: available && course ? `/learn/${encodeURIComponent(course.id)}?returnTo=${encodeURIComponent(`/creator-paths/${path.slug}`)}` : null,
          availability: available ? 'AVAILABLE' as const : 'UNAVAILABLE' as const,
          access: available ? (price === 0 ? 'FREE' as const : 'PAID' as const) : 'UNKNOWN' as const,
          price, reason: available ? (course?.saleStatus === 'OPEN' ? null : 'Khóa học hiện tạm dừng đăng ký mới.') : 'Khóa học chưa được công bố hoặc không còn khả dụng.',
        };
      }),
    }));
    return {
      id: path.id, slug: path.slug, revision: path.publicRevision ?? path.draftRevision, creatorId: path.creatorId,
      creatorName: author?.creatorName ?? null,
      creatorAvatar: author?.creatorAvatar ?? null,
      ...(author?.creatorProfileSlug === undefined ? {} : { creatorProfileSlug: author.creatorProfileSlug }),
      ...(document.schemaVersion === 2 ? { schemaVersion: 2 as const } : {}),
      ...(document.schemaVersion === 2 ? { pricingModel: 'PATH_FIXED' as const, priceVnd: pathPriceVnd, trialContentId } : {}),
      learningMode: document.learningMode ?? 'FREE',
      title: document.title, description: document.description, goal: document.goal,
      targetAudience: document.targetAudience,
      ...(document.learningOutcomes === undefined ? {} : { learningOutcomes: document.learningOutcomes }),
      prerequisites: document.prerequisites,
      estimatedHours: document.estimatedHours, thumbnailUrl: document.thumbnailUrl ?? null, stages,
      publishedAt: path.publishedAt?.toISOString() ?? '', fingerprint: path.publicFingerprint ?? '',
    };
  }
}
