'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Lock, MessageSquare, Send } from 'lucide-react';
import { createCommunityReplyAction, type CommunityThread } from '@/app/actions/community';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import { withNestedReturnIntent, withReturnIntent } from '@/lib/return-intent';
import { communityTopicLabel, isDemoThread } from '@/lib/community-labels';

const REPLY_DRAFT_KEY = 'nexedu.community.reply-draft.v1';

export function CommunityThreadView({ thread, topicLabel, learningBridge, returnTo }: { thread: CommunityThread; topicLabel?: string | null; learningBridge?: ReactNode; returnTo?: string | null }) {
  const router = useRouter();
  const mounted = useHydrated();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const canReply = mounted && isAuthenticated;
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!mounted) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(REPLY_DRAFT_KEY) || 'null') as { threadId?: string; content?: string } | null;
      if (saved?.threadId === thread.id && saved.content) {
        const timer = window.setTimeout(() => setReply(saved.content || ''), 0);
        return () => window.clearTimeout(timer);
      }
    } catch {
      try { sessionStorage.removeItem(REPLY_DRAFT_KEY); } catch { /* Keep the in-memory reply when storage is blocked. */ }
    }
  }, [mounted, thread.id]);

  const submitReply = async () => {
    const content = reply.trim();
    if (content.length < 3) {
      setError('Phản hồi cần ít nhất 3 ký tự.');
      return;
    }
    if (!isAuthenticated) {
      try {
        sessionStorage.setItem(REPLY_DRAFT_KEY, JSON.stringify({ threadId: thread.id, content }));
      } catch {
        setError('Không thể lưu bản nháp để tiếp tục đăng nhập. Hãy cho phép session storage rồi thử lại.');
        return;
      }
      router.push(withReturnIntent('/login', withNestedReturnIntent(`/community/threads/${encodeURIComponent(thread.id)}?reply=1`, returnTo)));
      return;
    }
    setBusy(true);
    setError('');
    const result = await createCommunityReplyAction(thread.id, content);
    setBusy(false);
    if (!result.success) {
      setError(result.message || 'Không thể gửi phản hồi.');
      return;
    }
    try { sessionStorage.removeItem(REPLY_DRAFT_KEY); } catch { /* The reply already succeeded. */ }
    router.refresh();
    setReply('');
  };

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
        {thread.replies.length === 0 ? <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">Chưa có phản hồi. Hãy mở lời đầu tiên.</p> : thread.replies.map((item) => <article key={item.id} className="rounded-2xl border border-border/70 bg-white/65 p-5"><p className="whitespace-pre-wrap text-sm leading-6">{item.content}</p><p className="mt-4 text-xs font-semibold text-muted-foreground"><Link href={item.author.profilePath} className="text-primary hover:underline">{item.author.name}</Link> · <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('vi-VN')}</time></p></article>)}
      </section>

      {thread.isLocked ? <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800">Thread đã khóa nên không nhận phản hồi mới.</p> : (
        <Card className="rounded-2xl border-primary/20 bg-primary/[0.03]">
          <CardContent className="space-y-3 p-5">
            <label htmlFor="community-reply" className="text-sm font-bold">Viết phản hồi</label>
            <textarea id="community-reply" value={reply} onChange={(event) => { const content = event.target.value; setReply(content); try { sessionStorage.setItem(REPLY_DRAFT_KEY, JSON.stringify({ threadId: thread.id, content })); } catch { setError('Không thể giữ bản nháp trong trình duyệt này.'); } }} maxLength={5000} placeholder="Chia sẻ câu trả lời hoặc góc nhìn của bạn" className="min-h-28 w-full rounded-xl border border-border/70 bg-white px-3 py-2 text-sm leading-6 outline-none focus:ring-2 focus:ring-primary/30" />
            {error ? <StatusMessage type="error" message={error} /> : null}
            <div className="flex justify-end"><Button type="button" onClick={() => void submitReply()} disabled={busy || !mounted} className="rounded-xl font-semibold">{busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}{canReply ? 'Gửi phản hồi' : 'Đăng nhập để phản hồi'}</Button></div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
