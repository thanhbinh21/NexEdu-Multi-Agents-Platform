import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BookOpen, Clock3, Lock, MessageCircle, PlayCircle, UserCircle } from 'lucide-react';
import { getInstructorBySlugAction, getPublicCourseDetailAction } from '@/app/actions/instructor';
import { getCourseProgressAction } from '@/app/actions/student';
import { getEnrollmentStatusAction } from '@/app/actions/learning';
import { getMyOrdersAction, type OrderDto } from '@/app/actions/payment';
import { PublicCourseCard } from '@/components/shared/public-course-card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { normalizeReturnIntent, withNestedReturnIntent } from '@/lib/return-intent';
import { EnrollButton, CourseReviewPanel } from './enroll-button';

interface CourseDetailPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ returnTo?: string | string[]; resourceVersionId?: string | string[] }>;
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
  const { returnTo: requestedReturnTo, resourceVersionId: requestedResourceVersionId } = await searchParams;
  const returnTo = typeof requestedReturnTo === 'string' ? normalizeReturnIntent(requestedReturnTo) : null;
  const resourceVersionId = typeof requestedResourceVersionId === 'string' && requestedResourceVersionId.length <= 160
    ? requestedResourceVersionId
    : null;
  const courseRequestPath = withNestedReturnIntent(
    `/courses/${encodeURIComponent(slug)}${resourceVersionId ? `?resourceVersionId=${encodeURIComponent(resourceVersionId)}` : ''}`,
    returnTo,
  );
  const result = await getPublicCourseDetailAction(slug);

  if (!result.success || !result.data) {
    if (result.code === 404) notFound();
    return (
      <PublicPageShell mainClassName="max-w-4xl py-10">
        <PublicState icon={BookOpen} variant="error" title="Chưa tải được khóa học" description="Dịch vụ khóa học đang tạm thời không phản hồi. Bạn có thể thử lại mà không mất trang đang xem." action={<Link href={courseRequestPath} className="font-semibold text-primary hover:underline">Thử lại</Link>} />
      </PublicPageShell>
    );
  }

  const course = result.data;
  const coursePath = `/courses/${encodeURIComponent(course.slug ?? slug)}${resourceVersionId ? `?resourceVersionId=${encodeURIComponent(resourceVersionId)}` : ''}`;
  const courseReturnPath = withNestedReturnIntent(coursePath, returnTo);
  const resourceVersionMismatch = Boolean(resourceVersionId && course.activeVersionId && resourceVersionId !== course.activeVersionId);
  const resourceVersionUnverified = Boolean(resourceVersionId && !course.activeVersionId);
  const totalLessons = course.chapters.reduce((acc, chapter) => acc + chapter.lessons.length, 0);
  const totalChapters = course.chapters.length;
  const declaredVideoDuration = course.chapters.flatMap((chapter) => chapter.lessons)
    .filter((lesson) => lesson.type === 'VIDEO')
    .reduce((total, lesson) => total + lesson.duration, 0);
  const instructorDisplayName = course.instructor?.displayName || `Creator #${(course.instructorId || '').slice(0, 8)}`;
  const price = Number(course.price || 0);
  const formattedPrice = price > 0 ? `${price.toLocaleString('vi-VN')}đ` : 'Miễn phí';
  const dateSource = course.updatedAt || course.createdAt;
  const updatedLabel = dateSource
    ? new Date(dateSource).toLocaleDateString('vi-VN')
    : 'Cập nhật';

  const [progressRes, creatorProfileRes, enrollmentStatusRes, ordersRes] = await Promise.all([
    getCourseProgressAction(course.id),
    course.instructor?.slug ? getInstructorBySlugAction(course.instructor.slug).catch(() => null) : Promise.resolve(null),
    getEnrollmentStatusAction(course.id),
    getMyOrdersAction(),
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
  const pendingOrder: OrderDto | null = isEnrolled || isAccessRevoked || !ordersRes.success
    ? null
    : [...(ordersRes.data ?? [])]
      .filter((order) => order.courseId === course.id && order.status !== 'REFUNDED')
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0] ?? null;
  const progressDataAvailable = isEnrolled
    && progressRes.success
    && progressRes.code === 200
    && progressRes.data !== null;
  const progressData = progressDataAvailable ? progressRes.data : null;
  const progressStateUnknown = isEnrolled && (!progressDataAvailable || !progressData?.completionDecision);
  // Dùng authoritative completion decision từ backend thay vì tự tính từ lesson count.
  // Tự tính dùng totalLessons từ public version mới (không phải pinned enrolled version),
  // không xét assessment requirement, và không đọc decision của evaluator.
  const isCourseCompleted =
    isEnrolled && progressData?.completionDecision?.outcome === 'COMPLETED';

  return (
    <PublicPageShell mainClassName="max-w-6xl space-y-8 py-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {returnTo ? (
          <Link href={returnTo} className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary">
            <ArrowLeft className="size-4" />
            Trở lại mục tiêu học tập
          </Link>
        ) : (
          <Link href="/courses" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary">
            <ArrowLeft className="size-4" />
            Quay lại danh sách khóa học
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <EnrollButton courseId={course.id} courseSlug={course.slug ?? slug} courseTitle={course.title} isEnrolled={isEnrolled} isAccessRevoked={isAccessRevoked} pendingOrder={pendingOrder} isOrderHistoryAvailable={ordersRes.success} isAccessStatusAvailable={enrollmentStatusRes.success || enrollmentStatusRes.code === 401} isFree={price === 0} price={price} returnToAfterLogin={courseReturnPath} resourceVersionReviewRequired={resourceVersionMismatch} resourceVersionUnverified={resourceVersionUnverified} currentResourceVersionId={course.activeVersionId} currentVersionNumber={course.activeVersionNumber} />
          <Link href={withNestedReturnIntent(`/community?contextType=COURSE&contextId=${encodeURIComponent(course.id)}`, courseReturnPath)} className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-white/70 px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"><MessageCircle className="size-4" />Thảo luận khóa học</Link>
        </div>
      </div>

      {progressStateUnknown ? (
        <section role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p>
            Quyền học đang hoạt động. {progressDataAvailable
              ? 'Tiến độ đã tải nhưng chưa có quyết định hoàn thành.'
              : 'Chưa tải được tiến độ.'} Chưa thể xác nhận trạng thái hoàn thành; bạn vẫn có thể vào học.
          </p>
          <Button asChild variant="outline" className="rounded-lg">
            <a href={courseRequestPath}>Tải lại tiến độ</a>
          </Button>
        </section>
      ) : null}

      {resourceVersionId ? (
        <section role="status" className={`rounded-xl border p-4 text-sm leading-6 ${resourceVersionMismatch || resourceVersionUnverified ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-emerald-200 bg-emerald-50 text-emerald-950'}`}>
          {resourceVersionUnverified ? (
            <p>Không xác minh được CourseVersion hiện đang công bố. Tải lại trang khóa học trước khi ghi danh hoặc thanh toán.</p>
          ) : resourceVersionMismatch ? (
            <p>CourseVersion được nối trong gợi ý đã thay đổi. Trang này đang hiển thị CourseVersion v{course.activeVersionNumber ?? 'hiện hành'}; mapping không xác nhận hai phiên bản tương đương. Hãy xem curriculum và giá hiện tại trước khi tiếp tục. Ghi danh sẽ ghim phiên bản mà Course service đang công bố khi xử lý yêu cầu.</p>
          ) : (
            <p>CourseVersion v{course.activeVersionNumber ?? 'hiện hành'} được nối trong gợi ý vẫn là phiên bản đang công bố. Mapping này không chuyển bằng chứng học tập sang Course.</p>
          )}
        </section>
      ) : null}

      <section className="glass-panel rounded-2xl border-white/70 p-6 md:p-8">
        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <div>
            <PublicPageHeader
              eyebrow="Chi tiết khóa học"
              title={course.title}
              description={course.description || 'Khóa học đang được Creator cập nhật nội dung chi tiết.'}
              className="py-0"
            />
            <div className="mt-5 flex flex-wrap gap-2">
              <Badge className="bg-primary/10 text-primary hover:bg-primary/10">{levelLabel(course.level)}</Badge>
              <Badge variant="secondary">{totalChapters} chương</Badge>
              <Badge variant="secondary">{totalLessons} bài học</Badge>
              {isEnrolled ? <Badge className="bg-emerald-600 hover:bg-emerald-600">Đã ghi danh</Badge> : null}
            </div>
          </div>

          <Card className="rounded-2xl border-white/70 bg-white/60">
            <CardContent className="space-y-4 p-5">
              <div>
                <p className="text-sm font-semibold text-muted-foreground">Giá khóa học</p>
                <p className="mt-1 text-3xl font-extrabold text-primary">{formattedPrice}</p>
              </div>
              <div className="grid gap-3 text-sm">
                <div className="flex items-center gap-2 font-semibold">
                  <UserCircle className="size-4 text-primary" />
                  {course.instructor?.slug ? (
                    <Link href={`/instructors/${course.instructor.slug}`} className="text-primary hover:underline">
                      {instructorDisplayName}
                    </Link>
                  ) : (
                    instructorDisplayName
                  )}
                </div>
                <div className="flex items-center gap-2 font-semibold text-muted-foreground">
                  <Clock3 className="size-4" />
                  Cập nhật {updatedLabel}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {course.promise ? (
        <section className="grid gap-4 md:grid-cols-2" aria-labelledby="course-promise-title">
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader><CardTitle id="course-promise-title" className="text-lg">Bạn sẽ đạt được gì</CardTitle></CardHeader>
            <CardContent>
              <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">
                {course.promise.outcomes.map((outcome) => <li key={outcome}>{outcome}</li>)}
              </ul>
            </CardContent>
          </Card>
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader><CardTitle className="text-lg">Khóa học phù hợp với</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700">
              <ul className="list-disc space-y-2 pl-5">
                {course.promise.targetLearners.map((learner) => <li key={learner}>{learner}</li>)}
              </ul>
              <p><strong>Mô tả thời lượng:</strong> {course.promise.workload}</p>
              <p><strong>Media duration:</strong> {formatDuration(course.promise.workloadBreakdown?.mediaDurationSeconds ?? declaredVideoDuration)} <span className="text-xs text-slate-500">(tổng duration của video trong CourseVersion)</span></p>
              <p><strong>Guided learning estimate:</strong> {formatEstimate(course.promise.workloadBreakdown?.guidedLearningMinutes)} <span className="text-xs text-slate-500">({course.promise.workloadBreakdown?.guidedLearningSource === 'CREATOR_ESTIMATE' ? 'Creator estimate' : 'Unknown'})</span></p>
              <p><strong>Optional practice estimate:</strong> {formatEstimate(course.promise.workloadBreakdown?.optionalPracticeMinutes)} <span className="text-xs text-slate-500">({course.promise.workloadBreakdown?.optionalPracticeSource === 'CREATOR_ESTIMATE' ? 'Creator estimate' : 'Unknown'})</span></p>
              <p><strong>Điều kiện hoàn thành:</strong> {course.promise.completionSummary}</p>
              {course.promise.prerequisites.length > 0 && <p><strong>Kiến thức cần có:</strong> {course.promise.prerequisites.join(', ')}</p>}
              {course.promise.accessibilitySummary && <p><strong>Hỗ trợ tiếp cận:</strong> {course.promise.accessibilitySummary}</p>}
            </CardContent>
          </Card>
        </section>
      ) : null}

      <Card className="glass-panel rounded-2xl border-white/70" aria-labelledby="course-value-title">
        <CardHeader><CardTitle id="course-value-title" className="text-lg">{price > 0 ? 'Giá trị của khóa học trả phí' : 'Lựa chọn học miễn phí'}</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700">
          {price > 0 ? (
            <>
              <p>Khoản phí {formattedPrice} mở quyền học CourseVersion đang công bố{course.activeVersionNumber ? ` (phiên bản ${course.activeVersionNumber})` : ''}, gồm cấu trúc {totalChapters} chương và {totalLessons} bài học.</p>
              {(requiredLessonCount ?? 0) > 0 || (requiredAssessmentCount ?? 0) > 0 ? (
                <ul className="list-disc space-y-1 pl-5">
                  {(requiredLessonCount ?? 0) > 0 ? <li>{requiredLessonCount} bài học bắt buộc theo điều kiện hoàn thành của Course.</li> : null}
                  {(requiredAssessmentCount ?? 0) > 0 ? <li>{requiredAssessmentCount} bài đánh giá bắt buộc theo điều kiện hoàn thành của Course.</li> : null}
                </ul>
              ) : <p>Course chưa công bố số lượng bài học hoặc bài đánh giá bắt buộc trong điều kiện hoàn thành.</p>}
              <p>Các gói kiến thức công khai vẫn miễn phí; giá trị thêm ở Course này là chương trình theo thứ tự cùng policy hoàn thành cụ thể ở trên.</p>
              <p>Hoàn thành Course ghi nhận việc đáp ứng policy của khóa học; kết quả đó không tự xác nhận mastery cho mọi kiến thức.</p>
              {course.promise?.supportPromise?.hasDirectSupport ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1 text-slate-800">
                  <p className="font-semibold text-emerald-950">Cam kết hỗ trợ từ Creator:</p>
                  <p>
                    Creator cam kết hỗ trợ giải đáp trực tiếp qua Q&A bài học
                    {course.promise.supportPromise.expectedResponseWindowHours
                      ? ` (dự kiến trong vòng ${course.promise.supportPromise.expectedResponseWindowHours} giờ)`
                      : ''}.
                  </p>
                  {course.promise.supportPromise.supportTermsSummary ? (
                    <p className="text-xs text-slate-600">Phạm vi: {course.promise.supportPromise.supportTermsSummary}</p>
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
            <p>Khóa học này miễn phí. Bạn có thể ghi danh để mở nội dung và lưu tiến độ học.</p>
          )}
          <Link href="/learning-packs" className="inline-flex font-semibold text-primary underline-offset-4 hover:underline">Khám phá gói kiến thức công khai</Link>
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
            <p className="text-muted-foreground">NexEdu chưa có mapping xác minh chuyên môn Creator với outcome của CourseVersion. Thông tin công khai giúp bạn tự đối chiếu, không bảo đảm kết quả học tập.</p>
          )}
          <p><strong>Outcome CourseVersion:</strong> {course.promise?.outcomes.length ? course.promise.outcomes.join(' · ') : 'CourseVersion chưa công bố outcome.'}</p>
          {!course.instructor?.slug || creatorProfileRes?.code === 404 ? (
            <p>Chưa có hồ sơ Creator công khai để đối chiếu.</p>
          ) : !creatorProfileRes?.success ? (
            <p role="status">Không tải được hồ sơ Creator; chưa thể đối chiếu mức độ liên quan.</p>
          ) : (
            <>
              {creatorCredibility ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">Hồ sơ Creator đã duyệt{creatorCredibility.reviewedAt ? ` · ${new Date(creatorCredibility.reviewedAt).toLocaleDateString('vi-VN')}` : ''}</Badge>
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
                  <p className="text-xs text-muted-foreground">Liên kết là nguồn tham khảo; quyền sở hữu và nội dung của liên kết chưa được NexEdu xác minh.</p>
                </>
              ) : (
                <p>Creator chưa cung cấp thông tin chuyên môn hoặc liên kết minh chứng. Bạn có thể <Link href={`/instructors/${encodeURIComponent(course.instructor.slug)}`} className="font-semibold text-primary underline-offset-4 hover:underline">xem thông tin Creator tự công bố</Link>; NexEdu chưa xác nhận mức độ liên quan với outcome khóa học.</p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <section className="space-y-4">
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
                    chapter.lessons.map((lesson) => (
                      <div key={lesson.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/70 bg-white/70 px-3 py-3">
                        <div className="min-w-0">
                          <p className="line-clamp-1 text-sm font-semibold">{lesson.title}</p>
                          <p className="text-xs font-medium text-muted-foreground">{formatDuration(lesson.duration)}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {lesson.isFree ? (
                            <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Bài học miễn phí sau khi ghi danh</Badge>
                          ) : null}
                          {isEnrolled ? <PlayCircle className="size-4 text-primary" /> : <Lock className="size-4 text-muted-foreground" />}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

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

      {progressStateUnknown ? (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          Chưa thể xác nhận điều kiện gửi đánh giá. Tải lại trạng thái ở phía trên để tiếp tục.
        </p>
      ) : (
        <CourseReviewPanel
          courseId={course.id}
          isEnrolled={isEnrolled}
          isCourseCompleted={isCourseCompleted}
          heading="Đánh giá và nhận xét"
        />
      )}
    </PublicPageShell>
  );
}
