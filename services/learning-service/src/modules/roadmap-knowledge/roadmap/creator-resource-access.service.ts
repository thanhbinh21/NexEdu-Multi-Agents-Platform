import { BadRequestException, Injectable } from '@nestjs/common';
import {
  CreatorContractError,
  creatorSelectorKey,
  normalizeCreatorResourceSelector,
  type CreatorAvailability,
  type CreatorResourceAccessView,
  type CreatorResourceSelector,
  type CourseVersionResourceManifest,
} from '@lms/types';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { getCourseVersionResourceManifest } from '../../../infrastructure/clients/course-client.js';

export interface ResourceAccessRequest {
  courseId: string;
  selector: unknown;
}

interface NormalizedRequest {
  courseId: string;
  selector: CreatorResourceSelector;
  selectorKey: string;
}

@Injectable()
export class CreatorResourceAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveResourceAccess(
    actor: { userId?: string; role?: string },
    rawInput: unknown,
    _traceId?: string,
  ): Promise<CreatorResourceAccessView[]> {
    const rawRequests = Array.isArray(rawInput)
      ? rawInput
      : typeof rawInput === 'object' && rawInput !== null && Array.isArray((rawInput as any).requests)
        ? (rawInput as any).requests
        : null;

    if (!rawRequests || rawRequests.length === 0 || rawRequests.length > 50) {
      throw new BadRequestException('Requests must be an array between 1 and 50 items');
    }

    const normalizedRequests: NormalizedRequest[] = [];
    const seenKeys = new Set<string>();

    for (let i = 0; i < rawRequests.length; i++) {
      const item = rawRequests[i];
      if (typeof item !== 'object' || item === null) {
        throw new BadRequestException(`Request at index ${i} must be an object`);
      }
      if (typeof item.courseId !== 'string' || !item.courseId.trim()) {
        throw new BadRequestException(`Request at index ${i} has invalid courseId`);
      }

      let selector: CreatorResourceSelector;
      try {
        selector = normalizeCreatorResourceSelector(item.selector);
      } catch (err) {
        const msg = err instanceof CreatorContractError ? err.message : 'Invalid selector format';
        throw new BadRequestException(`Request at index ${i}: ${msg}`);
      }

      const selectorKey = creatorSelectorKey(selector);
      const dedupeKey = `${item.courseId}:${selectorKey}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        normalizedRequests.push({
          courseId: item.courseId.trim(),
          selector,
          selectorKey,
        });
      }
    }

    const distinctCourseIds = Array.from(new Set(normalizedRequests.map((r) => r.courseId)));
    const enrollmentsByCourse = new Map<string, any>();

    if (actor.userId) {
      const enrollments = await this.prisma.enrollment.findMany({
        where: {
          userId: actor.userId,
          courseId: { in: distinctCourseIds },
        },
      });
      for (const e of enrollments) {
        enrollmentsByCourse.set(e.courseId, e);
      }
    }

    const versionIdsToFetch = new Set<string>();
    for (const req of normalizedRequests) {
      versionIdsToFetch.add(req.selector.courseVersionId);
    }
    // Also fetch pinned versions for enrolled courses if different
    for (const e of enrollmentsByCourse.values()) {
      if (e.courseVersionId) {
        versionIdsToFetch.add(e.courseVersionId);
      }
    }

    const manifestMap = new Map<string, CourseVersionResourceManifest | null | 'ERROR'>();
    const fetchPromises = Array.from(versionIdsToFetch).map(async (versionId) => {
      try {
        const manifest = await getCourseVersionResourceManifest(versionId);
        manifestMap.set(versionId, manifest);
      } catch {
        manifestMap.set(versionId, 'ERROR');
      }
    });

    await Promise.all(fetchPromises);

    const results: CreatorResourceAccessView[] = [];

    for (const req of normalizedRequests) {
      const selector = req.selector;
      const courseId = req.courseId;
      const enrollment = enrollmentsByCourse.get(courseId);
      const enrolledVersionId: string | null = enrollment?.courseVersionId ?? null;

      const manifestEntry = manifestMap.get(selector.courseVersionId);

      if (manifestEntry === 'ERROR') {
        results.push({
          courseId,
          selector,
          access: 'UNVERIFIED',
          availability: 'UNVERIFIED',
          enrolledVersionId,
          reasonCode: 'COURSE_MANIFEST_UNAVAILABLE',
          action: 'RETRY',
          href: null,
        });
        continue;
      }

      if (!manifestEntry) {
        results.push({
          courseId,
          selector,
          access: 'UNVERIFIED',
          availability: 'HISTORICAL_UNAVAILABLE',
          enrolledVersionId,
          reasonCode: 'VERSION_NOT_FOUND',
          action: 'NONE',
          href: null,
        });
        continue;
      }

      const manifest = manifestEntry;

      // Check selector membership in manifest
      let selectorFound = false;
      let isFreeLesson = false;
      let lessonId: string | null = null;
      let sectionId: string | null = null;
      let resourceKey: string | null = null;

      if (selector.kind === 'SECTION') {
        const section = manifest.sections.find((s) => s.sectionVersionId === selector.sectionVersionId);
        if (section) {
          selectorFound = true;
          sectionId = section.sectionVersionId;
        }
      } else if (selector.kind === 'LESSON') {
        const lesson = manifest.lessons.find((l) => l.lessonVersionId === selector.lessonVersionId);
        if (lesson) {
          selectorFound = true;
          isFreeLesson = lesson.isFree;
          lessonId = lesson.lessonVersionId;
        }
      } else if (selector.kind === 'RESOURCE') {
        const resource = manifest.resources.find((r) => r.resourceKey === selector.resourceKey);
        if (resource) {
          selectorFound = true;
          resourceKey = resource.resourceKey;
        }
      }

      if (!selectorFound) {
        results.push({
          courseId,
          selector,
          access: 'UNVERIFIED',
          availability: 'HISTORICAL_UNAVAILABLE',
          enrolledVersionId,
          reasonCode: 'SELECTOR_NOT_FOUND',
          action: 'NONE',
          href: null,
        });
        continue;
      }

      let availability: CreatorAvailability = 'AVAILABLE';
      if (manifest.servingStatus === 'UNAVAILABLE') {
        availability = 'SERVING_UNAVAILABLE';
      } else if (manifest.saleStatus === 'STOPPED') {
        availability = 'SALE_STOPPED';
      } else if (manifest.publicationStatus === 'WITHDRAWN') {
        availability = 'WITHDRAWN';
      }

      const isFree = manifest.priceVnd === 0 || isFreeLesson;

      if (isFree) {
        if (availability === 'SERVING_UNAVAILABLE' || availability === 'WITHDRAWN') {
          results.push({
            courseId,
            selector,
            access: enrollment && !enrollment.revokedAt ? 'ACTIVE' : 'FREE',
            availability,
            enrolledVersionId,
            reasonCode: availability,
            action: 'NONE',
            href: null,
          });
        } else {
          const searchParams = new URLSearchParams();
          if (selector.kind === 'LESSON' && lessonId) {
            searchParams.set('lessonId', lessonId);
          } else if (selector.kind === 'SECTION' && sectionId) {
            searchParams.set('sectionId', sectionId);
          } else if (selector.kind === 'RESOURCE' && resourceKey) {
            searchParams.set('resourceKey', resourceKey);
          }
          const qs = searchParams.toString();
          const publicFreeHref = `/courses/${encodeURIComponent(manifest.slug)}/resources/${encodeURIComponent(selector.courseVersionId)}${qs ? `?${qs}` : ''}`;

          if (!actor.userId) {
            results.push({
              courseId,
              selector,
              access: 'FREE',
              availability: 'AVAILABLE',
              enrolledVersionId,
              reasonCode: null,
              action: 'READ_FREE',
              href: publicFreeHref,
            });
          } else if (enrollment && !enrollment.revokedAt) {
            if (enrollment.courseVersionId === selector.courseVersionId) {
              results.push({
                courseId,
                selector,
                access: 'ACTIVE',
                availability: 'AVAILABLE',
                enrolledVersionId,
                reasonCode: null,
                action: 'OPEN',
                href: `/learn/${courseId}${lessonId ? `/lesson/${lessonId}` : ''}`,
              });
            } else {
              // Learner has active enrollment on a different version (e.g. active v1 accessing free v2)
              results.push({
                courseId,
                selector,
                access: 'FREE',
                availability: 'AVAILABLE',
                enrolledVersionId,
                reasonCode: null,
                action: 'READ_FREE',
                href: publicFreeHref,
              });
            }
          } else {
            results.push({
              courseId,
              selector,
              access: 'FREE',
              availability: 'AVAILABLE',
              enrolledVersionId,
              reasonCode: null,
              action: 'READ_FREE',
              href: publicFreeHref,
            });
          }
        }
      } else {
        // PREMIUM / PAID
        if (!actor.userId) {
          // Guest
          results.push({
            courseId,
            selector,
            access: 'GUEST',
            availability,
            enrolledVersionId,
            reasonCode: null,
            action: availability === 'SERVING_UNAVAILABLE' ? 'NONE' : 'LOGIN',
            href: availability === 'SERVING_UNAVAILABLE' ? null : `/login?redirect=${encodeURIComponent(`/courses/${manifest.slug}`)}`,
          });
        } else {
          // Logged in user
          if (enrollment) {
            if (enrollment.revokedAt) {
              results.push({
                courseId,
                selector,
                access: 'REVOKED',
                availability,
                enrolledVersionId,
                reasonCode: 'ENROLLMENT_REVOKED',
                action: 'CONTACT_SUPPORT',
                href: '/support',
              });
            } else if (enrollment.courseVersionId === selector.courseVersionId) {
              // Exact active enrollment pin
              if (manifest.servingStatus === 'UNAVAILABLE') {
                results.push({
                  courseId,
                  selector,
                  access: 'ACTIVE',
                  availability: 'SERVING_UNAVAILABLE',
                  enrolledVersionId,
                  reasonCode: 'SERVING_UNAVAILABLE',
                  action: 'NONE',
                  href: null,
                });
              } else {
                results.push({
                  courseId,
                  selector,
                  access: 'ACTIVE',
                  availability: 'AVAILABLE',
                  enrolledVersionId,
                  reasonCode: null,
                  action: 'OPEN',
                  href: `/learn/${courseId}${lessonId ? `/lesson/${lessonId}` : ''}`,
                });
              }
            } else {
              // Version mismatch
              const pinnedEntry = enrollment.courseVersionId ? manifestMap.get(enrollment.courseVersionId) : null;
              const pinnedManifest = pinnedEntry && typeof pinnedEntry === 'object' ? pinnedEntry : null;

              if (pinnedManifest && pinnedManifest.retainedDeliverable && pinnedManifest.servingStatus === 'AVAILABLE') {
                results.push({
                  courseId,
                  selector,
                  access: 'VERSION_MISMATCH',
                  availability,
                  enrolledVersionId,
                  reasonCode: 'PINNED_VERSION_DELIVERABLE',
                  action: 'OPEN_PINNED_VERSION',
                  href: `/learn/${courseId}?versionId=${enrollment.courseVersionId}`,
                });
              } else {
                results.push({
                  courseId,
                  selector,
                  access: 'VERSION_MISMATCH',
                  availability,
                  enrolledVersionId,
                  reasonCode: 'PINNED_VERSION_UNAVAILABLE',
                  action: 'CONTACT_SUPPORT',
                  href: '/support',
                });
              }
            }
          } else {
            // Not enrolled
            if (manifest.servingStatus === 'UNAVAILABLE') {
              results.push({
                courseId,
                selector,
                access: 'NOT_ENROLLED',
                availability: 'SERVING_UNAVAILABLE',
                enrolledVersionId,
                reasonCode: 'SERVING_UNAVAILABLE',
                action: 'NONE',
                href: null,
              });
            } else if (manifest.saleStatus === 'STOPPED' || !manifest.newSelectable) {
              results.push({
                courseId,
                selector,
                access: 'NOT_ENROLLED',
                availability: 'SALE_STOPPED',
                enrolledVersionId,
                reasonCode: 'SALE_STOPPED',
                action: 'NONE',
                href: null,
              });
            } else {
              results.push({
                courseId,
                selector,
                access: 'NOT_ENROLLED',
                availability: 'AVAILABLE',
                enrolledVersionId,
                reasonCode: null,
                action: 'PURCHASE',
                href: `/courses/${manifest.slug}?checkout=1&versionId=${manifest.courseVersionId}`,
              });
            }
          }
        }
      }
    }

    return results;
  }
}
