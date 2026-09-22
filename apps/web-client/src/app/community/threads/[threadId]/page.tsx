import Link from 'next/link';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import { getCommunityThreadAction } from '@/app/actions/community';
import { CommunityThreadView } from '@/components/community/community-thread-view';
import { PublicPageShell, PublicState } from '@/components/shared/public-page';

export default async function CommunityThreadPage({ params }: { params: Promise<{ threadId: string }> }) {
  const { threadId } = await params;
  const result = await getCommunityThreadAction(threadId);
  return (
    <PublicPageShell mainClassName="max-w-4xl space-y-6 py-10">
      <Link href="/community" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Quay lại Community</Link>
      {!result.success || !result.data ? (
        <PublicState icon={MessageCircle} variant={result.code === 404 ? 'empty' : 'error'} title={result.code === 404 ? 'Không tìm thấy thread' : 'Community tạm thời chưa khả dụng'} description={result.code === 404 ? 'Thread có thể đã bị ẩn hoặc không còn khả dụng.' : 'Không thể tải thread lúc này. Bạn có thể thử lại mà không mất vị trí đang xem.'} action={<Link href={result.code === 404 ? '/community' : `/community/threads/${encodeURIComponent(threadId)}`} className="font-semibold text-primary hover:underline">{result.code === 404 ? 'Xem Community' : 'Thử lại'}</Link>} />
      ) : <CommunityThreadView thread={result.data} />}
    </PublicPageShell>
  );
}
