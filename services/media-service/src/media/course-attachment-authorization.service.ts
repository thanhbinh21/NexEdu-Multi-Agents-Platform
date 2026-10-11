import { Injectable } from '@nestjs/common';
import { canonicalRole, internalHeaders } from '@lms/nestjs-common';

type AttachmentDecision = {
  allowed: boolean;
  status?: 400 | 403 | 404 | 503;
  message?: string;
};

type CourseInfo = { id: string; instructorId: string; servingStatus: 'AVAILABLE' | 'UNAVAILABLE' };
type LessonInfo = { id: string; courseId: string };
type CourseVersionMediaInfo = { versions: Array<{ courseId: string; courseVersionId: string }> };
type EnrollmentStatus = { enrolled: boolean; courseVersionId: string | null; reason: string };

const ACCOUNT_ROLES = ['learner', 'creator', 'admin'];

function isCourseInfo(value: unknown, expectedId: string): value is CourseInfo {
  if (!value || typeof value !== 'object') return false;
  const course = value as Record<string, unknown>;
  return course.id === expectedId
    && typeof course.instructorId === 'string'
    && course.instructorId.length > 0
    && (course.servingStatus === 'AVAILABLE' || course.servingStatus === 'UNAVAILABLE');
}

function isCourseVersionMediaInfo(value: unknown): value is CourseVersionMediaInfo {
  if (!value || typeof value !== 'object') return false;
  const versions = (value as Record<string, unknown>).versions;
  return Array.isArray(versions) && versions.every((version) => (
    Boolean(version)
    && typeof version === 'object'
    && typeof (version as Record<string, unknown>).courseId === 'string'
    && Boolean((version as Record<string, unknown>).courseId)
    && typeof (version as Record<string, unknown>).courseVersionId === 'string'
    && Boolean((version as Record<string, unknown>).courseVersionId)
  ));
}

@Injectable()
export class CourseAttachmentAuthorizationService {
  async authorizeRead(input: {
    actorId: string;
    actorRole: string;
    uploaderId: string;
    mediaAssetId: string;
    mediaType: string;
    courseId?: string | null;
    accessClass?: string | null;
    traceId: string;
  }): Promise<AttachmentDecision> {
    if (input.accessClass === 'PUBLIC_CATALOG') return { allowed: true };
    const account = await this.authorizeActiveAccount(input.actorId, input.actorRole, input.traceId);
    if (!account.allowed) return account;
    if (input.actorRole.toUpperCase() === 'ADMIN') return { allowed: true };
    if (input.accessClass !== 'COURSE_CONTENT') {
      if (input.uploaderId === input.actorId) return this.authorizeCreatorPreview(input.actorId, input.traceId);
      return { allowed: false, status: 403, message: 'Forbidden - private media asset' };
    }
    if (!input.courseId) return { allowed: false, status: 403, message: 'Forbidden - private media asset' };

    const course = await this.fetchInternal<CourseInfo>(`/internal/courses/${input.courseId}`, input.traceId);
    if (!course.ok) return course.decision;
    if (course.data.id !== input.courseId || typeof course.data.instructorId !== 'string' || !course.data.instructorId) {
      return { allowed: false, status: 503, message: 'Course authorization data is invalid' };
    }
    let creatorCheckUnavailable = false;
    if (course.data.instructorId === input.actorId || input.uploaderId === input.actorId) {
      const creatorAccess = await this.authorizeCreatorPreview(input.actorId, input.traceId);
      if (creatorAccess.allowed) return creatorAccess;
      creatorCheckUnavailable = creatorAccess.status === 503;
    }
    if (course.data.servingStatus === 'UNAVAILABLE') {
      return { allowed: false, status: 403, message: 'Course content is unavailable for delivery' };
    }

    const references = await this.fetchInternal<CourseVersionMediaInfo>(
      `/internal/media-assets/${encodeURIComponent(input.mediaAssetId)}/course-versions`,
      input.traceId,
    );
    if (!references.ok) return references.decision;
    if (!Array.isArray(references.data.versions) || references.data.versions.some((version) => (
      !version || typeof version.courseId !== 'string' || !version.courseId
      || typeof version.courseVersionId !== 'string' || !version.courseVersionId
    ))) {
      return { allowed: false, status: 503, message: 'Media version authorization data is invalid' };
    }
    const pinnedVersions = references.data.versions.filter((item) => item.courseId === input.courseId);
    if (pinnedVersions.length === 0) {
      return creatorCheckUnavailable
        ? { allowed: false, status: 503, message: 'Creator authorization is unavailable' }
        : { allowed: false, status: 403, message: 'Media is not part of a published course version' };
    }

    const learningServiceUrl = this.getLearningServiceUrl();
    if (!learningServiceUrl || !this.getInternalServiceSecret()) {
      return { allowed: false, status: 503, message: 'Enrollment authorization is unavailable' };
    }
    const checks = await Promise.all(pinnedVersions.map((version) => this.fetchJson<EnrollmentStatus>(
      `${learningServiceUrl}/internal/enrollment/check?userId=${encodeURIComponent(input.actorId)}&courseId=${encodeURIComponent(version.courseId)}&courseVersionId=${encodeURIComponent(version.courseVersionId)}`,
      input.traceId,
    )));
    if (checks.some((check) => !check.ok)) {
      return { allowed: false, status: 503, message: 'Enrollment authorization is unavailable' };
    }
    if (checks.some((check) => !this.isEnrollmentStatus(check.data))) {
      return { allowed: false, status: 503, message: 'Enrollment authorization data is invalid' };
    }
    if (checks.some((check, index) => (
      check.data.enrolled === true
      && check.data.courseVersionId === pinnedVersions[index].courseVersionId
      && check.data.reason === 'ACTIVE'
    ))) return { allowed: true };
    if (creatorCheckUnavailable) return { allowed: false, status: 503, message: 'Creator authorization is unavailable' };
    return { allowed: false, status: 403, message: 'Enrollment in the pinned course version is required' };
  }

  async authorizeAttachment(input: {
    actorId: string;
    actorRole: string;
    courseId?: string;
    lessonId?: string;
    traceId: string;
  }): Promise<AttachmentDecision> {
    const { actorId, actorRole, courseId, lessonId, traceId } = input;
    if (!courseId && !lessonId) return { allowed: true };
    if (!courseId && lessonId) {
      return { allowed: false, status: 400, message: 'courseId is required when attaching media to a lesson' };
    }

    const course = await this.fetchInternal<CourseInfo>(`/internal/courses/${courseId}`, traceId);
    if (!course.ok) return course.decision;

    if (actorRole.toUpperCase() !== 'ADMIN' && course.data.instructorId !== actorId) {
      return { allowed: false, status: 403, message: 'Forbidden - you do not own this course' };
    }

    if (!lessonId) return { allowed: true };
    const lesson = await this.fetchInternal<LessonInfo>(`/internal/lessons/${lessonId}`, traceId);
    if (!lesson.ok) return lesson.decision;
    if (lesson.data.courseId !== courseId) {
      return { allowed: false, status: 400, message: 'Lesson does not belong to the supplied course' };
    }
    return { allowed: true };
  }

  private async fetchInternal<T>(path: string, traceId: string): Promise<
    | { ok: true; data: T }
    | { ok: false; decision: AttachmentDecision }
  > {
    const courseServiceUrl = this.getCourseServiceUrl();
    if (!courseServiceUrl || !this.getInternalServiceSecret()) {
      return { ok: false, decision: { allowed: false, status: 503, message: 'Course authorization is unavailable' } };
    }

    try {
      const response = await this.fetchJson<T>(`${courseServiceUrl}${path}`, traceId);
      if (!response.ok) {
        return {
          ok: false,
          decision: {
            allowed: false,
            status: response.status === 404 ? 404 : 503,
            message: response.status === 404 ? 'Course or lesson not found' : 'Course authorization is unavailable',
          },
        };
      }
      if (!response.data) {
        return { ok: false, decision: { allowed: false, status: 503, message: 'Course authorization is unavailable' } };
      }
      if (/^\/internal\/courses\/[^/]+$/.test(path)) {
        const expectedId = decodeURIComponent(path.split('/').at(-1) || '');
        if (!isCourseInfo(response.data, expectedId)) {
          return { ok: false, decision: { allowed: false, status: 503, message: 'Course authorization data is invalid' } };
        }
      }
      if (path.includes('/course-versions')) {
        if (!isCourseVersionMediaInfo(response.data)) {
          return { ok: false, decision: { allowed: false, status: 503, message: 'Media version authorization data is invalid' } };
        }
      }
      return { ok: true, data: response.data };
    } catch {
      return { ok: false, decision: { allowed: false, status: 503, message: 'Course authorization is unavailable' } };
    }
  }

  async authorizeActiveAccount(actorId: string, actorRole: string, traceId: string): Promise<AttachmentDecision> {
    const authServiceUrl = this.getAuthServiceUrl();
    if (!actorId || !authServiceUrl || !this.getInternalServiceSecret()) {
      return { allowed: false, status: 503, message: 'Account authorization is unavailable' };
    }

    const response = await this.fetchJson<{ id?: unknown; role?: unknown; status?: unknown }>(
      `${authServiceUrl}/internal/users/${encodeURIComponent(actorId)}`,
      traceId,
    );
    if (!response.ok) {
      if (response.status === 404) {
        return { allowed: false, status: 403, message: 'Account unavailable; private media access is restricted' };
      }
      return { allowed: false, status: 503, message: 'Account authorization is unavailable' };
    }
    if (
      response.data.id !== actorId
      || typeof response.data.role !== 'string'
      || typeof response.data.status !== 'string'
      || !['ACTIVE', 'BANNED', 'SUSPENDED'].includes(response.data.status)
    ) {
      return { allowed: false, status: 503, message: 'Account status is unavailable' };
    }
    const currentRole = canonicalRole(response.data.role);
    if (!ACCOUNT_ROLES.includes(currentRole)) {
      return { allowed: false, status: 503, message: 'Account authorization data is unavailable' };
    }
    if (response.data.status !== 'ACTIVE') {
      return { allowed: false, status: 403, message: 'Account restricted; private media access is restricted' };
    }
    if (!actorRole || currentRole !== canonicalRole(actorRole)) {
      return { allowed: false, status: 403, message: 'Account role changed; private media access is restricted' };
    }
    return { allowed: true };
  }

  async authorizePrivateCreatorUpload(actorId: string, actorRole: string, traceId: string): Promise<AttachmentDecision> {
    const normalizedRole = canonicalRole(actorRole);
    if (normalizedRole === 'admin') return { allowed: true };
    if (normalizedRole !== 'creator') {
      return { allowed: false, status: 403, message: 'Private media upload requires an eligible Creator account' };
    }
    return this.authorizeCreatorPreview(actorId, traceId);
  }

  private async authorizeCreatorPreview(actorId: string, traceId: string): Promise<AttachmentDecision> {
    const authServiceUrl = this.getAuthServiceUrl();
    if (!authServiceUrl || !this.getInternalServiceSecret()) {
      return { allowed: false, status: 503, message: 'Creator authorization is unavailable' };
    }
    const response = await this.fetchJson<{ eligible?: boolean }>(
      `${authServiceUrl}/internal/creators/${encodeURIComponent(actorId)}/eligibility`,
      traceId,
    );
    if (!response.ok) {
      if (response.status === 404) {
        return { allowed: false, status: 403, message: 'Creator preview is unavailable' };
      }
      return { allowed: false, status: 503, message: 'Creator authorization is unavailable' };
    }
    if (typeof response.data.eligible !== 'boolean') {
      return { allowed: false, status: 503, message: 'Creator authorization data is invalid' };
    }
    return response.data.eligible === true
      ? { allowed: true }
      : { allowed: false, status: 403, message: 'Creator preview is unavailable' };
  }

  private isEnrollmentStatus(value: EnrollmentStatus): boolean {
    if (!value || typeof value.enrolled !== 'boolean') return false;
    if (value.courseVersionId !== null && typeof value.courseVersionId !== 'string') return false;
    if (!['ACTIVE', 'NOT_ENROLLED', 'REVOKED', 'COURSE_VERSION_MISMATCH'].includes(value.reason)) return false;
    if (value.enrolled) {
      return value.reason === 'ACTIVE' && typeof value.courseVersionId === 'string' && value.courseVersionId.length > 0;
    }
    return value.reason !== 'ACTIVE';
  }

  private async fetchJson<T>(url: string, traceId: string): Promise<{ ok: boolean; status: number; data: T }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.getInternalTimeoutMs());
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          ...internalHeaders('media-service', traceId),
        },
      });
      if (!response.ok) return { ok: false, status: response.status, data: {} as T };
      const payload = await response.json() as { success?: unknown; code?: unknown; data?: T };
      if (payload.success !== true || payload.code !== response.status || !payload.data || typeof payload.data !== 'object') {
        return { ok: false, status: 503, data: {} as T };
      }
      return { ok: true, status: response.status, data: payload.data };
    } catch {
      return { ok: false, status: 503, data: {} as T };
    } finally {
      clearTimeout(timer);
    }
  }

  private getCourseServiceUrl(): string {
    return (process.env.COURSE_SERVICE_URL || '').replace(/\/$/, '');
  }

  private getAuthServiceUrl(): string {
    return (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
  }

  private getLearningServiceUrl(): string {
    return (process.env.LEARNING_SERVICE_URL || '').replace(/\/$/, '');
  }

  private getInternalServiceSecret(): string {
    return process.env.INTERNAL_SERVICE_SECRET || '';
  }

  private getInternalTimeoutMs(): number {
    return Number(process.env.INTERNAL_HTTP_TIMEOUT_MS || '2000');
  }
}
