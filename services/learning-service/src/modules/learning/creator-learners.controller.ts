import { ConflictException, Controller, ForbiddenException, Get, Post, Req, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import type {
  CreatorLearnerDetailDto,
  CreatorLearnerLessonDto,
  CreatorLearnerListDto,
  CreatorLearnerPathContentDto,
  CreatorLearnerPathDto,
  CreatorLearnerStatus,
  CreatorLearnerSummaryDto,
} from '@lms/types';
import { logger } from '@lms/logger';
import { checkCreatorMutationEligibility, getUsersBatch, type UserSummary } from '../../infrastructure/clients/auth-client.js';
import { getCreatorPathOwnerMetadata, getCreatorPathPurchaseManifest, getCourseVersionById, type CourseVersionInfo } from '../../infrastructure/clients/course-client.js';
import { sendCreatorLearningReminder } from '../../infrastructure/clients/notification-client.js';
import { AuthGuard } from '@lms/nestjs-common';
import { type Request, createResponseAdapter, readHeaderValue } from '../../common/http.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const LEARNER_STATUSES = new Set(['IN_PROGRESS', 'STALLED', 'COMPLETED']);
const INACTIVITY_THRESHOLD_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_REMINDER_TITLE_LENGTH = 120;
const MAX_REMINDER_BODY_LENGTH = 1000;
const MAX_PATH_REGISTRATIONS = 5000;
const MAX_PATH_ENROLLMENTS = 50_000;
const MAX_PROGRESS_ROWS = 50_000;
const MAX_PINNED_VERSIONS = 1000;
const MAX_REMINDER_PATH_REGISTRATIONS = 200;
const AUTH_USER_BATCH_SIZE = 100;
const COURSE_VERSION_READ_CONCURRENCY = 8;

type ParsedLearnerQuery = {
  page: number;
  limit: number;
  search: string;
  pathId: string | null;
  pathIds: string[];
  status: CreatorLearnerStatus | null;
};

type CreatorLearnerProfile = CreatorLearnerDetailDto['learner'];
type CreatorPathManifestEntry = { contentId: string; learnedCourseVersionId: string };
type CreatorPathRegistration = {
  id: string;
  userId: string;
  pathId: string;
  pathRevision: number;
  pathTitle: string;
  contentOrder: string[];
  entriesByContent: Map<string, CreatorPathManifestEntry>;
  enrolledAt: Date;
};
type EnrollmentRecord = {
  id: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  enrolledAt: Date;
};
type CompletionEvidenceRecord = { enrollmentId: string; lessonVersionId: string; stableLessonKey: string; completedAt: Date };
type ResumeStateRecord = { enrollmentId: string; lessonVersionId: string; stableLessonKey: string; positionSec: number; updatedAt: Date };
type CompletionDecisionRecord = { enrollmentId: string; courseVersionId: string; outcome: string; evaluatedAt: Date };
type PathProgressRows = {
  enrollmentsByUserContent: Map<string, EnrollmentRecord>;
  evidencesByEnrollment: Map<string, CompletionEvidenceRecord[]>;
  resumeStatesByEnrollment: Map<string, ResumeStateRecord[]>;
  decisionsByEnrollmentVersion: Map<string, CompletionDecisionRecord>;
  versionsById: Map<string, CourseVersionInfo | null>;
};

class CreatorLearnerScopeTooLargeError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(res: ReturnType<typeof createResponseAdapter>, traceId: string, status: number, message: string) {
  return res.status(status).json({ success: false, code: status, message, data: null, trace_id: traceId });
}

function parsePositiveInteger(value: unknown, fallback: number, max: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= max ? parsed : null;
}

function parseLearnerQuery(query: Record<string, unknown>): ParsedLearnerQuery | null {
  const page = parsePositiveInteger(query.page, 1, 100_000);
  const limit = parsePositiveInteger(query.limit, 20, 100);
  if (page === null || limit === null) return null;
  let search = '';
  if (query.search !== undefined) {
    if (typeof query.search !== 'string' || query.search.trim().length > 120) return null;
    search = query.search.trim();
  }
  const rawPathId = query.pathId ?? query.courseId;
  let pathId: string | null = null;
  if (rawPathId !== undefined) {
    if (typeof rawPathId !== 'string' || !rawPathId.trim() || rawPathId.trim().length > 128) return null;
    pathId = rawPathId.trim();
  }
  let pathIds: string[] = [];
  if (query.pathIds !== undefined) {
    if (typeof query.pathIds !== 'string' || query.pathIds.length > 2000) return null;
    pathIds = [...new Set(query.pathIds.split(','))];
    if (pathIds.length === 0 || pathIds.length > 50 || pathIds.some((id) => !isUuid(id))) return null;
  }
  if (pathId && pathIds.length > 0) return null;
  let status: CreatorLearnerStatus | null = null;
  if (query.status !== undefined) {
    if (typeof query.status !== 'string') return null;
    const normalized = query.status.trim().toUpperCase().replace(/-/g, '_');
    if (!LEARNER_STATUSES.has(normalized)) return null;
    status = normalized as CreatorLearnerStatus;
  }
  return { page, limit, search, pathId, pathIds, status };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function parsePathRegistration(value: unknown): CreatorPathRegistration | null {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.userId !== 'string' || !value.userId
    || typeof value.pathId !== 'string' || !isUuid(value.pathId)
    || !Number.isSafeInteger(value.pathRevision) || Number(value.pathRevision) < 0
    || typeof value.pathFingerprint !== 'string' || !value.pathFingerprint || value.pathFingerprint.length > 128
    || !(value.createdAt instanceof Date) || !Number.isFinite(value.createdAt.getTime())
    || !isRecord(value.manifest)) return null;

  const snapshot = value.manifest;
  if (snapshot.pathId !== value.pathId
    || snapshot.pathRevision !== value.pathRevision
    || snapshot.pathFingerprint !== value.pathFingerprint
    || !Array.isArray(snapshot.entries)
    || snapshot.entries.length < 1
    || snapshot.entries.length > 200) return null;
  const entriesByContent = new Map<string, CreatorPathManifestEntry>();
  for (const entry of snapshot.entries) {
    if (!isRecord(entry)
      || typeof entry.contentId !== 'string' || !isUuid(entry.contentId)
      || typeof entry.learnedCourseVersionId !== 'string' || !isUuid(entry.learnedCourseVersionId)
      || entriesByContent.has(entry.contentId)) return null;
    entriesByContent.set(entry.contentId, { contentId: entry.contentId, learnedCourseVersionId: entry.learnedCourseVersionId });
  }
  const contentOrder = Array.isArray(snapshot.contentOrder)
    ? snapshot.contentOrder
    : snapshot.entries.flatMap((entry) => isRecord(entry) && typeof entry.contentId === 'string' ? [entry.contentId] : []);
  if (contentOrder.length < 1
    || contentOrder.length > 200
    || contentOrder.some((contentId) => typeof contentId !== 'string' || !isUuid(contentId))
    || new Set(contentOrder).size !== contentOrder.length
    || contentOrder.some((contentId) => !entriesByContent.has(contentId as string))) return null;
  const title = typeof snapshot.pathTitle === 'string' && snapshot.pathTitle.trim()
    ? snapshot.pathTitle.trim().slice(0, 300)
    : 'Lộ trình Creator';
  return {
    id: value.id,
    userId: value.userId,
    pathId: value.pathId,
    pathRevision: Number(value.pathRevision),
    pathTitle: title,
    contentOrder: contentOrder as string[],
    entriesByContent,
    enrolledAt: value.createdAt,
  };
}

function latestRegistrationPerPathRevision(registrations: CreatorPathRegistration[]): CreatorPathRegistration[] {
  const seen = new Set<string>();
  return registrations.filter((registration) => {
    const key = registration.userId + '\u0000' + registration.pathId + '\u0000' + registration.pathRevision;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function groupByEnrollment<T extends { enrollmentId: string }>(rows: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const group = grouped.get(row.enrollmentId) ?? [];
    group.push(row);
    grouped.set(row.enrollmentId, group);
  }
  return grouped;
}

function enrollmentKey(userId: string, contentId: string): string {
  return userId + '\u0000' + contentId;
}

function decisionKey(enrollmentId: string, courseVersionId: string): string {
  return enrollmentId + '\u0000' + courseVersionId;
}

function asIsoString(value: Date | null): string | null {
  return value?.toISOString() ?? null;
}

function latestDate(dates: Array<Date | null | undefined>): Date | null {
  return dates.reduce<Date | null>((latest, candidate) =>
    candidate && (!latest || candidate.getTime() > latest.getTime()) ? candidate : latest, null);
}

function statusForActivity(lastActivityAt: Date, now: Date): CreatorLearnerStatus {
  return now.getTime() - lastActivityAt.getTime() >= INACTIVITY_THRESHOLD_MS ? 'STALLED' : 'IN_PROGRESS';
}

function normalizeReminderText(value: unknown, maximumLength: number, allowNewlines: boolean): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/\r\n?/g, '\n').trim();
  if (!normalized || normalized.length > maximumLength) return null;
  for (const character of normalized) {
    const code = character.charCodeAt(0);
    if ((code < 32 && !(allowNewlines && character === '\n')) || code === 127) return null;
  }
  if (!allowNewlines && normalized.includes('\n')) return null;
  return normalized;
}

function profileFor(learnerId: string, users: Record<string, UserSummary>): CreatorLearnerProfile {
  const user = users[learnerId];
  const email = user?.email?.trim();
  return {
    learnerId,
    displayName: user?.name?.trim() || 'Học viên',
    ...(email ? { email } : {}),
    avatarUrl: user?.avatar?.trim() || null,
  };
}

async function getUserProfilesInBatches(userIds: string[]): Promise<Record<string, UserSummary>> {
  const uniqueIds = [...new Set(userIds)];
  const batches: string[][] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += AUTH_USER_BATCH_SIZE) batches.push(uniqueIds.slice(offset, offset + AUTH_USER_BATCH_SIZE));
  const users: Record<string, UserSummary> = {};
  for (let offset = 0; offset < batches.length; offset += 5) {
    const responses = await Promise.all(batches.slice(offset, offset + 5).map((batch) => getUsersBatch(batch)));
    for (const response of responses) Object.assign(users, response);
  }
  return users;
}

function makePathContentDto(input: {
  registration: CreatorPathRegistration;
  contentId: string;
  enrollment: EnrollmentRecord | undefined;
  version: CourseVersionInfo | null;
  rows: PathProgressRows;
  detailed: boolean;
  now: Date;
}): CreatorLearnerPathContentDto {
  const { registration, contentId, enrollment, rows, detailed, now } = input;
  const pinnedVersionId = registration.entriesByContent.get(contentId)!.learnedCourseVersionId;
  const candidateVersion = input.version;
  const version = candidateVersion
    && candidateVersion.id === pinnedVersionId
    && candidateVersion.courseId === contentId
    && ['PUBLISHED', 'RETIRED'].includes(candidateVersion.status)
    ? candidateVersion
    : null;
  if (!enrollment || enrollment.courseVersionId !== pinnedVersionId || !version) {
    return {
      contentId,
      title: 'Content không còn khả dụng',
      courseVersionId: null,
      progressPercent: null,
      completedLessonCount: null,
      totalLessonCount: null,
      status: 'UNAVAILABLE',
      lastActivityAt: null,
      lessons: [],
    };
  }

  const versionLessons = version.sections.flatMap((section) => section.lessons);
  const allowedLessonIds = new Set(versionLessons.map((lesson) => lesson.id));
  const evidences = (rows.evidencesByEnrollment.get(enrollment.id) ?? []).filter((row) => allowedLessonIds.has(row.lessonVersionId));
  const resumeStates = (rows.resumeStatesByEnrollment.get(enrollment.id) ?? []).filter((row) => allowedLessonIds.has(row.lessonVersionId));
  const decision = rows.decisionsByEnrollmentVersion.get(decisionKey(enrollment.id, pinnedVersionId));
  const requiredKeys = version.completionPolicy.requiredLessonKeys;
  const totalLessonCount = requiredKeys.length || versionLessons.length;
  const completedLessonCount = requiredKeys.length
    ? requiredKeys.filter((key) => evidences.some((row) => row.stableLessonKey === key)).length
    : new Set(evidences.map((row) => row.lessonVersionId)).size;
  const lastActivity = latestDate([
    ...evidences.map((row) => row.completedAt),
    ...resumeStates.map((row) => row.updatedAt),
    decision?.evaluatedAt,
  ]);
  const completed = decision?.courseVersionId === pinnedVersionId && decision.outcome === 'COMPLETED';
  const progressPercent = totalLessonCount > 0
    ? completed ? 100 : Math.min(100, Math.round((completedLessonCount / totalLessonCount) * 100))
    : 0;
  const status: CreatorLearnerPathContentDto['status'] = completed
    ? 'COMPLETED'
    : lastActivity ? statusForActivity(lastActivity, now) : 'NOT_STARTED';
  const lessons: CreatorLearnerLessonDto[] = detailed
    ? versionLessons.map((lesson) => {
        const evidence = evidences.find((row) => row.lessonVersionId === lesson.id);
        const resume = resumeStates.find((row) => row.lessonVersionId === lesson.id);
        return {
          lessonId: lesson.id,
          title: lesson.title,
          position: lesson.order,
          status: evidence ? 'COMPLETED' : resume && resume.positionSec > 0 ? 'IN_PROGRESS' : 'NOT_STARTED',
          progressSeconds: resume?.positionSec ?? 0,
          completedAt: asIsoString(evidence?.completedAt ?? null),
        };
      })
    : [];
  return {
    contentId,
    title: version.title,
    courseVersionId: pinnedVersionId,
    progressPercent,
    completedLessonCount,
    totalLessonCount,
    status,
    lastActivityAt: asIsoString(lastActivity),
    lessons,
  };
}

function makePathDto(input: {
  registration: CreatorPathRegistration;
  rows: PathProgressRows;
  detailed: boolean;
  now: Date;
}): CreatorLearnerPathDto | null {
  const { registration, rows, detailed, now } = input;
  const contents = registration.contentOrder.map((contentId) => makePathContentDto({
    registration,
    contentId,
    enrollment: rows.enrollmentsByUserContent.get(enrollmentKey(registration.userId, contentId)),
    version: rows.versionsById.get(registration.entriesByContent.get(contentId)!.learnedCourseVersionId) ?? null,
    rows,
    detailed,
    now,
  }));
  const availableContents = contents.filter((content) => content.status !== 'UNAVAILABLE');
  if (availableContents.length === 0) return null;
  const completedContentCount = contents.filter((content) => content.status === 'COMPLETED').length;
  const lastActivity = latestDate(contents.map((content) => content.lastActivityAt ? new Date(content.lastActivityAt) : null));
  const totalLessonCount = contents.reduce((total, content) => total + (content.totalLessonCount ?? 0), 0);
  const completedLessonCount = contents.reduce((total, content) => total + (content.completedLessonCount ?? 0), 0);
  const progressPercent = availableContents.length !== contents.length || totalLessonCount === 0
    ? null
    : Math.min(100, Math.round((completedLessonCount / totalLessonCount) * 100));
  const status: CreatorLearnerStatus = contents.every((content) => content.status === 'COMPLETED')
    ? 'COMPLETED'
    : statusForActivity(lastActivity ?? registration.enrolledAt, now);
  return {
    pathId: registration.pathId,
    pathRevision: registration.pathRevision,
    pathTitle: registration.pathTitle,
    enrolledAt: registration.enrolledAt.toISOString(),
    lastActivityAt: asIsoString(lastActivity),
    progressPercent,
    completedContentCount,
    totalContentCount: contents.length,
    status,
    contents: detailed ? contents : [],
  };
}

function makeLearnerSummary(
  learnerId: string,
  paths: CreatorLearnerPathDto[],
  users: Record<string, UserSummary>,
  now: Date,
): CreatorLearnerSummaryDto {
  const percentages = paths.flatMap((path) => path.progressPercent === null ? [] : [path.progressPercent]);
  const lastActivity = latestDate(paths.map((path) => path.lastActivityAt ? new Date(path.lastActivityAt) : null));
  const incompletePaths = paths.filter((path) => path.status !== 'COMPLETED');
  const lastEnrollment = latestDate(incompletePaths.map((path) => new Date(path.enrolledAt)));
  const status: CreatorLearnerStatus = paths.length > 0 && incompletePaths.length === 0
    ? 'COMPLETED'
    : statusForActivity(lastActivity ?? lastEnrollment ?? now, now);
  return {
    ...profileFor(learnerId, users),
    enrolledPathCount: paths.length,
    completedPathCount: paths.filter((path) => path.status === 'COMPLETED').length,
    averagePathCompletionPercent: percentages.length > 0
      ? Math.round(percentages.reduce((total, percent) => total + percent, 0) / percentages.length)
      : null,
    lastActivityAt: asIsoString(lastActivity),
    status,
  };
}

@Controller()
export class CreatorLearnersController {
  constructor(private readonly prisma: PrismaService) {}

  private async ownedPath(pathId: string, creatorId: string) {
    const path = await getCreatorPathPurchaseManifest(pathId, { throwOnUnavailable: true });
    return path && path.pathId === pathId && path.creatorId === creatorId ? path : null;
  }

  private async ownedPathForProgress(pathId: string, creatorId: string, actorRole: string) {
    const path = await getCreatorPathOwnerMetadata(pathId, creatorId, actorRole, { throwOnUnavailable: true });
    return path && path.pathId === pathId && path.creatorId === creatorId ? path : null;
  }

  private async progressRows(registrations: CreatorPathRegistration[]): Promise<PathProgressRows> {
    const learnerIds = [...new Set(registrations.map((registration) => registration.userId))];
    const contentIds = [...new Set(registrations.flatMap((registration) => registration.contentOrder))];
    const enrollments = learnerIds.length > 0 && contentIds.length > 0
      ? await this.prisma.enrollment.findMany({
          where: { userId: { in: learnerIds }, courseId: { in: contentIds }, revokedAt: null },
          orderBy: { enrolledAt: 'desc' },
          take: MAX_PATH_ENROLLMENTS + 1,
          select: { id: true, userId: true, courseId: true, courseVersionId: true, enrolledAt: true },
        }) as EnrollmentRecord[]
      : [];
    if (enrollments.length > MAX_PATH_ENROLLMENTS) throw new CreatorLearnerScopeTooLargeError();
    const enrollmentsByUserContent = new Map(enrollments.map((enrollment) => [
      enrollmentKey(enrollment.userId, enrollment.courseId),
      enrollment,
    ]));
    const pinnedVersionIds = new Set<string>();
    const progressEnrollmentIds = new Set<string>();
    for (const registration of registrations) {
      for (const contentId of registration.contentOrder) {
        const enrollment = enrollmentsByUserContent.get(enrollmentKey(registration.userId, contentId));
        const expectedVersionId = registration.entriesByContent.get(contentId)?.learnedCourseVersionId;
        if (enrollment && expectedVersionId && enrollment.courseVersionId === expectedVersionId) {
          progressEnrollmentIds.add(enrollment.id);
          pinnedVersionIds.add(expectedVersionId);
        }
      }
    }
    if (pinnedVersionIds.size > MAX_PINNED_VERSIONS) throw new CreatorLearnerScopeTooLargeError();

    const versionsById = new Map<string, CourseVersionInfo | null>();
    const versionIds = [...pinnedVersionIds];
    for (let offset = 0; offset < versionIds.length; offset += COURSE_VERSION_READ_CONCURRENCY) {
      const batch = await Promise.all(versionIds.slice(offset, offset + COURSE_VERSION_READ_CONCURRENCY).map(async (versionId) => [
        versionId,
        await getCourseVersionById(versionId, { throwOnUnavailable: true }),
      ] as const));
      for (const [versionId, version] of batch) versionsById.set(versionId, version);
    }

    const enrollmentIds = [...progressEnrollmentIds];
    const relevantVersionIds = [...pinnedVersionIds];
    const [evidences, resumeStates, decisions] = enrollmentIds.length > 0
      ? await Promise.all([
          this.prisma.lessonCompletionEvidence.findMany({
            where: { enrollmentId: { in: enrollmentIds } },
            take: MAX_PROGRESS_ROWS + 1,
            select: { enrollmentId: true, lessonVersionId: true, stableLessonKey: true, completedAt: true },
          }),
          this.prisma.lessonResumeState.findMany({
            where: { enrollmentId: { in: enrollmentIds } },
            take: MAX_PROGRESS_ROWS + 1,
            select: { enrollmentId: true, lessonVersionId: true, stableLessonKey: true, positionSec: true, updatedAt: true },
          }),
          this.prisma.completionDecision.findMany({
            where: { enrollmentId: { in: enrollmentIds }, courseVersionId: { in: relevantVersionIds } },
            orderBy: { evaluatedAt: 'desc' },
            take: MAX_PROGRESS_ROWS + 1,
            select: { enrollmentId: true, courseVersionId: true, outcome: true, evaluatedAt: true },
          }),
        ])
      : [[], [], []] as [CompletionEvidenceRecord[], ResumeStateRecord[], CompletionDecisionRecord[]];
    if (evidences.length > MAX_PROGRESS_ROWS || resumeStates.length > MAX_PROGRESS_ROWS || decisions.length > MAX_PROGRESS_ROWS) {
      throw new CreatorLearnerScopeTooLargeError();
    }
    const decisionsByEnrollmentVersion = new Map<string, CompletionDecisionRecord>();
    for (const decision of decisions as CompletionDecisionRecord[]) {
      const key = decisionKey(decision.enrollmentId, decision.courseVersionId);
      if (!decisionsByEnrollmentVersion.has(key)) decisionsByEnrollmentVersion.set(key, decision);
    }
    return {
      enrollmentsByUserContent,
      evidencesByEnrollment: groupByEnrollment(evidences as CompletionEvidenceRecord[]),
      resumeStatesByEnrollment: groupByEnrollment(resumeStates as ResumeStateRecord[]),
      decisionsByEnrollmentVersion,
      versionsById,
    };
  }

  @Get('api/creator/learners')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listCreatorLearners(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const creatorId = req.user?.userId || readHeaderValue(req.headers['x-user-id']);
    const role = String(req.user?.userRole || readHeaderValue(req.headers['x-user-role'])).toUpperCase();
    if (role !== 'CREATOR') return fail(res, traceId, 403, 'Bạn cần đăng nhập bằng tài khoản Creator để xem học viên.');
    const query = parseLearnerQuery(req.query as Record<string, unknown>);
    if (!query) return fail(res, traceId, 400, 'Bộ lọc học viên chưa hợp lệ. Vui lòng kiểm tra và thử lại.');
    if (!query.pathId && query.pathIds.length === 0) return fail(res, traceId, 400, 'Hãy chọn một lộ trình Creator để xem học viên.');

    try {
      const requestedPathIds = query.pathId ? [query.pathId] : query.pathIds;
      const ownedPaths = await Promise.all(requestedPathIds.map((id) => this.ownedPathForProgress(id, creatorId, role)));
      if (ownedPaths.some((path) => !path)) return fail(res, traceId, 404, 'Không tìm thấy lộ trình Creator trong danh sách của bạn.');
      const rawRegistrations = await this.prisma.creatorPathEnrollmentManifest.findMany({
        where: { pathId: { in: requestedPathIds } },
        orderBy: { createdAt: 'desc' },
        take: MAX_PATH_REGISTRATIONS + 1,
        select: { id: true, userId: true, pathId: true, pathRevision: true, pathFingerprint: true, manifest: true, createdAt: true },
      });
      if (rawRegistrations.length > MAX_PATH_REGISTRATIONS) throw new CreatorLearnerScopeTooLargeError();
      const parsed = rawRegistrations.flatMap((registration) => {
        const value = parsePathRegistration(registration);
        return value ? [value] : [];
      });
      if (parsed.length !== rawRegistrations.length) {
        logger.warn({ event: 'creator_learners.invalid_path_snapshot', traceId }, 'Creator Path registration snapshot could not be verified');
      }
      const registrations = latestRegistrationPerPathRevision(parsed);
      if (registrations.length === 0) {
        const data: CreatorLearnerListDto = {
          learners: [],
          summary: { inProgressLearners: 0, averageCompletionPercent: null },
          pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0 },
        };
        return res.status(200).json({ success: true, code: 200, message: 'Đã tải danh sách học viên.', data, trace_id: traceId });
      }

      const usersMap = await getUserProfilesInBatches(registrations.map((registration) => registration.userId));
      const searchMatches = registrations.filter((registration) => {
        if (!query.search) return true;
        const profile = profileFor(registration.userId, usersMap);
        return [registration.userId, profile.displayName, profile.email ?? '']
          .some((value) => value.toLocaleLowerCase().includes(query.search.toLocaleLowerCase()));
      });
      const rows = await this.progressRows(searchMatches);
      const now = new Date();
      const pathsByLearner = new Map<string, CreatorLearnerPathDto[]>();
      for (const registration of searchMatches) {
        const path = makePathDto({ registration, rows, detailed: false, now });
        if (!path) continue;
        const learnerPaths = pathsByLearner.get(registration.userId) ?? [];
        learnerPaths.push(path);
        pathsByLearner.set(registration.userId, learnerPaths);
      }
      let learners = [...pathsByLearner.entries()]
        .map(([learnerId, paths]) => makeLearnerSummary(learnerId, paths, usersMap, now));
      if (query.status) learners = learners.filter((learner) => learner.status === query.status);
      learners.sort((left, right) => (right.lastActivityAt ?? '').localeCompare(left.lastActivityAt ?? '')
        || left.displayName.localeCompare(right.displayName));
      const total = learners.length;
      const completionPercentages = learners.flatMap((learner) =>
        learner.averagePathCompletionPercent === null ? [] : [learner.averagePathCompletionPercent]);
      const summary = {
        inProgressLearners: learners.filter((learner) => learner.status === 'IN_PROGRESS').length,
        averageCompletionPercent: completionPercentages.length > 0
          ? completionPercentages.reduce((sum, percent) => sum + percent, 0) / completionPercentages.length
          : null,
      };
      const skip = (query.page - 1) * query.limit;
      const data: CreatorLearnerListDto = {
        learners: learners.slice(skip, skip + query.limit),
        summary,
        pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
      };
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải danh sách học viên.', data, trace_id: traceId });
    } catch (error) {
      if (error instanceof CreatorLearnerScopeTooLargeError) {
        return fail(res, traceId, 422, 'Lộ trình có quá nhiều dữ liệu học viên để tổng hợp cùng lúc. Hãy thu hẹp tìm kiếm rồi thử lại.');
      }
      if (error instanceof ServiceUnavailableException) {
        logger.warn({ event: 'creator_learners.path_dependency_unavailable', traceId }, 'Creator Path learner data could not be confirmed');
        return fail(res, traceId, 503, 'Chưa tải được danh sách học viên. Vui lòng thử lại.');
      }
      logger.error({ event: 'creator_learners.list_failed', traceId }, 'Creator Path learner list request failed');
      return fail(res, traceId, 503, 'Chưa tải được danh sách học viên. Vui lòng thử lại.');
    }
  }

  @Get('api/creator/learners/:learnerId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getCreatorLearnerDetail(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const creatorId = req.user?.userId || readHeaderValue(req.headers['x-user-id']);
    const role = String(req.user?.userRole || readHeaderValue(req.headers['x-user-role'])).toUpperCase();
    const learnerId = req.params.learnerId?.trim();
    if (role !== 'CREATOR') return fail(res, traceId, 403, 'Bạn cần đăng nhập bằng tài khoản Creator để xem học viên.');
    if (!learnerId || learnerId.length > 128) return fail(res, traceId, 400, 'Thông tin học viên chưa hợp lệ.');
    const query = parseLearnerQuery(req.query as Record<string, unknown>);
    if (!query || query.search || query.status || query.page !== 1 || query.limit !== 20) {
      return fail(res, traceId, 400, 'Bộ lọc học viên chưa hợp lệ. Vui lòng kiểm tra và thử lại.');
    }
    if (!query.pathId && query.pathIds.length === 0) return fail(res, traceId, 400, 'Hãy chọn một lộ trình Creator để xem tiến độ.');

    try {
      const requestedPathIds = query.pathId ? [query.pathId] : query.pathIds;
      const ownedPaths = await Promise.all(requestedPathIds.map((id) => this.ownedPathForProgress(id, creatorId, role)));
      if (ownedPaths.some((path) => !path)) return fail(res, traceId, 404, 'Không tìm thấy học viên hoặc lộ trình Creator trong danh sách của bạn.');
      const rawRegistrations = await this.prisma.creatorPathEnrollmentManifest.findMany({
        where: { userId: learnerId, pathId: { in: requestedPathIds } },
        orderBy: { createdAt: 'desc' },
        take: MAX_PATH_REGISTRATIONS + 1,
        select: { id: true, userId: true, pathId: true, pathRevision: true, pathFingerprint: true, manifest: true, createdAt: true },
      });
      if (rawRegistrations.length > MAX_PATH_REGISTRATIONS) throw new CreatorLearnerScopeTooLargeError();
      const registrations = latestRegistrationPerPathRevision(rawRegistrations.flatMap((registration) => {
        const value = parsePathRegistration(registration);
        return value ? [value] : [];
      }));
      if (registrations.length === 0) return fail(res, traceId, 404, 'Không tìm thấy học viên hoặc lượt học trong lộ trình đã chọn.');
      const rows = await this.progressRows(registrations);
      const paths = registrations.flatMap((registration) => {
        const path = makePathDto({ registration, rows, detailed: true, now: new Date() });
        return path ? [path] : [];
      }).sort((left, right) => right.enrolledAt.localeCompare(left.enrolledAt));
      if (paths.length === 0) return fail(res, traceId, 404, 'Không tìm thấy học viên hoặc lượt học trong lộ trình đã chọn.');
      const usersMap = await getUserProfilesInBatches([learnerId]);
      const data: CreatorLearnerDetailDto = { learner: profileFor(learnerId, usersMap), paths };
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải tiến độ học viên.', data, trace_id: traceId });
    } catch (error) {
      if (error instanceof CreatorLearnerScopeTooLargeError) {
        return fail(res, traceId, 422, 'Lộ trình có quá nhiều dữ liệu học viên để tổng hợp cùng lúc. Vui lòng thử lại sau.');
      }
      if (error instanceof ServiceUnavailableException) {
        logger.warn({ event: 'creator_learners.path_dependency_unavailable', traceId }, 'Creator Path learner progress could not be confirmed');
        return fail(res, traceId, 503, 'Chưa tải được tiến độ học viên. Vui lòng thử lại.');
      }
      logger.error({ event: 'creator_learners.detail_failed', traceId }, 'Creator Path learner detail request failed');
      return fail(res, traceId, 503, 'Chưa tải được tiến độ học viên. Vui lòng thử lại.');
    }
  }

  @Post('api/creator/learners/:learnerId/reminders')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async sendCreatorLearnerReminder(@Req() req: Request) {
    const res = createResponseAdapter(req);
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const creatorId = req.user?.userId || readHeaderValue(req.headers['x-user-id']);
    const role = String(req.user?.userRole || readHeaderValue(req.headers['x-user-role'])).toUpperCase();
    const learnerId = req.params.learnerId?.trim();
    if (role !== 'CREATOR') return fail(res, traceId, 403, 'Bạn cần đăng nhập bằng tài khoản Creator để gửi lời nhắc.');
    if (!learnerId || learnerId.length > 128 || !isRecord(req.body)) {
      return fail(res, traceId, 400, 'Thông tin lời nhắc chưa hợp lệ. Vui lòng kiểm tra và thử lại.');
    }

    const contentId = typeof req.body.courseId === 'string' ? req.body.courseId.trim() : '';
    const title = normalizeReminderText(req.body.title, MAX_REMINDER_TITLE_LENGTH, false);
    const body = normalizeReminderText(req.body.body, MAX_REMINDER_BODY_LENGTH, true);
    const commandId = readHeaderValue(req.headers['idempotency-key']).trim();
    if (!/^[A-Za-z0-9._:-]{1,128}$/.test(creatorId) || !/^[A-Za-z0-9._:-]{1,128}$/.test(learnerId)
      || !isUuid(contentId) || !title || !body || !isUuid(commandId)) {
      return fail(res, traceId, 400, 'Lời nhắc chưa hợp lệ. Tiêu đề tối đa 120 ký tự, nội dung tối đa 1.000 ký tự.');
    }

    try {
      const eligibility = await checkCreatorMutationEligibility(creatorId, role, traceId);
      if (!eligibility.allowed) {
        return fail(res, traceId, eligibility.statusCode,
          eligibility.statusCode === 403
            ? 'Tài khoản Creator của bạn chưa sẵn sàng để gửi lời nhắc.'
            : 'Chưa thể xác nhận quyền gửi lời nhắc. Vui lòng thử lại.');
      }
      const rawRegistrations = await this.prisma.creatorPathEnrollmentManifest.findMany({
        where: { userId: learnerId },
        orderBy: { createdAt: 'desc' },
        take: MAX_REMINDER_PATH_REGISTRATIONS + 1,
        select: { id: true, userId: true, pathId: true, pathRevision: true, pathFingerprint: true, manifest: true, createdAt: true },
      });
      if (rawRegistrations.length > MAX_REMINDER_PATH_REGISTRATIONS) {
        return fail(res, traceId, 422, 'Chưa xác nhận được lộ trình phù hợp để gửi lời nhắc. Vui lòng thử lại sau.');
      }
      const matchingRegistrations = latestRegistrationPerPathRevision(rawRegistrations.flatMap((registration) => {
        const parsed = parsePathRegistration(registration);
        return parsed?.entriesByContent.has(contentId) ? [parsed] : [];
      }));
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { userId: learnerId, courseId: contentId, revokedAt: null },
        select: { id: true, courseVersionId: true },
      });
      if (!enrollment) return fail(res, traceId, 404, 'Không tìm thấy học viên hoặc Content đang học trong lộ trình của bạn.');

      let isOwnedPathLearning = false;
      const candidatePathIds = [...new Set(matchingRegistrations.map((registration) => registration.pathId))];
      for (const pathId of candidatePathIds) {
        const currentPath = await this.ownedPath(pathId, creatorId);
        if (!currentPath || !currentPath.contents.some((content) => content.contentId === contentId)) continue;
        const registration = matchingRegistrations.find((candidate) =>
          candidate.pathId === pathId
          && candidate.entriesByContent.get(contentId)?.learnedCourseVersionId === enrollment.courseVersionId,
        );
        if (registration) {
          isOwnedPathLearning = true;
          break;
        }
      }
      if (!isOwnedPathLearning) {
        return fail(res, traceId, 404, 'Không tìm thấy học viên hoặc Content đang học trong lộ trình của bạn.');
      }
      if (enrollment.courseVersionId) {
        const latestDecision = await this.prisma.completionDecision.findFirst({
          where: { enrollmentId: enrollment.id, courseVersionId: enrollment.courseVersionId },
          orderBy: { evaluatedAt: 'desc' },
          select: { outcome: true },
        });
        if (latestDecision?.outcome === 'COMPLETED') {
          return fail(res, traceId, 422, 'Không thể gửi lời nhắc cho Content đã hoàn thành.');
        }
      }

      const result = await sendCreatorLearningReminder({
        commandId,
        creatorId,
        learnerId,
        courseId: contentId,
        title,
        body,
      }, traceId);
      const message = result.outcome === 'SENT'
        ? 'Đã gửi lời nhắc cho học viên.'
        : result.outcome === 'OPTED_OUT'
          ? 'Học viên không nhận lời nhắc.'
          : 'Lời nhắc chưa được gửi vì có một lời nhắc gần đây. Vui lòng thử lại sau.';
      return res.status(200).json({ success: true, code: 200, message, data: result, trace_id: traceId });
    } catch (error) {
      if (error instanceof ConflictException) return fail(res, traceId, 409, 'Mã yêu cầu này đã được dùng với nội dung khác. Vui lòng tạo yêu cầu mới.');
      if (error instanceof ForbiddenException) return fail(res, traceId, 403, 'Không thể gửi lời nhắc cho học viên này.');
      if (error instanceof ServiceUnavailableException) {
        logger.warn({ event: 'creator_learners.reminder_dependency_unavailable', traceId }, 'Creator Path reminder could not be confirmed');
        return fail(res, traceId, 503, 'Chưa thể xử lý lời nhắc lúc này. Vui lòng thử lại.');
      }
      logger.error({ event: 'creator_learners.reminder_failed', traceId }, 'Creator Path reminder request failed');
      return fail(res, traceId, 503, 'Chưa thể xử lý lời nhắc lúc này. Vui lòng thử lại.');
    }
  }
}
