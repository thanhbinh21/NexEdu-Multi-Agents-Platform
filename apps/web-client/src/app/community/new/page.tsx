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
      <Link href="/community" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Quay lại cộng đồng</Link>
      <PublicPageHeader eyebrow="Cộng đồng" title="Bắt đầu một cuộc thảo luận" description="Câu hỏi và thảo luận là trao đổi tự nguyện giữa cộng đồng, không thay thế Hỏi đáp theo quyền lợi khóa học. Viết rõ bối cảnh và điều bạn muốn nhận phản hồi." />
      <CommunityComposer contextType={contextType} contextId={contextId} />
    </PublicPageShell>
  );
}
