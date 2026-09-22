import { logger } from '@lms/logger';

const COURSE_SERVICE_URL = (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');
const INTERNAL_SERVICE_SECRET = process.env.INTERNAL_SERVICE_SECRET || '';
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
  activeVersionId?: string | null;
  activeVersionNumber?: number | null;
}

export interface TechnologyOpportunityInfo {
  id: string;
  slug: string;
  title: string;
  sourceUrl: string;
  contentType: string;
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
  };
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

export interface LearningPathVersionSnapshot {
  id: string;
  pathKey: string;
  version: number;
  goalId: string;
  topicKey: string | null;
  status: string;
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
    courseVersion: { id: string; versionNumber: number; status: string; title: string } | null;
  }>;
}

export interface SkillFrameworkSnapshot {
  id: string;
  version: number;
  status: string;
  skills: Array<{ key: string }>;
}

export interface GoalPackRequirementSnapshot {
  claimKey: string;
  description: string;
  conceptKeys: string[];
  skillKeys: string[];
  unitKeys: string[];
  criteria: Array<{
    key: string;
    source: 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL';
    producerVersionId?: string;
    minScore?: number;
    itemKeys?: string[];
    rubricKeys?: string[];
    retrievalItemIds?: string[];
  }>;
  verification?: { requiresDelayedRecall?: boolean };
  freshnessWindowDays?: number | null;
  definitionVersion?: string;
}

export interface GoalLearningPackVersionSnapshot {
  id: string;
  packKey: string;
  title: string;
  description: string | null;
  goalId: string;
  version: number;
  status: string;
  publishedAt: string | null;
  targetClaims: unknown;
  requirements: GoalPackRequirementSnapshot[];
  prerequisites: unknown;
  sourceReferences: unknown;
  units: Array<Record<string, unknown>>;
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
export async function getCourseById(courseId: string): Promise<CourseBasicInfo | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    const res = await fetch(`${COURSE_SERVICE_URL}/internal/courses/${courseId}`, {
      signal: controller.signal,
      headers: {
        'x-internal-call': 'learning-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
      },
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const json = (await res.json()) as any;
    return json?.data ?? null;
  } catch (err) {
    logger.warn({ err, courseId }, '[learning-service] getCourseById failed');
    return null;
  }
}

export async function getTechnologyOpportunityById(id: string): Promise<TechnologyOpportunityInfo | null> {
  try {
    const res = await fetch(`${COURSE_SERVICE_URL}/internal/technology-opportunities/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'x-internal-call': 'learning-service', 'x-internal-secret': INTERNAL_SERVICE_SECRET },
    });
    if (!res.ok) return null;
    const json = await res.json() as { data?: TechnologyOpportunityInfo };
    return json.data ?? null;
  } catch (err) {
    logger.warn({ err, id }, '[learning-service] getTechnologyOpportunityById failed');
    return null;
  }
}

export async function getCourseVersionById(versionId: string): Promise<CourseVersionInfo | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(`${COURSE_SERVICE_URL}/internal/course-versions/${encodeURIComponent(versionId)}`, {
      signal: controller.signal,
      headers: {
        'x-internal-call': 'learning-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: CourseVersionInfo };
    return json.data ?? null;
  } catch (err) {
    logger.warn({ err, versionId }, '[learning-service] getCourseVersionById failed');
    return null;
  }
}

export async function getLearningPathVersionSnapshot(pathVersionId: string): Promise<LearningPathVersionSnapshot | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(`${COURSE_SERVICE_URL}/internal/learning-path-versions/${encodeURIComponent(pathVersionId)}/snapshot`, {
      signal: controller.signal,
      headers: {
        'x-internal-call': 'learning-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: LearningPathVersionSnapshot };
    return json.data ?? null;
  } catch (err) {
    logger.warn({ err, pathVersionId }, '[learning-service] getLearningPathVersionSnapshot failed');
    return null;
  }
}

export async function getCurrentSkillFrameworkSnapshot(): Promise<SkillFrameworkSnapshot | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(`${COURSE_SERVICE_URL}/internal/skill-frameworks/current`, {
      signal: controller.signal,
      headers: {
        'x-internal-call': 'learning-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: SkillFrameworkSnapshot | null };
    return json.data ?? null;
  } catch (err) {
    logger.warn({ err }, '[learning-service] getCurrentSkillFrameworkSnapshot failed');
    return null;
  }
}

export async function getGoalLearningPackVersionSnapshot(versionId: string): Promise<GoalLearningPackVersionSnapshot | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(`${COURSE_SERVICE_URL}/internal/goal-pack-versions/${encodeURIComponent(versionId)}/snapshot`, {
      signal: controller.signal,
      headers: {
        'x-internal-call': 'learning-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: GoalLearningPackVersionSnapshot };
    return json.data ?? null;
  } catch (err) {
    logger.warn({ err, versionId }, '[learning-service] getGoalLearningPackVersionSnapshot failed');
    return null;
  }
}

/**
 * Lay thong tin lesson tu course-service (internal API).
 */
export async function getLessonById(lessonId: string): Promise<LessonBasicInfo | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    const res = await fetch(`${COURSE_SERVICE_URL}/internal/lessons/${lessonId}`, {
      signal: controller.signal,
      headers: {
        'x-internal-call': 'learning-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
      },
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

    const res = await fetch(`${COURSE_SERVICE_URL}/internal/courses/${courseId}/curriculum`, {
      signal: controller.signal,
      headers: {
        'x-internal-call': 'learning-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
      },
    });
    clearTimeout(timer);

    if (!res.ok) {
      logger.warn({ status: res.status, courseId }, '[learning-service] getCourseCurriculum failed');
      return null;
    }
    const json = (await res.json()) as any;
    const data = json?.data;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.curriculum)) return data.curriculum;
    return null;
  } catch (err) {
    logger.warn({ err, courseId }, '[learning-service] getCourseCurriculum failed');
    return null;
  }
}
