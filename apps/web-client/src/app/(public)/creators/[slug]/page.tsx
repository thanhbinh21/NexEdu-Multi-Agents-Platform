import Link from 'next/link';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, Facebook, Globe, GraduationCap, Linkedin, Route, ShieldCheck, Twitter, UserCircle, Youtube } from 'lucide-react';
import { getInstructorBySlugAction } from '@/app/actions/instructor';
import { listPublicCreatorLearningPathCardsAction } from '@/app/actions/creator-learning-path';
import { getPublicCommunityUserAction } from '@/app/actions/community';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
import { UserAvatar } from '@/components/ui/user-avatar';
import { Button } from '@/components/ui/button';
import { normalizeReturnIntent } from '@/lib/return-intent';
import { formatDateVi } from '@/lib/format';
import { resolveCreatorPathAssetUrl } from '@/lib/creator/creator-path-asset-url';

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
  const result = await getInstructorBySlugAction(slug);

  if (!result.success || !result.data) {
    if (result.code === 404) notFound();
    return (
      <PublicPageShell publicPresentation="discovery">
        <PublicState
          variant="error"
          title="Không tải được hồ sơ Creator"
          description="Dịch vụ hồ sơ đang gặp sự cố. Bạn có thể thử lại hoặc quay về danh sách Creator."
          action={<div className="flex gap-2"><Button asChild><Link href={`/creators/${slug}`}>Thử lại</Link></Button><Button asChild variant="outline"><Link href="/creators">Xem Creator</Link></Button></div>}
        />
      </PublicPageShell>
    );
  }

  const { profile } = result.data;
  const isDemo = /demo phát triển/i.test(`${profile.bio ?? ''} ${profile.headline ?? ''}`);
  const [activity, publicPathsResult] = await Promise.all([
    getPublicCommunityUserAction(profile.instructorId),
    listPublicCreatorLearningPathCardsAction({
      creatorId: profile.instructorId,
      page: 1,
      limit: 3,
      sortBy: 'newest',
    }),
  ]);
  const publicPathPage = publicPathsResult.success
    && publicPathsResult.data
    && Array.isArray(publicPathsResult.data.items)
    && Number.isSafeInteger(publicPathsResult.data.total)
    && publicPathsResult.data.total >= 0
    ? publicPathsResult.data
    : null;
  const storedBio = profile.bio?.trim() ?? '';
  const approvedBio = profile.creatorCredibility?.bio?.trim() ?? '';
  const intro = storedBio.toLocaleLowerCase('vi') === 'dữ liệu development để trải nghiệm các khóa học mẫu.'
    ? approvedBio
    : storedBio || approvedBio;
  const isApprovedCreator = profile.creatorCredibility?.status === 'REVIEWED'
    || profile.creatorCredibility?.status === 'APPROVED';
  const approvedCredibility = isApprovedCreator ? profile.creatorCredibility : null;
  const isSafeExternalUrl = (value: string) => {
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  };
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
  const safeSocialLinks = Object.entries(profile.socialLinks ?? {})
    .filter(([, url]) => isSafeExternalUrl(url));
  const safeProofOfWork = approvedCredibility?.proofOfWork.filter((proof) => isSafeExternalUrl(proof.url)) ?? [];
  const hasPublicLinks = safeSocialLinks.length > 0 || safeProofOfWork.length > 0;

  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-8 py-8 md:py-10">
      <Link href={returnTo ?? '/creators'} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {returnTo ? 'Quay lại nội dung trước' : 'Danh sách Creator'}
      </Link>
      <section aria-labelledby="creator-profile-title" className="relative isolate overflow-hidden rounded-3xl border border-primary/10 bg-gradient-to-br from-primary/[0.06] via-white to-sky-50/80 p-5 shadow-sm sm:p-7 lg:p-8">
        <div className="relative grid items-center gap-6 md:grid-cols-[9rem_minmax(0,1fr)] xl:grid-cols-[9rem_minmax(0,1fr)_minmax(12rem,0.55fr)]">
          <div className="mx-auto flex shrink-0 flex-col items-center gap-3 md:mx-0">
            <div className="relative size-32 overflow-hidden rounded-full border-4 border-white bg-white shadow-sm md:size-36">
              <UserAvatar src={resolveCreatorPathAssetUrl(profile.avatar)} alt={profile.displayName} className="size-full border-0" />
            </div>
          </div>

          <div className="min-w-0 text-center md:text-left">
            <PublicPageHeader
              eyebrow="HỒ SƠ CREATOR"
              title={<span id="creator-profile-title">{profile.displayName}</span>}
              description={profile.headline || 'Creator tại NEXEDU'}
              className="py-0"
            />

            {isDemo && <p className="mt-3 text-sm text-muted-foreground">Hồ sơ demo phát triển; thông tin chuyên môn và hoạt động minh họa không phải xác nhận từ người thật.</p>}

            {approvedCredibility ? (
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1.5 text-xs font-bold text-emerald-800">
                <ShieldCheck className="size-4" aria-hidden="true" /> Đã duyệt quyền đóng góp nội dung
              </div>
            ) : null}

            {publicPathPage ? (
              <dl aria-label="Số liệu hồ sơ Creator" className="mt-5 flex justify-center md:justify-start">
                <div className="inline-flex items-center gap-3 rounded-full border border-primary/15 bg-white/85 px-4 py-2 shadow-sm">
                  <Route className="size-5 text-primary" aria-hidden="true" />
                  <dt className="sr-only">Lộ trình công khai</dt>
                  <dd className="text-left">
                    <span className="block text-lg font-bold leading-5 tabular-nums text-foreground">{publicPathPage.total.toLocaleString('vi-VN')}</span>
                    <span className="block text-xs font-medium text-muted-foreground">Lộ trình công khai</span>
                  </dd>
                </div>
              </dl>
            ) : null}
          </div>

          <div className="relative hidden w-full justify-self-end xl:block">
            <Image
              src="/illustrations/creator-education.png"
              alt=""
              width={1536}
              height={1024}
              sizes="(max-width: 1280px) 30vw, 320px"
              preload
              className="h-auto w-full max-w-[20rem] object-contain"
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="creator-introduction-title" className="grid gap-4 rounded-2xl border border-border/70 bg-background/85 p-5 shadow-sm md:grid-cols-[minmax(11rem,0.55fr)_minmax(0,1.45fr)] md:items-start md:p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true"><UserCircle className="size-5" /></span>
          <h2 id="creator-introduction-title" className="text-xl font-bold">Giới thiệu</h2>
        </div>
        <div className="min-w-0">
          {intro ? (
            <p className="whitespace-pre-wrap text-sm font-medium leading-relaxed text-muted-foreground">{intro}</p>
          ) : (
            <p className="text-sm text-muted-foreground">Creator chưa cập nhật giới thiệu.</p>
          )}
        </div>
      </section>

      {(approvedCredibility || hasPublicLinks) ? (
        <section aria-labelledby="creator-expertise-title" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {approvedCredibility ? (
              <article className="rounded-2xl border border-border/70 bg-background/85 p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true"><GraduationCap className="size-5" /></span>
                  <h2 id="creator-expertise-title" className="text-lg font-bold">Chuyên môn</h2>
                </div>
                <p className="mt-4 text-base font-semibold text-foreground">{approvedCredibility.expertise || 'Creator chưa công khai mô tả chuyên môn.'}</p>
                {approvedCredibility.specialization ? <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{approvedCredibility.specialization}</p> : null}
                {approvedCredibility.experienceYears > 0 ? <p className="mt-3 inline-flex rounded-full bg-primary/5 px-3 py-1 text-sm font-medium text-primary">{approvedCredibility.experienceYears} năm kinh nghiệm</p> : null}
              </article>
            ) : null}
            <article className="rounded-2xl border border-border/70 bg-background/85 p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true"><Globe className="size-5" /></span>
                <h2 id={approvedCredibility ? undefined : 'creator-expertise-title'} className="text-lg font-bold">Liên kết chuyên môn</h2>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {safeSocialLinks.map(([key, url]) => (
                  <a key={`${key}-${url}`} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border/70 bg-white/80 px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                    {socialIcons[key] ?? <Globe className="size-4" aria-hidden="true" />}
                    {socialLabels[key] || key}
                    <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </a>
                ))}
                {safeProofOfWork.map((proof) => (
                  <a key={`${proof.label}-${proof.url}`} href={proof.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border/70 bg-white/80 px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                    {proof.label}<ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </a>
                ))}
                {!hasPublicLinks ? <span className="text-sm text-muted-foreground">Creator chưa công khai liên kết chuyên môn.</span> : null}
              </div>
            </article>
          </div>
        </section>
      ) : null}

      <section id="creator-featured-paths" aria-labelledby="creator-featured-paths-title" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true"><Route className="size-5" /></span>
              <h2 id="creator-featured-paths-title" className="text-xl font-bold sm:text-2xl">Lộ trình nổi bật</h2>
            </div>
            {publicPathPage ? <p className="mt-2 text-sm text-muted-foreground">{publicPathPage.total.toLocaleString('vi-VN')} lộ trình đang được công khai.</p> : null}
          </div>
          {publicPathPage && publicPathPage.total > 0 ? (
            <Link href={`/creator-paths?creatorId=${encodeURIComponent(profile.instructorId)}`} className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg px-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:self-auto">
              Xem tất cả lộ trình <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : null}
        </div>

        {publicPathPage ? publicPathPage.items.length > 0 ? (
          <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <CreatorLearningPathCards paths={publicPathPage.items} headingLevel={3} viewMode="grid" />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border/70 bg-background/70 px-5 py-4">
            <p className="font-semibold text-foreground">Chưa có lộ trình công khai</p>
            <p className="mt-1 text-sm text-muted-foreground">Lộ trình sẽ xuất hiện ở đây sau khi được Creator xuất bản.</p>
          </div>
        ) : (
          <PublicState
            variant="error"
            icon={BookOpen}
            title="Chưa tải được lộ trình công khai"
            description="Bạn có thể thử lại để xem những lộ trình Creator đã xuất bản."
            action={<Button asChild variant="outline"><Link href={`/creators/${encodeURIComponent(slug)}`}>Thử lại</Link></Button>}
          />
        )}
      </section>

      {activity.success && activity.data ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">Hoạt động Community công khai</h2>
            <p className="text-sm font-medium text-muted-foreground">Các thảo luận được Creator này chia sẻ công khai trên NEXEDU.</p>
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
                  <p className="mt-3 text-xs font-semibold text-muted-foreground">{thread.replyCount} phản hồi · {formatDateVi(thread.createdAt)}</p>
                </Link>
              ))}
            </div>
          )}
        </section>
      ) : null}

    </PublicPageShell>
  );
}
