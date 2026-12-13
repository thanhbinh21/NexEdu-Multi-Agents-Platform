import { fetchWithTimeout } from './http.js';
import { logger } from '@lms/logger';
import { internalHeaders } from '@lms/nestjs-common';
import { ServiceUnavailableException } from '@nestjs/common';
import type { CourseSupportPromise, CourseVersionResourceManifest, CreatorContentDocument, CreatorContentSnapshot, CreatorLearningPathPurchaseCatalog, CreatorPathQaContextDto, CreatorResourceManifest, CreatorSkillComposition } from '@lms/types';
import { CreatorSkillCompositionSchema } from '@lms/types';

const COURSE_SERVICE_URL = (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');
const TIMEOUT_MS = 8000;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CourseBasicInfo {
  id: string;
  price: number;
  status: string;
  title: string;
  slug: string;
  thumbnail: string | null;
  totalLessons: number;
  totalDuration: number;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  instructorId: string;
  creatorResourceKind: 'COURSE' | 'SKILL' | 'CONTENT';
  servingStatus: 'AVAILABLE' | 'UNAVAILABLE';
  activeVersionId?: string | null;
  activeVersionNumber?: number | null;
  qaEnabled?: boolean | null;
  qaConfigurationRevision?: number;
}

export interface CourseLookupOptions {
  throwOnUnavailable?: boolean;
  signal?: AbortSignal;
}

export interface CreatorContentCatalogEntry {
  id: string;
  title: string;
  slug: string;
  activeVersionId: string | null;
}

export interface CreatorCourseCatalogEntry {
  id: string;
  title: string;
}

export interface CreatorPathBatchMetadata {
  creatorId?: string;
  id: string;
  slug: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  estimatedHours: number | null;
  learningMode: string;
  status: string;
}

export interface LessonCompanionContext {
  courseId: string;
  courseVersionId: string;
  lessonVersionId: string;
  stableLessonKey: string;
  title: string;
  kind: 'ARTICLE' | 'VIDEO';
  contentHash: string;
  fragments: Array<{
    locator: string;
    text: string;
    sourceKind: 'ARTICLE' | 'APPROVED_TRANSCRIPT';
    artifactId?: string;
    contentHash: string;
  }>;
  providerUse: { eligible: false; basisIds: [] };
}

export interface CatalogSnapshotLookupOptions {
  throwOnUnavailable?: boolean;
}

export type CreatorResourceManifestLookup =
  | { status: 'AVAILABLE'; manifest: CreatorResourceManifest }
  | { status: 'UNSUPPORTED' | 'MISSING' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStrictCourseBasicInfo(value: unknown, courseId: string): value is CourseBasicInfo {
  return isRecord(value)
    && value.id === courseId
    && typeof value.title === 'string'
    && value.title.trim().length > 0
    && typeof value.instructorId === 'string'
    && value.instructorId.trim().length > 0
    && ['COURSE', 'SKILL', 'CONTENT'].includes(String(value.creatorResourceKind))
    && (value.servingStatus === 'AVAILABLE' || value.servingStatus === 'UNAVAILABLE')
    && typeof value.totalLessons === 'number'
    && Number.isFinite(value.totalLessons)
    && value.totalLessons >= 0;
}

function isCourseVersionWithSafeCurriculum(value: unknown, versionId: string): value is CourseVersionInfo {
  if (!isRecord(value)
    || value.id !== versionId
    || (value.creatorResourceKind !== undefined && !['CONTENT', 'SKILL', 'COURSE'].includes(String(value.creatorResourceKind)))
    || !Array.isArray(value.sections)
    || !isRecord(value.completionPolicy)
    || !Array.isArray(value.completionPolicy.requiredLessonKeys)
    || !Array.isArray(value.completionPolicy.requiredAssessmentKeys)) {
    return false;
  }

  if (value.creatorComposition !== undefined && value.creatorComposition !== null
    && !CreatorSkillCompositionSchema.safeParse(value.creatorComposition).success) return false;

  return value.sections.every((section) => isRecord(section)
    && Array.isArray(section.lessons)
    && section.lessons.every((lesson) => isRecord(lesson) && typeof lesson.id === 'string'));
}

export interface LessonBasicInfo {
  id: string;
  courseId: string;
  chapterId: string;
  isFree: boolean;
  duration: number;
  title: string;
}

export interface ChapterWithLessons {
  id: string;
  title: string;
  order: number;
  lessons: Array<{
    id: string;
    title: string;
    order: number;
    content: string | null;
    videoUrl: string | null;
    sourceType: string;
    duration: number;
    isFree: boolean;
  }>;
}

export interface CourseVersionInfo {
  creatorResourceKind?: 'CONTENT' | 'SKILL' | 'COURSE';
  id: string;
  courseId: string;
  versionNumber: number;
  status: 'PUBLISHED' | 'RETIRED';
  title: string;
  description: string | null;
  completionPolicy: {
    schemaVersion: number;
    evaluatorVersion: string;
    requiredLessonKeys: string[];
    requiredAssessmentKeys: string[];
    minPassScore?: number;
    certificateEligible?: boolean;
    supportPromise?: CourseSupportPromise | null;
  };
  creatorContent?: CreatorContentSnapshot | null;
  creatorContentDocument?: CreatorContentDocument | null;
  creatorComposition?: CreatorSkillComposition | null;
  sections: Array<{
    id: string;
    stableSectionKey: string;
    title: string;
    order: number;
    lessons: Array<{
      id: string;
      stableLessonKey: string;
      title: string;
      order: number;
      type: 'VIDEO' | 'ARTICLE';
      videoSource: 'UPLOAD' | 'YOUTUBE' | null;
      mediaAssetId: string | null;
      videoUrl: string | null;
      content: string | null;
      duration: number;
      isRequired: boolean;
      isFree: boolean;
      completionRule: { type: 'WATCH_THRESHOLD' | 'ACKNOWLEDGE'; thresholdPercent?: number };
    }>;
  }>;
}

// ─── Functions ────────────────────────────────────────────────────────────────

/**
 * Derive contentType from lesson data:
 * - If videoUrl is set and sourceType is YOUTUBE  -> 'YOUTUBE'
 * - If videoUrl is set and sourceType is UPLOAD    -> 'VIDEO'
 * - If content (text) is set                       -> 'TEXT'
 * - Otherwise                                      -> null
 */
function deriveContentType(
  content: string | null,
  videoUrl: string | null,
  sourceType: string | null,
): 'TEXT' | 'VIDEO' | 'YOUTUBE' | null {
  if (videoUrl) {
    if (sourceType === 'YOUTUBE') return 'YOUTUBE';
    return 'VIDEO';
  }
  if (content) return 'TEXT';
  return null;
}

/**
 * Lay thong tin course tu course-service (internal API).
 * Chi tra ve thong tin co ban, KHONG bao gom chapters/lessons.
 */
export async function getCourseById(courseId: string, options: CourseLookupOptions = {}): Promise<CourseBasicInfo | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const abort = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) abort();
    else options.signal?.addEventListener('abort', abort, { once: true });

    try {
      const res = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/courses/${courseId}`, {
        signal: controller.signal,
        headers: internalHeaders('learning-service'),
      });
      if (res.status === 404) {
        if (!options.throwOnUnavailable) return null;
        const missingResponse: unknown = await res.json();
        if (isRecord(missingResponse)
          && missingResponse.success === false
          && missingResponse.code === 404
          && missingResponse.data === null) {
          return null;
        }
        throw new ServiceUnavailableException('Course response unavailable');
      }
      if (!res.ok) throw new ServiceUnavailableException('Course dependency unavailable');
      const json: unknown = await res.json();
      if (options.throwOnUnavailable) {
        if (!isRecord(json)
          || json.success !== true
          || json.code !== res.status
          || !isStrictCourseBasicInfo(json.data, courseId)) {
          throw new ServiceUnavailableException('Course response unavailable');
        }
        return json.data;
      }
      if (!isRecord(json) || !json.data) throw new ServiceUnavailableException('Course response unavailable');
      return json.data as CourseBasicInfo;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
    }
  } catch (err) {
    logger.warn({ err, courseId }, '[learning-service] getCourseById failed');
    if (options.throwOnUnavailable) {
      throw err instanceof ServiceUnavailableException
        ? err
        : new ServiceUnavailableException('Course dependency unavailable; retry the current version');
    }
    return null;
  }
}

export async function getCourseVersionById(versionId: string, options: CourseLookupOptions = {}): Promise<CourseVersionInfo | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const abort = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) abort();
    else options.signal?.addEventListener('abort', abort, { once: true });
    try {
      const res = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/course-versions/${encodeURIComponent(versionId)}`, {
        signal: controller.signal,
        headers: internalHeaders('learning-service'),
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new ServiceUnavailableException('Course dependency unavailable');
      const json = (await res.json()) as { data?: unknown };
      if (!isCourseVersionWithSafeCurriculum(json?.data, versionId)) {
        throw new ServiceUnavailableException('Course version unavailable');
      }
      return json.data;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
    }
  } catch (err) {
    logger.warn({ event: 'course.version.lookup_failed', versionId }, '[learning-service] getCourseVersionById failed');
    if (options.throwOnUnavailable) {
      throw err instanceof ServiceUnavailableException
        ? err
        : new ServiceUnavailableException('Course dependency unavailable; retry the current version');
    }
    return null;
  }
}

export async function getCoursesAndVersionsBatch(
  courseIds: string[],
  versionIds: string[],
  options: CourseLookupOptions = {},
): Promise<{ courses: Record<string, CourseBasicInfo>; versions: Record<string, CourseVersionInfo> }> {
  const uniqueCourseIds = Array.from(new Set(courseIds.filter(Boolean)));
  const uniqueVersionIds = Array.from(new Set(versionIds.filter(Boolean)));
  const courses: Record<string, CourseBasicInfo> = {};
  const versions: Record<string, CourseVersionInfo> = {};
  if (uniqueCourseIds.length === 0 && uniqueVersionIds.length === 0) {
    return { courses, versions };
  }

  const chunkSize = 50;
  const totalChunks = Math.max(
    1,
    Math.ceil(uniqueCourseIds.length / chunkSize),
    Math.ceil(uniqueVersionIds.length / chunkSize),
  );

  try {
    for (let i = 0; i < totalChunks; i++) {
      const courseChunk = uniqueCourseIds.slice(i * chunkSize, (i + 1) * chunkSize);
      const versionChunk = uniqueVersionIds.slice(i * chunkSize, (i + 1) * chunkSize);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      const abort = () => controller.abort(options.signal?.reason);
      if (options.signal?.aborted) abort();
      else options.signal?.addEventListener('abort', abort, { once: true });

      try {
        const res = await fetchWithTimeout(
          `${COURSE_SERVICE_URL}/internal/courses/batch`,
          {
            method: 'POST',
            signal: controller.signal,
            headers: {
              ...internalHeaders('learning-service'),
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ courseIds: courseChunk, versionIds: versionChunk }),
          },
          TIMEOUT_MS,
          'READ',
        );
        if (!res.ok) throw new ServiceUnavailableException('Course dependency unavailable');
        const json: unknown = await res.json();
        if (!isRecord(json)
          || json.success !== true
          || json.code !== res.status
          || !isRecord(json.data)
          || !Array.isArray(json.data.courses)
          || !Array.isArray(json.data.versions)) {
          throw new ServiceUnavailableException('Course response unavailable');
        }
        for (const item of json.data.courses) {
          const id = isRecord(item) && typeof item.id === 'string' ? item.id : '';
          if (!id || !isStrictCourseBasicInfo(item, id)) {
            throw new ServiceUnavailableException('Course response unavailable');
          }
          courses[id] = item;
        }
        for (const item of json.data.versions) {
          const id = isRecord(item) && typeof item.id === 'string' ? item.id : '';
          if (!id || !isCourseVersionWithSafeCurriculum(item, id)) {
            throw new ServiceUnavailableException('Course version unavailable');
          }
          versions[id] = item;
        }
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', abort);
      }
    }
    return { courses, versions };
  } catch (err) {
    logger.warn({ event: 'course.batch.lookup_failed', courseCount: uniqueCourseIds.length, versionCount: uniqueVersionIds.length }, '[learning-service] getCoursesAndVersionsBatch failed');
    if (options.throwOnUnavailable) {
      throw err instanceof ServiceUnavailableException
        ? err
        : new ServiceUnavailableException('Course dependency unavailable; retry the library');
    }
    return { courses, versions };
  }
}

function isCreatorPathPurchaseManifest(value: unknown, expectedPathId: string): value is CreatorLearningPathPurchaseCatalog {
  if (!isRecord(value) || value.pathId !== expectedPathId || !Number.isSafeInteger(value.pathRevision) || Number(value.pathRevision) < 0
    || typeof value.pathFingerprint !== 'string' || !value.pathFingerprint || value.pathFingerprint.length > 128
    || typeof value.creatorId !== 'string' || !value.creatorId || typeof value.title !== 'string' || !value.title.trim()
      || (value.learningMode !== undefined && value.learningMode !== 'FREE' && value.learningMode !== 'SEQUENTIAL')
    || !Array.isArray(value.contents) || value.contents.length < 1 || value.contents.length > 200) return false;
  const seen = new Set<string>();
  return value.contents.every((item) => isRecord(item)
    && typeof item.contentId === 'string' && /^[0-9a-f-]{36}$/i.test(item.contentId)
    && !seen.has(item.contentId) && Boolean(seen.add(item.contentId))
    && (item.courseVersionId === null || (typeof item.courseVersionId === 'string' && /^[0-9a-f-]{36}$/i.test(item.courseVersionId)))
    && typeof item.title === 'string'
    && (item.slug === null || typeof item.slug === 'string')
    && typeof item.available === 'boolean'
    && (!item.available || (item.courseVersionId !== null && item.slug !== null)))
    && value.pricingModel === 'PATH_FIXED'
    && (value.priceVnd === null || (Number.isSafeInteger(value.priceVnd) && Number(value.priceVnd) >= 0))
    && typeof value.trialContentId === 'string' && seen.has(value.trialContentId);
}

type CreatorPathOwnerMetadata = { pathId: string; creatorId: string };

function isCreatorPathOwnerMetadata(
  value: unknown,
  expected: CreatorPathOwnerMetadata,
): value is CreatorPathOwnerMetadata {
  return isRecord(value)
    && Object.keys(value).every((key) => key === 'pathId' || key === 'creatorId')
    && value.pathId === expected.pathId
    && value.creatorId === expected.creatorId;
}

export async function getCreatorPathOwnerMetadata(
  pathId: string,
  creatorId: string,
  actorRole: string,
  options: CourseLookupOptions = {},
): Promise<CreatorPathOwnerMetadata | null> {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pathId)) return null;
    if (!creatorId.trim() || creatorId.length > 255 || actorRole.trim().toUpperCase() !== 'CREATOR') {
      throw new ServiceUnavailableException('Creator Path owner context is invalid');
    }

    const response = await fetchWithTimeout(
      `${COURSE_SERVICE_URL}/internal/creator-learning-paths/${encodeURIComponent(pathId)}/owner-metadata`,
      {
        signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          ...internalHeaders('learning-service'),
          'x-actor-id': creatorId,
          'x-actor-role': actorRole,
        },
      },
    );
    const envelope: unknown = await response.json();
    if (response.status === 404) {
      if (!isRecord(envelope) || envelope.success !== false || envelope.code !== 404 || envelope.data !== null) {
        throw new ServiceUnavailableException('Creator Path owner metadata response is invalid');
      }
      return null;
    }
    if (!response.ok || response.status !== 200) throw new ServiceUnavailableException('Creator Path owner metadata unavailable');
    if (!isRecord(envelope) || envelope.success !== true || envelope.code !== response.status
      || !isCreatorPathOwnerMetadata(envelope.data, { pathId, creatorId })) {
      throw new ServiceUnavailableException('Creator Path owner metadata response is invalid');
    }
    return envelope.data;
  } catch (error) {
    logger.warn({ event: 'learning.creator_path_owner_metadata.lookup_failed' }, 'Creator Path owner metadata lookup failed');
    if (options.throwOnUnavailable) {
      throw error instanceof ServiceUnavailableException
        ? error
        : new ServiceUnavailableException('Creator Path owner metadata unavailable; retry');
    }
    return null;
  }
}

export async function getCreatorPathPurchaseManifest(
  pathId: string,
  options: CourseLookupOptions = {},
): Promise<CreatorLearningPathPurchaseCatalog | null> {
  try {
    const res = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/creator-learning-paths/${encodeURIComponent(pathId)}/purchase-manifest`, {
      signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS),
      headers: internalHeaders('learning-service'),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new ServiceUnavailableException('Creator Path dependency unavailable');
    const json: unknown = await res.json();
    if (!isRecord(json) || !isCreatorPathPurchaseManifest(json.data, pathId)) {
      throw new ServiceUnavailableException('Creator Path purchase manifest is invalid');
    }
    return json.data;
  } catch (err) {
    logger.warn({ event: 'learning.creator_path_manifest.lookup_failed' }, 'Creator Path purchase manifest lookup failed');
    if (options.throwOnUnavailable) {
      throw err instanceof ServiceUnavailableException ? err : new ServiceUnavailableException('Creator Path unavailable; retry');
    }
    return null;
  }
}

export async function getCreatorPathsMetadataBatch(
  pathIds: string[],
  options: CourseLookupOptions = {},
): Promise<Record<string, CreatorPathBatchMetadata>> {
  const uniquePathIds = Array.from(new Set(pathIds.filter((id) => typeof id === 'string' && id.trim().length > 0)));
  const metadataById: Record<string, CreatorPathBatchMetadata> = {};
  if (uniquePathIds.length === 0) return metadataById;

  const chunkSize = 50;
  try {
    for (let i = 0; i < uniquePathIds.length; i += chunkSize) {
      const chunk = uniquePathIds.slice(i, i + chunkSize);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      const abort = () => controller.abort(options.signal?.reason);
      if (options.signal?.aborted) abort();
      else options.signal?.addEventListener('abort', abort, { once: true });

      try {
        const res = await fetchWithTimeout(
          `${COURSE_SERVICE_URL}/internal/creator-learning-paths/batch`,
          {
            method: 'POST',
            signal: controller.signal,
            headers: {
              ...internalHeaders('learning-service'),
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ pathIds: chunk }),
          },
          TIMEOUT_MS,
          'READ',
        );
        if (!res.ok) throw new ServiceUnavailableException('Creator Path dependency unavailable');
        const json: unknown = await res.json();
        if (!isRecord(json)
          || json.success !== true
          || json.code !== res.status
          || !isRecord(json.data)
          || !Array.isArray(json.data.paths)) {
          throw new ServiceUnavailableException('Creator Path batch response unavailable');
        }
        for (const item of json.data.paths) {
          if (!isRecord(item) || typeof item.id !== 'string' || typeof item.title !== 'string') continue;
          metadataById[item.id] = {
            ...(typeof item.creatorId === 'string' ? { creatorId: item.creatorId } : {}),
            id: item.id,
            slug: typeof item.slug === 'string' ? item.slug : '',
            title: item.title,
            description: typeof item.description === 'string' ? item.description : null,
            thumbnailUrl: typeof item.thumbnailUrl === 'string' ? item.thumbnailUrl : null,
            estimatedHours: typeof item.estimatedHours === 'number' && Number.isFinite(item.estimatedHours) ? item.estimatedHours : null,
            learningMode: typeof item.learningMode === 'string' ? item.learningMode : 'FREE',
            status: typeof item.status === 'string' ? item.status : 'PUBLISHED',
          };
        }
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', abort);
      }
    }
    return metadataById;
  } catch (err) {
    logger.warn({ event: 'creator_path.batch.lookup_failed', pathCount: uniquePathIds.length }, '[learning-service] getCreatorPathsMetadataBatch failed');
    if (options.throwOnUnavailable) {
      throw err instanceof ServiceUnavailableException
        ? err
        : new ServiceUnavailableException('Creator Path dependency unavailable; retry the library');
    }
    return metadataById;
  }
}

function isCreatorPathQaContext(
  value: unknown,
  expected: { pathId: string; pathRevision: number; courseId: string; courseVersionId: string },
): value is CreatorPathQaContextDto {
  return isRecord(value)
    && value.pathId === expected.pathId
    && value.pathRevision === expected.pathRevision
    && value.courseId === expected.courseId
    && value.courseVersionId === expected.courseVersionId
    && Number.isSafeInteger(value.qaConfigurationRevision)
    && Number(value.qaConfigurationRevision) >= 0
    && typeof value.creatorId === 'string'
    && value.creatorId.length > 0
    && typeof value.membershipValid === 'boolean'
    && (value.qaEnabled === null || typeof value.qaEnabled === 'boolean')
    && typeof value.actorCanManage === 'boolean';
}

export async function getCreatorPathQaContext(
  pathId: string,
  pathRevision: number,
  courseId: string,
  courseVersionId: string,
  actorId: string,
  actorRole: string,
): Promise<CreatorPathQaContextDto | null> {
  try {
    const query = new URLSearchParams({ courseId, courseVersionId, revision: String(pathRevision) });
    const response = await fetchWithTimeout(
      `${COURSE_SERVICE_URL}/internal/creator-learning-paths/${encodeURIComponent(pathId)}/qa-context?${query}`,
      {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          ...internalHeaders('learning-service'),
          'x-actor-id': actorId,
          'x-actor-role': actorRole,
        },
      },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new ServiceUnavailableException('Creator Path Q&A context unavailable');
    const json: unknown = await response.json();
    if (!isRecord(json) || json.success !== true || json.code !== response.status
      || !isCreatorPathQaContext(json.data, { pathId, pathRevision, courseId, courseVersionId })) {
      throw new ServiceUnavailableException('Creator Path Q&A context is invalid');
    }
    return json.data;
  } catch (error) {
    logger.warn({ event: 'learning.creator_path_qa_context.lookup_failed' }, 'Creator Path Q&A context lookup failed');
    throw error instanceof ServiceUnavailableException
      ? error
      : new ServiceUnavailableException('Creator Path Q&A context unavailable; retry');
  }
}

function isLessonCompanionContext(value: unknown, courseVersionId: string, lessonVersionId: string): value is LessonCompanionContext {
  if (!isRecord(value)
    || Object.keys(value).some((key) => !['courseId', 'courseVersionId', 'lessonVersionId', 'stableLessonKey', 'title', 'kind', 'contentHash', 'fragments', 'providerUse'].includes(key))
    || value.courseVersionId !== courseVersionId
    || value.lessonVersionId !== lessonVersionId
    || typeof value.courseId !== 'string'
    || !value.courseId
    || typeof value.stableLessonKey !== 'string'
    || !value.stableLessonKey
    || typeof value.title !== 'string'
    || !value.title.trim()
    || value.title.length > 200
    || !['ARTICLE', 'VIDEO'].includes(String(value.kind))
    || typeof value.contentHash !== 'string'
    || !/^[a-f0-9]{64}$/.test(value.contentHash)
    || !Array.isArray(value.fragments)
    || value.fragments.length > 6
    || !isRecord(value.providerUse)
    || Object.keys(value.providerUse).some((key) => !['eligible', 'basisIds'].includes(key))
    || value.providerUse.eligible !== false
    || !Array.isArray(value.providerUse.basisIds)
    || value.providerUse.basisIds.length !== 0) return false;

  return value.fragments.every((fragment) => isRecord(fragment)
    && Object.keys(fragment).every((key) => ['locator', 'text', 'sourceKind', 'artifactId', 'contentHash'].includes(key))
    && typeof fragment.locator === 'string'
    && fragment.locator.length <= 200
    && typeof fragment.text === 'string'
    && fragment.text.trim().length > 0
    && fragment.text.length <= 4000
    && (fragment.sourceKind === 'ARTICLE' || fragment.sourceKind === 'APPROVED_TRANSCRIPT')
    && (fragment.artifactId === undefined || typeof fragment.artifactId === 'string')
    && typeof fragment.contentHash === 'string'
    && /^[a-f0-9]{64}$/.test(fragment.contentHash));
}

export async function getLessonCompanionContext(
  courseVersionId: string,
  lessonVersionId: string,
  signal: AbortSignal,
): Promise<LessonCompanionContext | null> {
  try {
    const res = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/course-versions/${encodeURIComponent(courseVersionId)}/lessons/${encodeURIComponent(lessonVersionId)}/companion-context`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      headers: internalHeaders('learning-service'),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new ServiceUnavailableException('Course lesson context unavailable');
    const json = await res.json() as Record<string, unknown>;
    if (!isRecord(json) || !json.success || json.code !== 200
      || !isLessonCompanionContext(json.data, courseVersionId, lessonVersionId)) {
      throw new ServiceUnavailableException('Course lesson context unavailable');
    }
    return json.data;
  } catch (err) {
    logger.warn({ err, courseVersionId, lessonVersionId }, '[learning-service] getLessonCompanionContext failed');
    throw err instanceof ServiceUnavailableException
      ? err
      : new ServiceUnavailableException('Course lesson context unavailable; retry');
  }
}

export async function getCourseVersionResourceManifest(
  versionId: string,
  options: CourseLookupOptions = {},
): Promise<CourseVersionResourceManifest | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/course-versions/${encodeURIComponent(versionId)}/resource-manifest`, {
        signal: controller.signal,
        headers: internalHeaders('learning-service'),
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new ServiceUnavailableException('Course manifest dependency unavailable');
      const json = (await res.json()) as { data?: CourseVersionResourceManifest };
      return json.data ?? null;
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    logger.warn({ err, versionId }, '[learning-service] getCourseVersionResourceManifest failed');
    if (options.throwOnUnavailable) {
      throw err instanceof ServiceUnavailableException
        ? err
        : new ServiceUnavailableException('Course manifest unavailable; retry');
    }
    return null;
  }
}

/** Exact Creator metadata only; URLs and media asset IDs never cross this boundary. */
export async function getCreatorResourceManifest(courseId: string, versionId: string): Promise<CreatorResourceManifestLookup> {
  try {
    const response = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/courses/${encodeURIComponent(courseId)}/creator-resources/${encodeURIComponent(versionId)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: internalHeaders('learning-service'),
    });
    if (response.status === 404 || response.status === 409) {
      const json: unknown = await response.json();
      const status = response.status;
      if (!isRecord(json) || json.success !== false || json.code !== status || json.data !== null) {
        throw new Error('Invalid Creator manifest error envelope');
      }
      return { status: status === 404 ? 'MISSING' : 'UNSUPPORTED' };
    }
    if (!response.ok) throw new Error('Creator manifest owner unavailable');
    const json: unknown = await response.json();
    if (!isRecord(json) || json.success !== true || json.code !== response.status || !isCreatorResourceManifest(json.data, courseId, versionId)) {
      throw new Error('Invalid Creator resource manifest');
    }
    return { status: 'AVAILABLE', manifest: json.data };
  } catch (error) {
    logger.warn({ err: error, courseId, versionId }, '[learning-service] getCreatorResourceManifest failed');
    throw new ServiceUnavailableException('Creator resource manifest unavailable; retry without changing the saved path');
  }
}

function isCreatorResourceManifest(value: unknown, courseId: string, versionId: string): value is CreatorResourceManifest {
  if (!isRecord(value) || value.courseId !== courseId || value.courseVersionId !== versionId
    || Object.keys(value).some((key) => !['courseId', 'slug', 'title', 'courseVersionId', 'versionNumber', 'publicationStatus', 'saleStatus', 'servingStatus', 'discoveryStatus', 'price', 'access', 'newSelectable', 'retainedDeliverable', 'selectionReason', 'resources'].includes(key))
    || typeof value.slug !== 'string' || value.slug.trim().length === 0 || value.slug.length > 160
    || typeof value.title !== 'string' || value.title.trim().length === 0 || value.title.length > 300
    || !Number.isSafeInteger(value.versionNumber) || Number(value.versionNumber) < 1
    || !['PUBLISHED', 'RETIRED'].includes(String(value.publicationStatus))
    || !['OPEN', 'STOPPED'].includes(String(value.saleStatus))
    || !['AVAILABLE', 'UNAVAILABLE'].includes(String(value.servingStatus))
    || !['VISIBLE', 'REMOVED'].includes(String(value.discoveryStatus))
    || typeof value.price !== 'number' || !Number.isFinite(value.price) || value.price < 0
    || !['FREE', 'ENROLLMENT_REQUIRED'].includes(String(value.access))
    || typeof value.newSelectable !== 'boolean' || typeof value.retainedDeliverable !== 'boolean'
    || !(value.selectionReason === null || typeof value.selectionReason === 'string')
    || !Array.isArray(value.resources)) return false;
  return value.resources.every((resource) => isRecord(resource)
    && Object.keys(resource).every((key) => ['resourceKey', 'kind', 'title', 'summary'].includes(key))
    && typeof resource.resourceKey === 'string' && /^[A-Za-z0-9._:-]{1,160}$/.test(resource.resourceKey)
    && ['FILE', 'CODE', 'LINK'].includes(String(resource.kind))
    && typeof resource.title === 'string' && resource.title.trim().length > 0 && resource.title.length <= 300
    && (resource.summary === null || typeof resource.summary === 'string' && resource.summary.length <= 2_000)
    && !('uri' in resource) && !('mediaAssetId' in resource));
}

/**
 * Lay thong tin lesson tu course-service (internal API).
 */
export async function getLessonById(lessonId: string): Promise<LessonBasicInfo | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    const res = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/lessons/${lessonId}`, {
      signal: controller.signal,
      headers: internalHeaders('learning-service'),
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const json = (await res.json()) as any;
    return json?.data ?? null;
  } catch (err) {
    logger.warn({ err, lessonId }, '[learning-service] getLessonById failed');
    return null;
  }
}

/**
 * Lay danh sach chapter + lessons cua 1 course tu course-service (internal API).
 * Dung de render trang /learn.
 */
export async function getCourseCurriculum(
  courseId: string,
): Promise<ChapterWithLessons[] | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const res = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/courses/${courseId}/curriculum`, {
        signal: controller.signal,
        headers: internalHeaders('learning-service'),
      });
      if (res.status === 404) return null;
      if (!res.ok) {
        logger.warn({ status: res.status, courseId }, '[learning-service] getCourseCurriculum failed');
        throw new ServiceUnavailableException('Course dependency unavailable');
      }
      const json = (await res.json()) as any;
      const data = json?.data;
      if (Array.isArray(data)) return data;
      if (Array.isArray(data?.curriculum)) return data.curriculum;
      throw new ServiceUnavailableException('Course curriculum unavailable');
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    logger.warn({ err, courseId }, '[learning-service] getCourseCurriculum failed');
    throw err instanceof ServiceUnavailableException
      ? err
      : new ServiceUnavailableException('Course dependency unavailable; retry the current version');
  }
}

export async function getCreatorContentCatalog(creatorId: string, traceId = '', includeCourses = false): Promise<CreatorContentCatalogEntry[]> {
  try {
    const response = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/instructors/${encodeURIComponent(creatorId)}/courses`, {
      headers: internalHeaders('learning-service', traceId),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json();
    if (!response.ok || !isRecord(body) || body.success !== true || body.code !== response.status
      || !isRecord(body.data) || !Array.isArray(body.data.courses)) {
      throw new ServiceUnavailableException('Creator Content catalog is unavailable');
    }
    const entries: CreatorContentCatalogEntry[] = [];
    for (const raw of body.data.courses) {
      if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.title !== 'string' || typeof raw.slug !== 'string'
        || (raw.activeVersionId !== null && typeof raw.activeVersionId !== 'string')) {
        throw new ServiceUnavailableException('Creator Content catalog response is invalid');
      }
      if ((raw.creatorResourceKind === 'CONTENT' || (includeCourses && raw.creatorResourceKind === 'COURSE'))
        && raw.status === 'PUBLISHED' && raw.servingStatus === 'AVAILABLE') {
        entries.push({ id: raw.id, title: raw.title, slug: raw.slug, activeVersionId: raw.activeVersionId });
      }
    }
    return entries;
  } catch (error) {
    logger.warn({ err: error, creatorId, traceId }, 'Creator Content catalog lookup failed');
    throw error instanceof ServiceUnavailableException
      ? error
      : new ServiceUnavailableException('Creator Content catalog is unavailable; retry analytics');
  }
}

export async function getCreatorCourseCatalog(creatorId: string, traceId = ''): Promise<CreatorCourseCatalogEntry[]> {
  try {
    const response = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/instructors/${encodeURIComponent(creatorId)}/courses`, {
      headers: internalHeaders('learning-service', traceId),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json();
    if (!response.ok || !isRecord(body) || body.success !== true || body.code !== response.status
      || !isRecord(body.data) || !Array.isArray(body.data.courses)) {
      throw new ServiceUnavailableException('Creator course catalog is unavailable');
    }
    const courses: CreatorCourseCatalogEntry[] = [];
    for (const course of body.data.courses) {
      if (!isRecord(course) || typeof course.id !== 'string' || !course.id
        || typeof course.title !== 'string' || !course.title.trim()) {
        throw new ServiceUnavailableException('Creator course catalog response is invalid');
      }
      courses.push({ id: course.id, title: course.title });
    }
    return courses;
  } catch {
    logger.warn({ creatorId, traceId, code: 'CREATOR_COURSE_CATALOG_UNAVAILABLE' }, 'Creator Q&A course catalog lookup failed');
    throw new ServiceUnavailableException('Creator course catalog is unavailable; retry Q&A inbox');
  }
}
