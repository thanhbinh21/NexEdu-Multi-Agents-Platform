import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { CommunityComposer } from '@/components/community/community-composer';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';

export default async function NewCommunityThreadPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const contextType = params.contextType === 'COURSE' || params.contextType === 'NEWS' ? params.contextType : undefined;
  const contextId = params.contextId;
  return (
    <PublicPageShell mainClassName="max-w-4xl space-y-6 py-10">
      <Link href="/community" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Quay lại Community</Link>
      <PublicPageHeader eyebrow="Community composer" title="Bắt đầu một cuộc thảo luận" description="Viết rõ bối cảnh, mục tiêu hoặc câu hỏi. Nội dung plain text giúp mọi người đọc nhanh và phản hồi đúng trọng tâm." />
      <CommunityComposer contextType={contextType} contextId={contextId} />
    </PublicPageShell>
  );
}
