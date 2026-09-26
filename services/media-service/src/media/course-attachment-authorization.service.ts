import { Injectable } from '@nestjs/common';

type AttachmentDecision = {
  allowed: boolean;
  status?: 400 | 403 | 404 | 503;
  message?: string;
};

type CourseInfo = { id: string; instructorId: string };
type LessonInfo = { id: string; courseId: string };
type CourseVersionMediaInfo = { versions: Array<{ courseId: string; courseVersionId: string }> };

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
    if (input.actorRole.toUpperCase() === 'ADMIN' || input.uploaderId === input.actorId) return { allowed: true };
    if (input.accessClass !== 'COURSE_CONTENT') {
      return { allowed: false, status: 403, message: 'Forbidden - private media asset' };
    }
    if (!input.courseId) return { allowed: false, status: 403, message: 'Forbidden - private media asset' };

    const course = await this.fetchInternal<CourseInfo>(`/internal/courses/${input.courseId}`, input.traceId);
    if (!course.ok) return course.decision;
    if (course.data.instructorId === input.actorId) return { allowed: true };

    if (input.accessClass === 'COURSE_CONTENT' && input.mediaType === 'VIDEO') {
      const references = await this.fetchInternal<CourseVersionMediaInfo>(
        `/internal/media-assets/${encodeURIComponent(input.mediaAssetId)}/course-versions`,
        input.traceId,
      );
      if (!references.ok) return references.decision;
      const pinnedVersions = references.data.versions.filter((item) => item.courseId === input.courseId);
      if (pinnedVersions.length === 0) {
        return { allowed: false, status: 403, message: 'Media is not part of a published course version' };
      }

      const learningServiceUrl = this.getLearningServiceUrl();
      if (!learningServiceUrl || !this.getInternalServiceSecret()) {
        return { allowed: false, status: 503, message: 'Enrollment authorization is unavailable' };
      }
      const checks = await Promise.all(pinnedVersions.map((version) => this.fetchJson<{ enrolled?: boolean }>(
        `${learningServiceUrl}/internal/enrollment/check?userId=${encodeURIComponent(input.actorId)}&courseId=${encodeURIComponent(version.courseId)}&courseVersionId=${encodeURIComponent(version.courseVersionId)}`,
        input.traceId,
      )));
      if (checks.some((check) => check.ok && check.data.enrolled)) return { allowed: true };
      if (checks.some((check) => !check.ok)) {
        return { allowed: false, status: 503, message: 'Enrollment authorization is unavailable' };
      }
      return { allowed: false, status: 403, message: 'Enrollment in the pinned course version is required' };
    }

    const learningServiceUrl = this.getLearningServiceUrl();
    if (!learningServiceUrl || !this.getInternalServiceSecret()) {
      return { allowed: false, status: 503, message: 'Enrollment authorization is unavailable' };
    }
    const enrollment = await this.fetchJson<{ enrolled?: boolean }>(
      `${learningServiceUrl}/internal/enrollment/check?userId=${encodeURIComponent(input.actorId)}&courseId=${encodeURIComponent(input.courseId)}`,
      input.traceId,
    );
    if (!enrollment.ok) return { allowed: false, status: 503, message: 'Enrollment authorization is unavailable' };
    return enrollment.data.enrolled
      ? { allowed: true }
      : { allowed: false, status: 403, message: 'Forbidden - enrollment is required' };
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
      return { ok: true, data: response.data };
    } catch {
      return { ok: false, decision: { allowed: false, status: 503, message: 'Course authorization is unavailable' } };
    }
  }

  private async fetchJson<T>(url: string, traceId: string): Promise<{ ok: boolean; status: number; data: T }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.getInternalTimeoutMs());
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'x-internal-call': 'media-service',
          'x-internal-secret': this.getInternalServiceSecret(),
          'x-trace-id': traceId,
        },
      });
      if (!response.ok) return { ok: false, status: response.status, data: {} as T };
      const payload = await response.json() as { data?: T };
      return payload.data ? { ok: true, status: response.status, data: payload.data } : { ok: false, status: response.status, data: {} as T };
    } catch {
      return { ok: false, status: 503, data: {} as T };
    } finally {
      clearTimeout(timer);
    }
  }

  private getCourseServiceUrl(): string {
    return (process.env.COURSE_SERVICE_URL || '').replace(/\/$/, '');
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
