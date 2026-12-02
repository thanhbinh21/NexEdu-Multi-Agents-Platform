import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/index.js';
import type { PrismaService } from '../../../infrastructure/database/prisma.service.js';

export interface CourseDraftActor {
  userId: string;
  userRole?: string;
}

export interface LockedCourseDraft {
  course: {
    id: string;
    title: string;
    description: string | null;
    price: number;
    draftPrice: number | null;
    thumbnail: string | null;
    level: string;
    status: string;
    slug: string;
    categoryId: string | null;
    creatorResourceKind: string;
    creatorDeletedAt: Date | null;
    instructorId: string;
    draftRevision: number;
    draftEditorIds: string[];
    authoringDraft: Record<string, unknown> | null;
  };
  currentRevision: number;
  nextRevision: number;
  editorIds: string[];
}

export function assertCreatorContentNotDeleted(course: {
  creatorResourceKind?: string | null;
  creatorDeletedAt?: Date | null;
}): void {
  if (course.creatorResourceKind === 'CONTENT' && course.creatorDeletedAt != null) {
    throw new NotFoundException('Nội dung không tồn tại');
  }
}

export async function withCourseDraftLock(
  tx: Prisma.TransactionClient,
  courseId: string,
  expectedRevision: number | undefined,
  actor: CourseDraftActor,
): Promise<LockedCourseDraft> {
  // Query with row-level lock FOR UPDATE
  const rows = await tx.$queryRaw<Array<{
    id: string;
    title: string;
    description: string | null;
    price: string | number;
    draft_price: string | number | null;
    thumbnail: string | null;
    level: string;
    status: string;
    slug: string;
    category_id: string | null;
    creator_resource_kind: string;
    creator_deleted_at: Date | null;
    instructor_id: string;
    draft_revision: number;
    draft_editor_ids: unknown;
    authoring_draft: unknown;
  }>>`SELECT id, title, description, price, draft_price, thumbnail, level, status, slug, category_id, creator_resource_kind, creator_deleted_at, instructor_id, draft_revision, draft_editor_ids, authoring_draft FROM courses WHERE id = ${courseId} FOR UPDATE`;

  if (!rows || rows.length === 0) {
    throw new NotFoundException('Khóa học không tồn tại');
  }

  const raw = rows[0];

  // Ownership verification
  if (raw.instructor_id !== actor.userId && actor.userRole?.toLowerCase() !== 'admin') {
    throw new ForbiddenException('Không có quyền - không phải khóa học của bạn');
  }

  assertCreatorContentNotDeleted({
    creatorResourceKind: raw.creator_resource_kind,
    creatorDeletedAt: raw.creator_deleted_at,
  });

  // Active submission check (submission is frozen)
  const activeSubmission = await tx.courseReviewSubmission.findFirst({
    where: {
      courseId,
      status: { in: ['SUBMITTED', 'APPROVED'] },
    },
  });

  if (activeSubmission) {
    throw new ConflictException(
      'SUBMISSION_LOCKED: Khóa học đang có bản gửi duyệt. Vui lòng rút bản gửi trước khi chỉnh sửa.',
    );
  }

  // Optimistic concurrency check
  if (expectedRevision !== undefined && raw.draft_revision !== expectedRevision) {
    throw new ConflictException(
      'DRAFT_REVISION_CONFLICT: Bản nháp đã được cập nhật ở nơi khác. Tải bản mới nhất trước khi lưu lại.',
    );
  }

  const rawEditorIds = Array.isArray(raw.draft_editor_ids)
    ? (raw.draft_editor_ids as string[])
    : [];
  const editorIds = rawEditorIds.includes(actor.userId)
    ? rawEditorIds
    : [...rawEditorIds, actor.userId];

  const authoringDraft =
    raw.authoring_draft && typeof raw.authoring_draft === 'object' && !Array.isArray(raw.authoring_draft)
      ? (raw.authoring_draft as Record<string, unknown>)
      : null;

  return {
    course: {
      id: raw.id,
      title: raw.title,
      description: raw.description,
      price: Number(raw.price),
      draftPrice: raw.draft_price === null ? null : Number(raw.draft_price),
      thumbnail: raw.thumbnail,
      level: raw.level,
      status: raw.status,
      slug: raw.slug,
      categoryId: raw.category_id,
      creatorResourceKind: raw.creator_resource_kind,
      creatorDeletedAt: raw.creator_deleted_at,
      instructorId: raw.instructor_id,
      draftRevision: raw.draft_revision,
      draftEditorIds: editorIds,
      authoringDraft,
    },
    currentRevision: raw.draft_revision,
    nextRevision: raw.draft_revision + 1,
    editorIds,
  };
}

export interface EffectiveCourseMetadata {
  title: string;
  description: string | null;
  thumbnail: string | null;
  level: string;
  categoryId: string | null;
  price: number;
}

export function computeEffectiveCourseMetadata(
  course: {
    title: string;
    description: string | null;
    thumbnail: string | null;
    level: string;
    categoryId: string | null;
    price: number;
    draftPrice: number | null;
    authoringDraft: Record<string, unknown> | null;
  },
  isPreviouslyPublished: boolean,
): EffectiveCourseMetadata {
  const metadataOverlay = course.authoringDraft?.metadata as Record<string, unknown> | undefined;

  if (!isPreviouslyPublished || !metadataOverlay) {
    return {
      title: (metadataOverlay?.title as string | undefined) ?? course.title,
      description:
        (metadataOverlay?.description as string | null | undefined) !== undefined
          ? (metadataOverlay?.description as string | null)
          : course.description,
      thumbnail:
        (metadataOverlay?.thumbnail as string | null | undefined) !== undefined
          ? (metadataOverlay?.thumbnail as string | null)
          : course.thumbnail,
      level: (metadataOverlay?.level as string | undefined) ?? course.level,
      categoryId:
        (metadataOverlay?.categoryId as string | null | undefined) !== undefined
          ? (metadataOverlay?.categoryId as string | null)
          : course.categoryId,
      price: course.draftPrice !== null ? course.draftPrice : course.price,
    };
  }

  return {
    title: typeof metadataOverlay.title === 'string' ? metadataOverlay.title : course.title,
    description:
      metadataOverlay.description !== undefined
        ? (metadataOverlay.description as string | null)
        : course.description,
    thumbnail:
      metadataOverlay.thumbnail !== undefined
        ? (metadataOverlay.thumbnail as string | null)
        : course.thumbnail,
    level: typeof metadataOverlay.level === 'string' ? metadataOverlay.level : course.level,
    categoryId:
      metadataOverlay.categoryId !== undefined
        ? (metadataOverlay.categoryId as string | null)
        : course.categoryId,
    price: course.draftPrice !== null ? course.draftPrice : course.price,
  };
}

export async function getDraftPreview(
  prisma: PrismaService,
  actor: CourseDraftActor,
  courseId: string,
  expectedRevision?: number,
) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      versions: {
        where: { publishedAt: { not: null } },
        select: { id: true, versionNumber: true, publishedAt: true },
      },
      chapters: {
        where: { draftRemovedAt: null },
        orderBy: { order: 'asc' },
        include: {
          lessons: {
            where: { draftRemovedAt: null },
            orderBy: { order: 'asc' },
            select: {
              id: true,
              title: true,
              order: true,
              sourceType: true,
              duration: true,
              isFree: true,
              isPublished: true,
              content: true,
              mediaAssetId: true,
              videoUrl: true,
            },
          },
        },
      },
    },
  });

  if (!course) {
    throw new NotFoundException('Khóa học không tồn tại');
  }

  if (course.instructorId !== actor.userId && actor.userRole?.toLowerCase() !== 'admin') {
    throw new ForbiddenException('Không có quyền xem bản nháp này');
  }

  assertCreatorContentNotDeleted(course);

  if (expectedRevision !== undefined && course.draftRevision !== expectedRevision) {
    throw new ConflictException(
      'DRAFT_REVISION_CONFLICT: Bản nháp đã được cập nhật ở nơi khác. Tải bản mới nhất trước khi xem lại.',
    );
  }

  const isPreviouslyPublished = course.versions.length > 0;
  const authoringDraft =
    course.authoringDraft && typeof course.authoringDraft === 'object' && !Array.isArray(course.authoringDraft)
      ? (course.authoringDraft as Record<string, unknown>)
      : null;

  const effective = computeEffectiveCourseMetadata(
    {
      title: course.title,
      description: course.description,
      thumbnail: course.thumbnail,
      level: course.level,
      categoryId: course.categoryId,
      price: Number(course.price),
      draftPrice: course.draftPrice === null ? null : Number(course.draftPrice),
      authoringDraft,
    },
    isPreviouslyPublished,
  );

  return {
    previewMode: true,
    courseId: course.id,
    slug: course.slug,
    draftRevision: course.draftRevision,
    effectiveMetadata: effective,
    authoringDraft,
    chapters: course.chapters.map((ch) => ({
      id: ch.id,
      title: ch.title,
      order: ch.order,
      lessons: ch.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        order: l.order,
        type: l.sourceType === 'UPLOAD' || Boolean(l.videoUrl) ? 'VIDEO' : 'ARTICLE',
        isFree: l.isFree,
        content: l.content,
        hasMedia: Boolean(l.mediaAssetId || l.videoUrl),
      })),
    })),
  };
}
