import Link from 'next/link';
import { ArrowLeft, MessageCircle, UserRound } from 'lucide-react';
import { getPublicCommunityUserAction } from '@/app/actions/community';
import { PublicPageShell, PublicState } from '@/components/shared/public-page';
import { UserAvatar } from '@/components/ui/user-avatar';
import { formatDateVi } from '@/lib/format';

export default async function PublicUserPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const result = await getPublicCommunityUserAction(userId);
  return (
    <PublicPageShell mainClassName="max-w-4xl space-y-6 py-10">
      <Link href="/community" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Quay lại Cộng đồng</Link>
      {!result.success || !result.data ? <PublicState icon={UserRound} variant={result.code === 404 ? 'empty' : 'error'} title={result.code === 404 ? 'Không tìm thấy hồ sơ công khai' : 'Hồ sơ công khai tạm thời chưa khả dụng'} description={result.code === 404 ? 'Hồ sơ này chưa có hoạt động Cộng đồng công khai hoặc không còn khả dụng.' : 'Không thể tải hồ sơ lúc này. Bạn có thể thử lại sau.'} action={result.code === 404 ? undefined : <Link href={`/users/${encodeURIComponent(userId)}`} className="font-semibold text-primary hover:underline">Thử lại</Link>} /> : (
        <>
          <section className="glass-panel flex flex-col gap-5 rounded-3xl border-white/70 p-6 sm:flex-row sm:items-center md:p-8">
            <UserAvatar src={result.data.profile.avatar} alt={`Ảnh đại diện của ${result.data.profile.name}`} size="xl" />
            <div><p className="text-xs font-bold uppercase tracking-wide text-primary">Hồ sơ công khai</p><h1 className="mt-1 text-3xl font-bold tracking-tight">{result.data.profile.name}</h1><p className="mt-1 text-sm font-semibold text-muted-foreground">{result.data.profile.role === 'CREATOR' ? 'Creator' : 'Học viên'}</p></div>
          </section>
          <section className="space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><MessageCircle className="size-5 text-primary" />Hoạt động Cộng đồng công khai</h2>{result.data.threads.length === 0 ? <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">Chưa có bài viết công khai.</p> : result.data.threads.map((thread) => <article key={thread.id} className="rounded-2xl border border-border/70 bg-white/65 p-5"><h3 className="font-bold"><Link href={`/community/threads/${thread.id}`} className="hover:text-primary">{thread.title}</Link></h3><p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{thread.content}</p><p className="mt-3 text-xs font-semibold text-muted-foreground">{thread.replyCount} phản hồi · {formatDateVi(thread.createdAt)}</p></article>)}</section>
        </>
      )}
    </PublicPageShell>
  );
}
