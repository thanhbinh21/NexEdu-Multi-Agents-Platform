'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createCommunityThreadAction } from '@/app/actions/community';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import { withReturnIntent } from '@/lib/return-intent';

const DRAFT_KEY = 'nexedu.community.thread-draft.v1';

type Draft = { title: string; content: string; kind: 'QUESTION' | 'DISCUSSION'; topicKey: string; tags: string; contextType?: 'COURSE' | 'NEWS'; contextId?: string };

const EMPTY_DRAFT: Draft = { title: '', content: '', kind: 'DISCUSSION', topicKey: '', tags: '' };

export function CommunityComposer({ contextType, contextId }: { contextType?: 'COURSE' | 'NEWS'; contextId?: string }) {
  const router = useRouter();
  const mounted = useHydrated();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const [draft, setDraft] = useState<Draft>({ ...EMPTY_DRAFT, contextType, contextId });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!mounted) return;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<Draft>;
      if ((saved.contextType || undefined) !== contextType || (saved.contextId || undefined) !== contextId) return;
      const timer = window.setTimeout(() => {
        setDraft({ ...EMPTY_DRAFT, contextType, contextId, ...saved });
        titleRef.current?.focus();
      }, 0);
      return () => window.clearTimeout(timer);
    } catch {
      sessionStorage.removeItem(DRAFT_KEY);
    }
  }, [contextId, contextType, mounted]);

  const updateDraft = (update: (current: Draft) => Draft) => {
    setDraft((current) => {
      const next = update(current);
      try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(next)); } catch { setError('Không thể giữ bản nháp trong trình duyệt này.'); }
      return next;
    });
  };

  const returnToComposer = () => {
    const query = new URLSearchParams();
    if (contextType) query.set('contextType', contextType);
    if (contextId) query.set('contextId', contextId);
    return `/community/new${query.size ? `?${query}` : ''}`;
  };

  const submit = async () => {
    const next = { ...draft, title: draft.title.trim(), content: draft.content.trim(), topicKey: draft.topicKey.trim(), tags: draft.tags.trim() };
    if (next.title.length < 8 || next.content.length < 20) {
      setError('Tiêu đề cần ít nhất 8 ký tự và nội dung cần ít nhất 20 ký tự.');
      return;
    }
    if (!isAuthenticated) {
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(next));
      } catch {
        setError('Không thể lưu bản nháp để tiếp tục đăng nhập. Hãy cho phép session storage rồi thử lại.');
        return;
      }
      router.push(withReturnIntent('/login', returnToComposer()));
      return;
    }
    setBusy(true);
    setError('');
    const result = await createCommunityThreadAction({
      title: next.title,
      content: next.content,
      kind: next.kind,
      topicKey: next.topicKey || undefined,
      tags: next.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      contextType: next.contextType,
      contextId: next.contextId,
    });
    setBusy(false);
    if (!result.success || !result.data) {
      setError(result.message || 'Không thể tạo bài viết. Vui lòng thử lại.');
      return;
    }
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* The post already succeeded. */ }
    router.push(`/community/threads/${result.data.id}`);
  };

  return (
    <Card className="glass-panel rounded-3xl border-white/70 shadow-sm">
      <CardContent className="space-y-5 p-6 md:p-8">
        {!mounted ? <p className="text-sm text-muted-foreground">Đang chuẩn bị trình soạn thảo...</p> : null}
        <div className="grid gap-5 md:grid-cols-[1fr_auto]">
          <label className="space-y-2 text-sm font-semibold">
            Tiêu đề
            <input ref={titleRef} value={draft.title} onChange={(event) => updateDraft((current) => ({ ...current, title: event.target.value }))} maxLength={200} placeholder="Bạn muốn hỏi hoặc chia sẻ điều gì?" className="h-11 w-full rounded-xl border border-border/70 bg-white/80 px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30" />
          </label>
          <label className="space-y-2 text-sm font-semibold">
            Loại bài viết
            <select value={draft.kind} onChange={(event) => updateDraft((current) => ({ ...current, kind: event.target.value as Draft['kind'] }))} className="h-11 w-full rounded-xl border border-border/70 bg-white/80 px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30 md:w-44">
              <option value="DISCUSSION">Thảo luận</option>
              <option value="QUESTION">Câu hỏi</option>
            </select>
          </label>
        </div>
        <label className="block space-y-2 text-sm font-semibold">
          Nội dung
          <textarea value={draft.content} onChange={(event) => updateDraft((current) => ({ ...current, content: event.target.value }))} maxLength={5000} placeholder="Thêm bối cảnh, điều bạn đã thử và điều bạn muốn nhận phản hồi." className="min-h-48 w-full resize-y rounded-xl border border-border/70 bg-white/80 p-3 text-sm font-normal leading-6 outline-none focus:ring-2 focus:ring-primary/30" />
        </label>
        <div className="grid gap-5 md:grid-cols-2">
          <label className="space-y-2 text-sm font-semibold">
            Chủ đề <span className="font-normal text-muted-foreground">(không bắt buộc)</span>
            <input value={draft.topicKey} onChange={(event) => updateDraft((current) => ({ ...current, topicKey: event.target.value }))} maxLength={80} placeholder="Ví dụ: TypeScript" className="h-11 w-full rounded-xl border border-border/70 bg-white/80 px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30" />
          </label>
          <label className="space-y-2 text-sm font-semibold">
            Tags <span className="font-normal text-muted-foreground">(tối đa 5, cách nhau bằng dấu phẩy)</span>
            <input value={draft.tags} onChange={(event) => updateDraft((current) => ({ ...current, tags: event.target.value }))} placeholder="react, frontend" className="h-11 w-full rounded-xl border border-border/70 bg-white/80 px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30" />
          </label>
        </div>
        {error ? <StatusMessage type="error" message={error} /> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-xs leading-5 text-muted-foreground">Bạn có thể viết trước khi đăng nhập. Nội dung sẽ được giữ trong phiên trình duyệt và chỉ gửi khi bạn chủ động bấm đăng.</p>
          <Button type="button" onClick={() => void submit()} disabled={busy || !mounted} className="rounded-xl font-semibold">
            {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}
            {isAuthenticated ? 'Đăng bài' : 'Tiếp tục đăng nhập'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
