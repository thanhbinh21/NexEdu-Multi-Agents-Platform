import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BookOpen, CheckCircle2, Clock3, FileText, Lock, MessageCircle, PlayCircle } from 'lucide-react';
import { getInstructorBySlugAction, getPublicCourseDetailAction } from '@/app/actions/instructor';
import { getEnrollmentStatusAction } from '@/app/actions/learning';
import { getMyOrdersAction, type OrderDto } from '@/app/actions/payment';
import { PublicCourseCard } from '@/components/discovery/public-course-card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { normalizeReturnIntent, withNestedReturnIntent } from '@/lib/return-intent';
import { isDevelopmentDemoCourse } from '@/lib/development-demo';
import { formatDateVi, formatVnd } from '@/lib/format';
import { UserAvatar } from '@/components/ui/user-avatar';
import { EnrollButton } from './enroll-button';
import { CreatorResourceFocus } from '@/components/learning/lesson/creator-content-panel';
import { ClientRedirect } from '@/components/shared/client-redirect';

interface CourseDetailPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ returnTo?: string | string[]; resourceVersionId?: string | string[]; resourceKey?: string | string[] }>;
}

function formatDuration(seconds?: number) {
  const total = Number(seconds || 0);
  if (!total) return 'Cập nhật';
  const minutes = Math.max(1, Math.ceil(total / 60));
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const remain = minutes % 60;
  return remain > 0 ? `${hours}h ${remain}p` : `${hours}h`;
}

function formatEstimate(minutes?: number | null) {
  return minutes === null || minutes === undefined ? 'Chưa có ước tính' : `${minutes} phút`;
}

function levelLabel(level?: string | null) {
  if (level === 'BEGINNER') return 'Cơ bản';
  if (level === 'INTERMEDIATE') return 'Trung cấp';
  if (level === 'ADVANCED') return 'Nâng cao';
  return level || 'Cập nhật';
}

export default async function CourseDetailPage({ params, searchParams }: CourseDetailPageProps) {
  const { slug } = await params;
  const { returnTo: requestedReturnTo, resourceVersionId: requestedResourceVersionId, resourceKey: requestedResourceKey } = await searchParams;
  const returnTo = typeof requestedReturnTo === 'string' ? normalizeReturnIntent(requestedReturnTo) : null;
  const resourceVersionId = typeof requestedResourceVersionId === 'string' && requestedResourceVersionId.length <= 160
    ? requestedResourceVersionId
    : null;
  const resourceKey = typeof requestedResourceKey === 'string' && requestedResourceKey.trim() === requestedResourceKey
    && requestedResourceKey.length >= 1 && requestedResourceKey.length <= 120
    ? requestedResourceKey
    : null;
  const courseRequestPath = withNestedReturnIntent(
    `/courses/${encodeURIComponent(slug)}${new URLSearchParams({ ...(resourceVersionId ? { resourceVersionId } : {}), ...(resourceKey ? { resourceKey } : {}) }).size ? `?${new URLSearchParams({ ...(resourceVersionId ? { resourceVersionId } : {}), ...(resourceKey ? { resourceKey } : {}) }).toString()}` : ''}`,
    returnTo,
  );
  const result = await getPublicCourseDetailAction(slug);

  if (!result.success || !result.data) {
    if (result.code === 404) notFound();
    return (
      <PublicPageShell mainClassName="max-w-4xl py-10">
        <PublicState icon={BookOpen} variant="error" title="Chưa tải được nội dung" description="Bạn có thể thử tải lại trang để tiếp tục." action={<Link href={courseRequestPath} className="font-semibold text-primary hover:underline">Thử lại</Link>} />
      </PublicPageShell>
    );
  }

  const course = result.data;
  if (course.creatorResourceKind === 'CONTENT') {
    const versionQuery = resourceVersionId
      ? `?${new URLSearchParams({ resourceVersionId }).toString()}`
      : '';
    const learnTarget = withNestedReturnIntent(`/learn/${encodeURIComponent(course.id)}${versionQuery}`, returnTo);
    return (
      <ClientRedirect
        href={learnTarget}
        title={course.title}
        description="Đang chuyển sang không gian học tập của Content..."
      />
    );
  }

  const creatorContent = course.creatorContent?.format === 'SINGLE_VIDEO' ? course.creatorContent : null;
  const isCreatorContent = Boolean(creatorContent);
  const primaryContentLesson = course.chapters.flatMap((chapter) => chapter.lessons)[0] ?? null;
  const primaryContentFormat = primaryContentLesson?.type === 'ARTICLE' ? 'Bài đọc' : 'Video';
  const supportPromise = course.promise?.supportPromise;
  const hasQaSupportCommitment = supportPromise?.hasDirectSupport === true
    && supportPromise.supportedTypes?.includes('QA_QUESTION') === true;
  const isDemo = isDevelopmentDemoCourse(course.slug ?? slug, course.description);
  const resourceQuery = new URLSearchParams({ ...(resourceVersionId ? { resourceVersionId } : {}), ...(resourceKey ? { resourceKey } : {}) });
  const coursePath = `/courses/${encodeURIComponent(course.slug ?? slug)}${resourceQuery.size ? `?${resourceQuery.toString()}` : ''}`;
  const courseReturnPath = withNestedReturnIntent(coursePath, returnTo);
  const resourceVersionMismatch = Boolean(resourceVersionId && course.activeVersionId && resourceVersionId !== course.activeVersionId);
  const resourceVersionUnverified = Boolean(resourceVersionId && !course.activeVersionId);
  const totalLessons = course.chapters.reduce((acc, chapter) => acc + chapter.lessons.length, 0);
  const totalChapters = course.chapters.length;
  const primaryVideo = creatorContent ? primaryContentLesson : null;
  const declaredVideoDuration = course.chapters.flatMap((chapter) => chapter.lessons)
    .filter((lesson) => lesson.type === 'VIDEO')
    .reduce((total, lesson) => total + lesson.duration, 0);
  const instructorDisplayName = course.instructor?.displayName || 'Giảng viên NexEdu';
  const price = Number(course.price || 0);
  const formattedPrice = price > 0 && Number.isFinite(price) ? formatVnd(price, { freeLabel: 'Miễn phí' }) : 'Miễn phí';
  const dateSource = course.updatedAt || course.createdAt;
  const updatedLabel = formatDateVi(dateSource, 'Mới cập nhật');

  const [creatorProfileRes, enrollmentStatusRes, ordersRes] = await Promise.all([
    course.instructor?.slug ? getInstructorBySlugAction(course.instructor.slug).catch(() => null) : Promise.resolve(null),
    getEnrollmentStatusAction(course.id),
    // Free enrollment creates no payment order, so it must not depend on Payment availability.
    price > 0 ? getMyOrdersAction() : Promise.resolve(null),
  ]);
  const creatorCredibility = creatorProfileRes?.success ? creatorProfileRes.data?.profile.creatorCredibility : null;
  const requiredLessonCount = course.completionPolicy?.requiredLessonKeys?.length;
  const requiredAssessmentCount = course.completionPolicy?.requiredAssessmentKeys?.length;
  const proofLinks = (creatorCredibility?.proofOfWork ?? []).flatMap((proof) => {
    try {
      const url = new URL(proof.url);
      return url.protocol === 'https:' || url.protocol === 'http:'
        ? [{ label: proof.label, href: url.toString() }]
        : [];
    } catch {
      return [];
    }
  });
  const isAccessRevoked = enrollmentStatusRes.success && enrollmentStatusRes.data?.status === 'REVOKED';
  const isEnrolled = enrollmentStatusRes.success && enrollmentStatusRes.data?.status === 'ACTIVE';
  const canOpenCurrentVersionResources = Boolean(isEnrolled
    && course.activeVersionId
    && enrollmentStatusRes.data?.courseVersionId === course.activeVersionId);
  const pendingOrder: OrderDto | null = isEnrolled || isAccessRevoked || price === 0 || !ordersRes?.success
    ? null
    : [...(ordersRes.data ?? [])]
      .filter((order) => order.courseId === course.id && order.status !== 'REFUNDED')
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0] ?? null;
  const enrollmentAction = (
    <EnrollButton
      courseId={course.id}
      courseSlug={course.slug ?? slug}
      courseTitle={course.title}
      creatorName={instructorDisplayName}
      isEnrolled={isEnrolled}
      isAccessRevoked={isAccessRevoked}
      pendingOrder={pendingOrder}
      isOrderHistoryAvailable={price === 0 || ordersRes?.success === true}
      isAccessStatusAvailable={enrollmentStatusRes.success || enrollmentStatusRes.code === 401}
      isFree={price === 0}
      price={price}
      resourceLabel={course.creatorResourceKind === 'SKILL' ? 'Skill' : 'khóa học'}
      returnToAfterLogin={courseReturnPath}
      resourceVersionReviewRequired={resourceVersionMismatch}
      resourceVersionUnverified={resourceVersionUnverified}
      currentResourceVersionId={course.activeVersionId}
      enrolledResourceVersionId={enrollmentStatusRes.data?.courseVersionId ?? undefined}
      currentVersionNumber={course.activeVersionNumber}
      primaryLessonId={isCreatorContent ? primaryContentLesson?.id : undefined}
    />
  );

  return (
    <PublicPageShell mainClassName="max-w-6xl space-y-8 py-8">
      <CreatorResourceFocus resourceKey={creatorContent?.resources.some((resource) => resource.key === resourceKey) ? resourceKey : null} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {returnTo ? (
          <Link href={returnTo} className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary">
            <ArrowLeft className="size-4" />
            Quay lại nội dung trước
          </Link>
        ) : (
          <Link href="/creator-content" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary">
            <ArrowLeft className="size-4" />
            Quay lại Khóa học Creator
          </Link>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Link href={withNestedReturnIntent(`/community?contextType=COURSE&contextId=${encodeURIComponent(course.id)}`, courseReturnPath)} className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-white/70 px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"><MessageCircle className="size-4" />Thảo luận khóa học</Link>
        </div>
      </div>

      {resourceVersionId ? (
        <section role="status" className={`rounded-xl border p-4 text-sm leading-6 ${resourceVersionMismatch || resourceVersionUnverified ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-emerald-200 bg-emerald-50 text-emerald-950'}`}>
          {resourceVersionUnverified ? (
            <p>Không xác minh được phiên bản nội dung hiện đang công bố. Tải lại trang trước khi ghi danh hoặc thanh toán.</p>
          ) : resourceVersionMismatch ? (
            <p>Phiên bản nội dung trong gợi ý đã thay đổi. Trang này đang hiển thị bản v{course.activeVersionNumber ?? 'hiện hành'}; liên kết không xác nhận hai phiên bản tương đương. Hãy xem nội dung và giá hiện tại trước khi tiếp tục. Ghi danh sẽ lưu phiên bản đang công bố khi xử lý yêu cầu.</p>
          ) : (
            <p>Bản v{course.activeVersionNumber ?? 'hiện hành'} trong gợi ý vẫn đang công bố. Liên kết này không chuyển bằng chứng học tập sang nội dung Creator.</p>
          )}
        </section>
      ) : null}

      <section className="glass-panel rounded-2xl border-white/70 p-6 md:p-8">
        <div className="grid gap-8 lg:grid-cols-[1fr_340px] lg:items-start">
          <div className="min-w-0 space-y-5">
            {course.thumbnail ? (
              <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/70 bg-primary/10 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={course.thumbnail}
                  alt={course.title}
                  className="size-full object-cover"
                />
              </div>
            ) : null}
            <div>
              <PublicPageHeader
                eyebrow={course.creatorResourceKind === 'SKILL' ? 'Kỹ năng của Creator' : creatorContent ? 'Nội dung Creator' : 'Chi tiết khóa học'}
                title={course.title}
                description={course.description || 'Khóa học đang được Creator cập nhật nội dung chi tiết.'}
                className="py-0"
              />
              {isDemo ? <p className="mt-3 text-xs font-medium text-muted-foreground">Khóa học mẫu phát triển trên NexEdu.</p> : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <Badge className="bg-primary/10 text-primary hover:bg-primary/10">{levelLabel(course.level)}</Badge>
                {creatorContent ? (
                  <Badge variant="secondary">Nội dung video</Badge>
                ) : (
                  <>
                    <Badge variant="secondary">{totalChapters} chương</Badge>
                    <Badge variant="secondary">{totalLessons} bài học</Badge>
                  </>
                )}
                {declaredVideoDuration > 0 ? (
                  <Badge variant="secondary">{formatDuration(declaredVideoDuration)}</Badge>
                ) : null}
                {isEnrolled ? <Badge className="bg-emerald-600 hover:bg-emerald-600">Đã ghi danh</Badge> : null}
              </div>
            </div>
          </div>

          <Card className="self-start rounded-2xl border-white/70 bg-white/75 shadow-xs">
            <CardContent className="flex flex-col gap-4 p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Giá khóa học</p>
                <p className="mt-1 text-3xl font-extrabold text-primary">{formattedPrice}</p>
              </div>
              <div className="grid gap-2.5 border-t border-border/60 pt-3 text-sm">
                <div className="flex items-center gap-2 font-semibold">
                  <UserAvatar
                    src={creatorProfileRes?.success ? creatorProfileRes.data?.profile.avatar : null}
                    alt={instructorDisplayName}
                    size="xs"
                  />
                  {course.instructor?.slug ? (
                    <Link href={withNestedReturnIntent(`/creators/${course.instructor.slug}`, courseReturnPath)} className="text-primary hover:underline">
                      {instructorDisplayName}
                    </Link>
                  ) : (
                    instructorDisplayName
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <Clock3 className="size-4" />
                  Cập nhật {updatedLabel}
                </div>
                {!creatorContent ? (
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <BookOpen className="size-4" />
                    {totalChapters} chương · {totalLessons} bài học
                    {(requiredAssessmentCount ?? 0) > 0 ? ` · ${requiredAssessmentCount} bài đánh giá` : ''}
                  </div>
                ) : null}
                {hasQaSupportCommitment ? (
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                    <MessageCircle className="size-4" />
                    Bao gồm hỏi đáp cùng Creator
                  </div>
                ) : null}
              </div>
              <div className="border-t border-border/60 pt-4">
                {enrollmentAction}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {course.promise && !isCreatorContent ? (
        <section className="grid gap-5 md:grid-cols-2" aria-labelledby="course-promise-title">
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader><CardTitle id="course-promise-title" className="text-lg">Bạn sẽ đạt được gì</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-2.5 text-sm text-slate-700">
                {course.promise.outcomes.map((outcome) => (
                  <li key={outcome} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{outcome}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader><CardTitle className="text-lg">Đối tượng phù hợp & yêu cầu</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700">
              <ul className="list-disc space-y-1.5 pl-5">
                {course.promise.targetLearners.map((learner) => <li key={learner}>{learner}</li>)}
              </ul>
              <div className="space-y-1.5 border-t border-border/50 pt-3">
                {course.promise.prerequisites.length > 0 && <p><strong>Kiến thức cần có:</strong> {course.promise.prerequisites.join(', ')}</p>}
                <p><strong>Thời lượng dự kiến:</strong> {course.promise.workload}</p>
                {declaredVideoDuration > 0 && <p><strong>Thời lượng video:</strong> {formatDuration(course.promise.workloadBreakdown?.mediaDurationSeconds ?? declaredVideoDuration)}</p>}
                <p><strong>Điều kiện hoàn thành:</strong> {course.promise.completionSummary}</p>
              </div>
            </CardContent>
          </Card>
        </section>
      ) : null}

      {creatorContent ? (
        <section className="space-y-4" aria-labelledby="creator-video-content-title">
          <div>
            <h2 id="creator-video-content-title" className="text-xl font-bold">Video, kinh nghiệm và tài liệu</h2>
            <p className="text-sm text-muted-foreground">Thông tin và tài liệu thuộc phiên bản nội dung {course.activeVersionNumber ?? 'đang công bố'}.</p>
          </div>
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardContent className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Video chính</p>
              <p className="mt-1 text-base font-semibold">{primaryVideo?.title || course.title}</p>
              {primaryVideo?.duration ? <p className="mt-1 text-sm text-muted-foreground">{formatDuration(primaryVideo.duration)}</p> : null}
            </CardContent>
          </Card>
          {course.promise ? (
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader><CardTitle className="text-base">Phạm vi nội dung</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm text-slate-700">
                <div>
                  <p className="font-semibold">Phù hợp với</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {course.promise.targetLearners.map((learner) => <li key={learner}>{learner}</li>)}
                  </ul>
                </div>
                <p><strong>Thời lượng hoặc cách sử dụng:</strong> {course.promise.workload}</p>
                {course.promise.prerequisites.length > 0 ? <p><strong>Điều kiện trước khi xem:</strong> {course.promise.prerequisites.join(', ')}</p> : null}
                {course.promise.accessibilitySummary ? <p><strong>Hỗ trợ tiếp cận:</strong> {course.promise.accessibilitySummary}</p> : null}
              </CardContent>
            </Card>
          ) : null}
          {creatorContent.tips.length > 0 ? (
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader><CardTitle className="text-base">Kinh nghiệm đi kèm video</CardTitle></CardHeader>
              <CardContent><ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">
                {creatorContent.tips.map((tip, index) => <li key={`${index}-${tip}`}>{tip}</li>)}
              </ul></CardContent>
            </Card>
          ) : null}
          {creatorContent.resources.length > 0 ? (
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader><CardTitle className="text-base">Tài liệu</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {creatorContent.resources.map((resource) => {
                    const primaryLessonId = creatorContent.primaryLessonKey.startsWith('lesson:')
                      ? creatorContent.primaryLessonKey.slice('lesson:'.length)
                      : null;
                    const needsEntitlement = !resource.uri;
                    const learnerHref = needsEntitlement && canOpenCurrentVersionResources && primaryLessonId && course.activeVersionId
                      ? `/learn/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(primaryLessonId)}?creatorVersionId=${encodeURIComponent(course.activeVersionId)}`
                      : null;
                    return (
                      <li id={`creator-resource-${resource.key}`} key={resource.key} tabIndex={-1} className={`scroll-mt-24 rounded-xl border px-4 py-3 ${resourceKey === resource.key ? 'border-primary bg-primary/5 ring-2 ring-primary/30' : 'border-white/70 bg-white/70'}`}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">{resource.title}</p>
                            {resource.description ? <p className="mt-1 text-sm text-muted-foreground">{resource.description}</p> : null}
                          </div>
                          {resource.uri ? (
                            <a href={resource.uri} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
                              Mở tài liệu
                            </a>
                          ) : learnerHref ? (
                            <Link href={learnerHref} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
                              Mở trong nội dung đã ghi danh
                            </Link>
                          ) : needsEntitlement ? (
                            <span className="text-xs text-muted-foreground">Tài nguyên dành cho người học có quyền với phiên bản này</span>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          ) : null}
          {creatorContent.sources.length > 0 ? (
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader><CardTitle className="text-base">Nguồn tham khảo</CardTitle></CardHeader>
              <CardContent><ul className="space-y-2 text-sm">
                {creatorContent.sources.map((source) => (
                  <li key={`${source.uri}:${source.title}`}>
                    <a href={source.uri} target="_blank" rel="noreferrer" className="font-semibold text-primary underline-offset-4 hover:underline">{source.title}</a>
                    {[source.owner, source.version, source.locator].filter(Boolean).join(' · ') ? (
                      <span className="ml-2 text-muted-foreground">{[source.owner, source.version, source.locator].filter(Boolean).join(' · ')}</span>
                    ) : null}
                  </li>
                ))}
              </ul></CardContent>
            </Card>
          ) : null}
        </section>
      ) : null}

      <Card className="glass-panel rounded-2xl border-white/70" aria-labelledby="course-value-title">
        <CardHeader><CardTitle id="course-value-title" className="text-lg">{price > 0 ? 'Học phí và quyền truy cập' : 'Học miễn phí'}</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700">
          {isCreatorContent ? (
            <p>{price > 0 ? `Một lần thanh toán ${formattedPrice} mở toàn bộ khóa học, gồm bài học ${primaryContentFormat.toLowerCase()} chính.` : `Khóa học miễn phí gồm một bài học ${primaryContentFormat.toLowerCase()} chính. Ghi danh để mở bài học và lưu tiến độ.`}</p>
          ) : price > 0 ? (
            <>
              <p>Khoản phí {formattedPrice} mở quyền học nội dung đang công bố{creatorContent ? ', gồm video chính và tài liệu đi kèm.' : `, gồm cấu trúc ${totalChapters} chương và ${totalLessons} bài học.`}</p>
              {!creatorContent && ((requiredLessonCount ?? 0) > 0 || (requiredAssessmentCount ?? 0) > 0) ? (
                <ul className="list-disc space-y-1 pl-5">
                  {(requiredLessonCount ?? 0) > 0 ? <li>{requiredLessonCount} bài học bắt buộc theo điều kiện hoàn thành của khóa học.</li> : null}
                  {(requiredAssessmentCount ?? 0) > 0 ? <li>{requiredAssessmentCount} bài đánh giá bắt buộc theo điều kiện hoàn thành của khóa học.</li> : null}
                </ul>
              ) : !creatorContent ? <p>Xem chương trình học để biết các bài học trong khóa.</p> : null}
              {!creatorContent && <p>Bạn có thể xem chương trình và các bài miễn phí trước khi đăng ký.</p>}
              <p>{creatorContent
                ? 'Hoàn thành sau khi đáp ứng yêu cầu của bài học.'
                : 'Tiến độ và kết quả được ghi nhận theo yêu cầu của khóa học.'}</p>
              {creatorContent && course.completionPolicy?.certificateEligible === false ? (
                <p>Nội dung này không cấp chứng chỉ.</p>
              ) : null}
              {creatorContent?.support.mode === 'NONE' ? (
                <p>Video và tài liệu không bao gồm hỏi đáp hoặc hỗ trợ riêng từ Creator.</p>
              ) : hasQaSupportCommitment ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1 text-slate-800">
                  <p className="font-semibold text-emerald-950">Cam kết hỗ trợ từ Creator:</p>
                  <p>
                    Creator cam kết hỗ trợ giải đáp trực tiếp qua Q&A bài học
                    {supportPromise.expectedResponseWindowHours
                      ? ` (dự kiến trong vòng ${supportPromise.expectedResponseWindowHours} giờ)`
                      : ''}.
                  </p>
                  {supportPromise.supportTermsSummary ? (
                    <p className="text-xs text-slate-600">Phạm vi: {supportPromise.supportTermsSummary}</p>
                  ) : null}
                </div>
              ) : (
                <p>
                  {course.promise?.supportPromise?.supportTermsSummary ||
                    'Chưa có cam kết công khai về phản hồi trực tiếp, mentoring hoặc thời gian hỗ trợ từ Creator cho khóa học này (học tập theo tiến độ cá nhân).'}
                </p>
              )}
            </>
          ) : (
            <p>{creatorContent ? 'Nội dung này miễn phí. Bạn có thể ghi danh để mở video và tài liệu riêng tư, đồng thời lưu tiến độ.' : 'Khóa học này miễn phí. Bạn có thể ghi danh để mở nội dung và lưu tiến độ học.'}</p>
          )}
          {!isCreatorContent && price === 0 && (creatorContent?.support.mode === 'INCLUDED' || supportPromise) ? (
            hasQaSupportCommitment ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-sm text-slate-800">
                <p className="font-semibold text-emerald-950">CourseVersion này có Q&A cùng Creator.</p>
                {supportPromise?.supportTermsSummary && <p className="mt-1 text-xs text-slate-600">Phạm vi: {supportPromise.supportTermsSummary}</p>}
                {supportPromise?.expectedResponseWindowHours && <p className="mt-1 text-xs text-slate-600">Thời gian phản hồi dự kiến: {supportPromise.expectedResponseWindowHours} giờ.</p>}
              </div>
            ) : (
              <p>{creatorContent?.support.mode === 'NONE'
                ? 'Nội dung không bao gồm hỏi đáp hoặc hỗ trợ riêng từ Creator.'
                : supportPromise?.supportTermsSummary || 'CourseVersion này không bao gồm Q&A cùng Creator.'}</p>
            )
          ) : null}
          {creatorContent && course.completionPolicy?.certificateEligible === false && price === 0 ? (
            <p>Nội dung này không cấp chứng chỉ.</p>
          ) : null}
          <Link href="/roadmaps" className="inline-flex font-semibold text-primary underline-offset-4 hover:underline">Khám phá roadmap</Link>
        </CardContent>
      </Card>

      <Card className="glass-panel rounded-2xl border-white/70" aria-labelledby="creator-relevance-title">
        <CardHeader><CardTitle id="creator-relevance-title" className="text-lg">Hồ sơ Creator và liên quan tới khóa học</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm text-slate-700">
          {course.promise?.instructorRelevanceStatement ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-1 text-slate-800">
              <p className="font-semibold text-blue-950">Giải trình chuyên môn của Creator đối với khóa học này:</p>
              <p className="text-sm leading-relaxed">{course.promise.instructorRelevanceStatement}</p>
              <p className="text-xs text-blue-700/80">Giải trình do Creator cung cấp kèm phiên bản xuất bản để người học đối chiếu với kết quả học tập.</p>
            </div>
          ) : (
            <p className="text-muted-foreground">NEXEDU chưa xác minh chuyên môn Creator với kết quả học tập của phiên bản nội dung này. Thông tin công khai giúp bạn tự đối chiếu, không bảo đảm kết quả học tập.</p>
          )}
          {!isCreatorContent ? (
          <p><strong>Kết quả học tập đã công bố:</strong> {course.promise?.outcomes.length ? course.promise.outcomes.join(' · ') : 'Phiên bản khóa học chưa công bố kết quả học tập.'}</p>
          ) : (
            <p>Nội dung video chia sẻ hướng dẫn và kinh nghiệm của Creator; trạng thái xem không xác nhận kết quả học tập hay mastery.</p>
          )}
          {!course.instructor?.slug || creatorProfileRes?.code === 404 ? (
            <p>Chưa có hồ sơ Creator công khai để đối chiếu.</p>
          ) : !creatorProfileRes?.success ? (
            <p role="status">Không tải được hồ sơ Creator; chưa thể đối chiếu mức độ liên quan.</p>
          ) : (
            <>
              {creatorCredibility ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">Hồ sơ Creator đã duyệt{creatorCredibility.reviewedAt ? ` · ${formatDateVi(creatorCredibility.reviewedAt)}` : ''}</Badge>
                    <span className="text-xs text-muted-foreground">Duyệt hồ sơ cấp quyền publish; thông tin chuyên môn là tự khai và không được xác minh độc lập.</span>
                  </div>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div><dt className="font-semibold">Chuyên môn Creator tự khai</dt><dd className="mt-1">{creatorCredibility.expertise}</dd></div>
                    <div><dt className="font-semibold">Chuyên ngành Creator tự khai</dt><dd className="mt-1">{creatorCredibility.specialization}</dd></div>
                    <div><dt className="font-semibold">Kinh nghiệm Creator tự khai</dt><dd className="mt-1">{creatorCredibility.experienceYears} năm</dd></div>
                    {creatorCredibility.currentJob ? <div><dt className="font-semibold">Công việc hiện tại do Creator tự khai</dt><dd className="mt-1">{creatorCredibility.currentJob}</dd></div> : null}
                  </dl>
                  {proofLinks.length > 0 ? (
                    <div>
                      <p className="font-semibold">Liên kết minh chứng do Creator cung cấp</p>
                      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-2">
                        {proofLinks.map((proof) => <li key={`${proof.label}:${proof.href}`}><a className="text-primary underline-offset-4 hover:underline" href={proof.href} target="_blank" rel="noreferrer">{proof.label} ↗</a></li>)}
                      </ul>
                    </div>
                  ) : null}
                  <p className="text-xs text-muted-foreground">Liên kết là nguồn tham khảo; quyền sở hữu và nội dung của liên kết chưa được NEXEDU xác minh.</p>
                </>
              ) : (
                <p>Creator chưa cung cấp thông tin chuyên môn hoặc liên kết minh chứng. Bạn có thể <Link href={withNestedReturnIntent(`/creators/${encodeURIComponent(course.instructor.slug)}`, courseReturnPath)} className="font-semibold text-primary underline-offset-4 hover:underline">xem thông tin Creator tự công bố</Link>; NEXEDU chưa xác nhận mức độ liên quan với kết quả học tập khóa học.</p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {!creatorContent ? <section className="space-y-4">
        <h2 className="text-xl font-bold">Giáo trình khóa học</h2>
        {course.chapters.length === 0 ? (
          <PublicState
            icon={BookOpen}
            title="Khóa học chưa có chương công khai"
            description="Nội dung sẽ xuất hiện sau khi Creator xuất bản chương và bài học."
          />
        ) : (
          <div className="space-y-4">
            {course.chapters.map((chapter, chapterIndex) => (
              <Card key={chapter.id} className="glass-panel rounded-2xl border-white/70">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base font-bold">
                    Chương {chapterIndex + 1}: {chapter.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {chapter.lessons.length === 0 ? (
                    <p className="rounded-xl bg-white/60 px-3 py-3 text-sm font-medium text-muted-foreground">Chương này chưa có bài học công khai.</p>
                  ) : (
                    chapter.lessons.map((lesson) => {
                      const isVideo = lesson.type === 'VIDEO';
                      const durationLabel = lesson.duration > 0 ? formatDuration(lesson.duration) : null;
                      const lessonMeta = `${isVideo ? 'Video' : 'Bài đọc'}${durationLabel ? ` · ${durationLabel}` : ''}`;
                      return isEnrolled ? (
                        <Link
                          key={lesson.id}
                          href={`/learn/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(lesson.id)}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/70 bg-white/70 px-3.5 py-3 transition-colors hover:border-primary/40 hover:bg-white"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {isVideo ? <PlayCircle className="size-4 shrink-0 text-primary" /> : <FileText className="size-4 shrink-0 text-primary" />}
                            <div className="min-w-0">
                              <p className="line-clamp-1 text-sm font-semibold text-foreground">{lesson.title}</p>
                              <p className="text-xs font-medium text-muted-foreground">{lessonMeta}</p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {lesson.isFree ? (
                              <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Miễn phí</Badge>
                            ) : null}
                          </div>
                        </Link>
                      ) : (
                        <div key={lesson.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/70 bg-white/70 px-3.5 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            {isVideo ? <PlayCircle className="size-4 shrink-0 text-muted-foreground" /> : <FileText className="size-4 shrink-0 text-muted-foreground" />}
                            <div className="min-w-0">
                              <p className="line-clamp-1 text-sm font-semibold">{lesson.title}</p>
                              <p className="text-xs font-medium text-muted-foreground">{lessonMeta}</p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {lesson.isFree ? (
                              <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Xem thử miễn phí</Badge>
                            ) : null}
                            <Lock className="size-4 text-muted-foreground" />
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section> : null}

      {Array.isArray(course.relatedCourses) && course.relatedCourses.length > 0 ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">Khóa học liên quan</h2>
            <p className="text-sm font-medium text-muted-foreground">Gợi ý thêm theo cùng chủ đề hoặc Creator.</p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {course.relatedCourses.map((item) => (
              <PublicCourseCard key={item.id} course={item} />
            ))}
          </div>
        </section>
      ) : null}
    </PublicPageShell>
  );
}
