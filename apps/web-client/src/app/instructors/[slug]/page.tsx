import Link from 'next/link';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { BookOpen, ExternalLink, Facebook, Globe, Linkedin, ShieldCheck, Star, Twitter, UserCircle, Youtube } from 'lucide-react';
import { getInstructorBySlugAction } from '@/app/actions/instructor';
import { getPublicCommunityUserAction } from '@/app/actions/community';
import { PublicCourseCard } from '@/components/shared/public-course-card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { normalizeReturnIntent, withNestedReturnIntent } from '@/lib/return-intent';

export default async function InstructorProfilePublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const returnTo = normalizeReturnIntent(typeof query.returnTo === 'string' ? query.returnTo : null);
  const creatorContext = withNestedReturnIntent(`/instructors/${encodeURIComponent(slug)}`, returnTo);
  const result = await getInstructorBySlugAction(slug);

  if (!result.success || !result.data) {
    if (result.code === 404) notFound();
    return (
      <PublicPageShell>
        <PublicState
          variant="error"
          title="Không tải được hồ sơ Creator"
          description="Dịch vụ hồ sơ đang gặp sự cố. Bạn có thể thử lại hoặc quay về danh sách Creator."
          action={<div className="flex gap-2"><Button asChild><Link href={`/instructors/${slug}`}>Thử lại</Link></Button><Button asChild variant="outline"><Link href="/instructors">Xem Creator</Link></Button></div>}
        />
      </PublicPageShell>
    );
  }

  const { profile, courseCount, averageRating, courses, contributions = [] } = result.data;
  const isDemo = /demo phát triển/i.test(`${profile.bio ?? ''} ${profile.headline ?? ''}`);
  const activity = await getPublicCommunityUserAction(profile.instructorId);
  const socialIcons: Record<string, ReactNode> = {
    website: <Globe className="size-4" />,
    youtube: <Youtube className="size-4" />,
    facebook: <Facebook className="size-4" />,
    twitter: <Twitter className="size-4" />,
    linkedin: <Linkedin className="size-4" />,
  };
  const socialLabels: Record<string, string> = {
    website: 'Website',
    youtube: 'YouTube',
    facebook: 'Facebook',
    twitter: 'Twitter',
    linkedin: 'LinkedIn',
  };

  return (
    <PublicPageShell mainClassName="max-w-6xl space-y-10 py-10">
      {returnTo && <Link href={returnTo} className="inline-flex text-sm font-semibold text-primary hover:underline">Quay lại nội dung trước</Link>}
      <section className="glass-panel rounded-2xl border-white/70 p-6 md:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start">
          <div className="relative mx-auto size-32 shrink-0 overflow-hidden rounded-full border-4 border-white bg-white shadow-sm md:mx-0 md:size-40">
            {profile.avatar ? (
              <Image src={profile.avatar} alt={profile.displayName} fill sizes="(min-width: 768px) 160px, 128px" unoptimized className="object-cover" />
            ) : (
              <UserCircle className="size-full text-primary/30" />
            )}
          </div>

          <div className="min-w-0 flex-1 text-center md:text-left">
            <PublicPageHeader
              eyebrow="Hồ sơ Creator"
              title={profile.displayName}
              description={profile.headline || 'Creator tại NEXT Edu'}
              className="py-0"
            />

            {isDemo && <p className="mt-3 text-sm text-muted-foreground">Hồ sơ demo phát triển; thông tin chuyên môn và hoạt động minh họa không phải xác nhận từ người thật.</p>}

            {(profile.creatorCredibility?.status === 'REVIEWED' || profile.creatorCredibility?.status === 'APPROVED') ? (
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                <ShieldCheck className="size-4" /> Đã duyệt quyền publish
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap justify-center gap-3 md:justify-start">
              <div className="rounded-xl border border-white/70 bg-white/60 px-4 py-3">
                <p className="inline-flex items-center gap-2 text-lg font-extrabold">
                  <BookOpen className="size-5 text-primary" />
                  {courseCount}
                </p>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Khóa học</p>
              </div>
              {!isDemo && <div className="rounded-xl border border-white/70 bg-white/60 px-4 py-3">
                <p className="inline-flex items-center gap-2 text-lg font-extrabold text-amber-600">
                  <Star className="size-5 fill-current" />
                  {averageRating.toFixed(1)}
                </p>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Đánh giá</p>
              </div>}
            </div>

            {profile.socialLinks && Object.values(profile.socialLinks).some(Boolean) ? (
              <div className="mt-5 flex flex-wrap justify-center gap-2 md:justify-start">
                {Object.entries(profile.socialLinks).map(([key, url]) => {
                  if (!url) return null;
                  return (
                    <a
                      key={key}
                      href={String(url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/70 px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary"
                    >
                      {socialIcons[key]} {socialLabels[key] || key}
                    </a>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {profile.bio ? (
        <section className="space-y-3">
          <h2 className="text-xl font-bold">Giới thiệu</h2>
          <div className="glass-panel rounded-2xl border-white/70 p-5">
            <p className="whitespace-pre-wrap text-sm font-medium leading-relaxed text-muted-foreground">{profile.bio}</p>
          </div>
        </section>
      ) : null}

      {(profile.creatorCredibility?.status === 'REVIEWED' || profile.creatorCredibility?.status === 'APPROVED') ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">Vì sao bạn có thể tham khảo Creator này?</h2>
            <p className="text-sm font-medium text-muted-foreground">Hồ sơ được duyệt để cấp quyền publish; thông tin chuyên môn do Creator tự khai. Các liên kết Creator cung cấp chưa được xác minh độc lập.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="glass-panel rounded-2xl border-white/70 p-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Chuyên môn <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-normal normal-case text-slate-500">Tự khai báo</span></p>
              <p className="mt-2 text-base font-semibold">{profile.creatorCredibility.expertise}</p>
              {profile.creatorCredibility.specialization ? <p className="mt-1 text-sm text-muted-foreground">{profile.creatorCredibility.specialization}</p> : null}
              {profile.creatorCredibility.experienceYears > 0 ? <p className="mt-3 text-sm text-muted-foreground">{profile.creatorCredibility.experienceYears} năm kinh nghiệm được khai báo</p> : null}
            </div>
            <div className="glass-panel rounded-2xl border-white/70 p-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Proof-of-work <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-normal normal-case text-slate-500">Liên kết tự cung cấp</span></p>
              <div className="mt-3 flex flex-wrap gap-2">
                {profile.creatorCredibility.proofOfWork.length > 0 ? profile.creatorCredibility.proofOfWork.map((proof) => (
                  <a key={`${proof.label}-${proof.url}`} href={proof.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-white/70 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-primary">
                    {proof.label}<ExternalLink className="size-3.5" />
                  </a>
                )) : <span className="text-sm text-muted-foreground">Creator chưa công khai liên kết proof-of-work.</span>}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="space-y-4" aria-labelledby="creator-contributions-title">
        <div>
          <h2 id="creator-contributions-title" className="text-xl font-bold">Đóng góp kiến thức public</h2>
          <p className="text-sm font-medium text-muted-foreground">Các version được công bố và gắn với tác giả trong hồ sơ này.</p>
        </div>
        {contributions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/70 bg-white/45 p-5 text-sm text-muted-foreground">Chưa có đóng góp kiến thức public.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {contributions.map((contribution) => (
              <article key={contribution.versionId} className="glass-panel rounded-2xl border-white/70 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Phiên bản {contribution.version}</p>
                    <h3 className="mt-1 font-bold">{contribution.title}</h3>
                  </div>
                  <Link href={withNestedReturnIntent(`/learning-packs/${encodeURIComponent(contribution.key)}?versionId=${encodeURIComponent(contribution.versionId)}`, creatorContext)} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                    Mở nội dung <ExternalLink className="size-3.5" />
                  </Link>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{contribution.publishedAt ? `Xuất bản ${new Date(contribution.publishedAt).toLocaleDateString('vi-VN')}` : 'Ngày xuất bản chưa có trong hồ sơ.'}</p>
                {contribution.metadata ? (
                  <div className="mt-4 space-y-2 border-t border-border/50 pt-3 text-sm">
                    <p><span className="font-semibold">Tác giả:</span> {contribution.metadata.author.displayName} <span className="text-xs text-muted-foreground">({contribution.metadata.author.kind === 'CREATOR' ? 'Creator' : 'NEXT Edu'})</span></p>
                    <p className="whitespace-pre-wrap text-muted-foreground"><span className="font-semibold text-foreground">Phạm vi đóng góp:</span> {contribution.metadata.scopeSummary || 'Chưa có tóm tắt phạm vi.'}</p>
                  </div>
                ) : (
                  <p className="mt-4 border-t border-border/50 pt-3 text-xs text-muted-foreground">Thông tin tác giả và quyền sử dụng chưa được xác minh cho version lưu trữ này.</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {activity.success && activity.data ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">Hoạt động Community công khai</h2>
            <p className="text-sm font-medium text-muted-foreground">Các thảo luận được Creator này chia sẻ công khai trên NEXT Edu.</p>
          </div>
          {activity.data.threads.length === 0 ? (
            <PublicState icon={UserCircle} title="Chưa có hoạt động công khai" description="Hoạt động Community mới sẽ xuất hiện ở đây khi Creator chia sẻ bài viết công khai." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {activity.data.threads.slice(0, 4).map((thread) => (
                <Link key={thread.id} href={`/community/threads/${thread.id}`} className="glass-panel rounded-2xl border-white/70 p-5 transition-colors hover:border-primary/40">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">{thread.kind === 'QUESTION' ? 'Câu hỏi' : 'Thảo luận'}</p>
                  <h3 className="mt-2 font-bold">{thread.title}</h3>
                  <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{thread.content}</p>
                  <p className="mt-3 text-xs font-semibold text-muted-foreground">{thread.replyCount} phản hồi · {new Date(thread.createdAt).toLocaleDateString('vi-VN')}</p>
                </Link>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <section className="space-y-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold">Khóa học nổi bật</h2>
            <p className="text-sm font-medium text-muted-foreground">Các chương trình đang được Creator này phụ trách.</p>
          </div>
          {courseCount > courses.length ? (
            <Button asChild variant="outline" className="rounded-xl bg-white/70">
              <Link href={`/courses?instructor=${profile.id}`}>
                Xem tất cả
                <ExternalLink className="ml-2 size-4" />
              </Link>
            </Button>
          ) : null}
        </div>

        {courses.length === 0 ? (
          <PublicState
            icon={BookOpen}
            title="Creator chưa có khóa học công khai"
            description="Các khóa học mới sẽ xuất hiện tại đây sau khi được xuất bản."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {courses.map((course) => (
              <PublicCourseCard key={course.id} course={course} returnTo={creatorContext} />
            ))}
          </div>
        )}
      </section>
    </PublicPageShell>
  );
}
