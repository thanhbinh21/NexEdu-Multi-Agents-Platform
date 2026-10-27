import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';

export default function NewCommunityThreadPage() {
  return (
    <PublicPageShell mainClassName="max-w-4xl space-y-6 py-10">
      <Link href="/community" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Quay lại cộng đồng</Link>
      <PublicPageHeader eyebrow="Lịch sử Community" title="Không nhận bài viết mới" description="Các cuộc thảo luận cũ vẫn được giữ để tham khảo. Để bắt đầu học nội dung mới, hãy khám phá lộ trình NexEdu." />
      <Button asChild className="rounded-xl font-semibold"><Link href="/roadmaps">Khám phá lộ trình</Link></Button>
    </PublicPageShell>
  );
}
