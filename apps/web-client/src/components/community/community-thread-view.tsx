import Link from 'next/link';
import type { ReactNode } from 'react';
import { Lock, MessageSquare } from 'lucide-react';
import type { CommunityThread } from '@/app/actions/community';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { communityTopicLabel, isDemoThread } from '@/lib/community-labels';

export function CommunityThreadView({ thread, topicLabel, learningBridge }: { thread: CommunityThread; topicLabel?: string | null; learningBridge?: ReactNode; returnTo?: string | null }) {
  return (
    <div className="space-y-5">
      <Card className="glass-panel rounded-3xl border-white/70">
        <CardHeader className="space-y-3 p-6 md:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary">{thread.kind === 'QUESTION' ? 'Câu hỏi' : 'Thảo luận'}</span>
            {thread.topicKey ? <span>{topicLabel || communityTopicLabel(thread.topicKey)}</span> : null}
            {isDemoThread(thread) ? <span>Dữ liệu demo phát triển; không phải xác nhận từ người học thật.</span> : null}
            {thread.isLocked ? <span className="inline-flex items-center gap-1 text-amber-700"><Lock className="size-3.5" />Đã khóa</span> : null}
          </div>
          <CardTitle className="text-2xl leading-tight md:text-3xl">{thread.title}</CardTitle>
          <p className="text-sm font-semibold text-muted-foreground">Bởi <Link href={thread.author.profilePath} className="text-primary hover:underline">{thread.author.name}</Link> · <time dateTime={thread.createdAt}>{new Date(thread.createdAt).toLocaleString('vi-VN')}</time></p>
        </CardHeader>
        <CardContent className="space-y-5 px-6 pb-8 md:px-8">
          <p className="whitespace-pre-wrap text-sm leading-7 text-foreground/90">{thread.content}</p>
          {thread.tags.length > 0 ? <div className="flex flex-wrap gap-1.5">{thread.tags.map((tag) => <span key={tag} className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">#{tag}</span>)}</div> : null}
        </CardContent>
      </Card>

      {learningBridge}

      <section aria-label="Phản hồi" className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold"><MessageSquare className="size-5 text-primary" />{thread.replies.length} phản hồi</h2>
        {thread.replies.length === 0 ? <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">Chưa có phản hồi. NexEdu đã dừng nhận phản hồi mới trên Community.</p> : thread.replies.map((item) => <article key={item.id} className="rounded-2xl border border-border/70 bg-white/65 p-5"><p className="whitespace-pre-wrap text-sm leading-6">{item.content}</p><p className="mt-4 text-xs font-semibold text-muted-foreground"><Link href={item.author.profilePath} className="text-primary hover:underline">{item.author.name}</Link> · <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('vi-VN')}</time></p></article>)}
      </section>

      <p className={thread.isLocked
        ? 'rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800'
        : 'rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground'}>
        {thread.isLocked ? 'Thread đã khóa nên không nhận phản hồi mới.' : 'Phản hồi Community mới đã ngừng. Các phản hồi hiện có vẫn được giữ để tham khảo.'}
      </p>
    </div>
  );
}
