import Link from 'next/link';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { ExternalLink, Facebook, Globe, Linkedin, Route, ShieldCheck, Twitter, UserCircle, Youtube } from 'lucide-react';
import { getInstructorBySlugAction } from '@/app/actions/instructor';
import { getPublicCommunityUserAction } from '@/app/actions/community';
import { listPublicCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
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
  const creatorContext = withNestedReturnIntent(`/creators/${encodeURIComponent(slug)}`, returnTo);
  const result = await getInstructorBySlugAction(slug);

  if (!result.success || !result.data) {
    if (result.code === 404) notFound();
    return (
      <PublicPageShell>
        <PublicState
          variant="error"
          title="Không tải được hồ sơ Creator"
          description="Dịch vụ hồ sơ đang gặp sự cố. Bạn có thể thử lại hoặc quay về danh sách Creator."
          action={<div className="flex gap-2"><Button asChild><Link href={`/creators/${slug}`}>Thử lại</Link></Button><Button asChild variant="outline"><Link href="/creators">Xem Creator</Link></Button></div>}
        />
      </PublicPageShell>
    );
  }

  const { profile, contributions = [] } = result.data;
  const isDemo = /demo phát triển/i.test(`${profile.bio ?? ''} ${profile.headline ?? ''}`);
  const [activity, pathsResult] = await Promise.all([
    getPublicCommunityUserAction(profile.instructorId),
    listPublicCreatorLearningPathsAction({ creatorId: profile.instructorId, limit: 6 }),
  ]);
  const paths = pathsResult.success ? (pathsResult.data ?? []).filter((path) => path.schemaVersion === 2) : null;
  const storedBio = profile.bio?.trim() ?? '';
  const approvedBio = profile.creatorCredibility?.bio?.trim() ?? '';
  const intro = storedBio.toLocaleLowerCase('vi') === 'dữ liệu development để trải nghiệm các khóa học mẫu.'
    ? approvedBio
    : storedBio || approvedBio;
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

  return (
    <PublicPageShell mainClassName="max-w-6xl space-y-10 py-10">
      {returnTo && <Link href={returnTo} className="inline-flex text-sm font-semibold text-primary hover:underline">Quay lại nội dung trước</Link>}
      <section className="glass-panel rounded-2xl border-white/70 p-6 md:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start">
          <div className="flex shrink-0 flex-col items-center gap-3 md:items-start">
            <div className="relative size-32 overflow-hidden rounded-full border-4 border-white bg-white shadow-sm md:size-40">
              {profile.avatar ? (
                <Image src={profile.avatar} alt={profile.displayName} fill sizes="(min-width: 768px) 160px, 128px" unoptimized className="object-cover" />
              ) : (
                <UserCircle className="size-full text-primary/30" />
              )}
            </div>
          </div>

          <div className="min-w-0 flex-1 text-center md:text-left">
            <PublicPageHeader
              eyebrow="Hồ sơ Creator"
              title={profile.displayName}
              description={profile.headline || 'Creator tại NEXEDU'}
              className="py-0"
            />

            {isDemo && <p className="mt-3 text-sm text-muted-foreground">Hồ sơ demo phát triển; thông tin chuyên môn và hoạt động minh họa không phải xác nhận từ người thật.</p>}

            {(profile.creatorCredibility?.status === 'REVIEWED' || profile.creatorCredibility?.status === 'APPROVED') ? (
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                <ShieldCheck className="size-4" /> Đã duyệt quyền publish
              </div>
            ) : null}

            {profile.socialLinks && Object.values(profile.socialLinks).some(Boolean) ? (
              <div className="mt-5 flex flex-wrap justify-center gap-2 md:justify-start">
                {Object.entries(profile.socialLinks).map(([key, url]) => {
                  if (!url || !isSafeExternalUrl(String(url))) return null;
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

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Giới thiệu</h2>
        <div className="glass-panel rounded-2xl border-white/70 p-5">
          {intro ? (
            <p className="whitespace-pre-wrap text-sm font-medium leading-relaxed text-muted-foreground">{intro}</p>
          ) : (
            <p className="text-sm text-muted-foreground">Creator chưa cập nhật giới thiệu.</p>
          )}
        </div>
      </section>

      {(profile.creatorCredibility?.status === 'REVIEWED' || profile.creatorCredibility?.status === 'APPROVED') ? (
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Chuyên môn và liên kết</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="glass-panel rounded-2xl border-white/70 p-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Chuyên môn</p>
              <p className="mt-2 text-base font-semibold">{profile.creatorCredibility.expertise}</p>
              {profile.creatorCredibility.specialization ? <p className="mt-1 text-sm text-muted-foreground">{profile.creatorCredibility.specialization}</p> : null}
              {profile.creatorCredibility.experienceYears > 0 ? <p className="mt-3 text-sm text-muted-foreground">{profile.creatorCredibility.experienceYears} năm kinh nghiệm</p> : null}
            </div>
            <div className="glass-panel rounded-2xl border-white/70 p-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Liên kết chuyên môn</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {profile.creatorCredibility.proofOfWork.filter((proof) => isSafeExternalUrl(proof.url)).length > 0 ? profile.creatorCredibility.proofOfWork.filter((proof) => isSafeExternalUrl(proof.url)).map((proof) => (
                  <a key={`${proof.label}-${proof.url}`} href={proof.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-white/70 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-primary">
                    {proof.label}<ExternalLink className="size-3.5" />
                  </a>
                )) : <span className="text-sm text-muted-foreground">Creator chưa công khai liên kết chuyên môn.</span>}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="space-y-5" aria-labelledby="creator-featured-paths-title">
        <div>
          <h2 id="creator-featured-paths-title" className="text-xl font-bold">Lộ trình nổi bật</h2>
          <p className="text-sm font-medium text-muted-foreground">Các lộ trình Creator mới được công bố.</p>
        </div>
        {paths === null ? (
          <PublicState
            variant="error"
            icon={Route}
            title="Chưa tải được lộ trình Creator"
            description="Hồ sơ vẫn dùng được. Bạn có thể thử tải lại danh sách lộ trình."
            action={<Button asChild variant="outline"><Link href={`/creators/${encodeURIComponent(slug)}`}>Thử tải lại</Link></Button>}
          />
        ) : paths.length === 0 ? (
          <PublicState icon={Route} title="Chưa có lộ trình nổi bật" description="Lộ trình đã công bố của Creator sẽ xuất hiện tại đây." />
        ) : (
          <>
            <div className="grid min-w-0 gap-5 md:grid-cols-2 xl:grid-cols-3">
              <CreatorLearningPathCards paths={paths} headingLevel={3} />
            </div>
            <div className="flex justify-center">
              <Link href={`/creator-paths?creatorId=${encodeURIComponent(profile.instructorId)}`} className="inline-flex min-h-10 items-center rounded-xl border border-white/80 bg-white/75 px-4 text-sm font-semibold text-primary shadow-sm transition-colors hover:bg-white">
                Xem thêm lộ trình <ExternalLink className="ml-2 size-4" aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
      </section>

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
                    <p><span className="font-semibold">Tác giả:</span> {contribution.metadata.author.displayName} <span className="text-xs text-muted-foreground">({contribution.metadata.author.kind === 'CREATOR' ? 'Creator' : 'NEXEDU'})</span></p>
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
                  <p className="mt-3 text-xs font-semibold text-muted-foreground">{thread.replyCount} phản hồi · {new Date(thread.createdAt).toLocaleDateString('vi-VN')}</p>
                </Link>
              ))}
            </div>
          )}
        </section>
      ) : null}

    </PublicPageShell>
  );
}
