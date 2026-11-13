'use client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

import { useEffect, useRef, useState } from 'react';
import { Check, RefreshCw, RotateCcw, X } from 'lucide-react';
import type { CreatorLearningPathDocument } from '@lms/types';
import { listAdminCreatorLearningPathSubmissionsAction, reviewAdminCreatorLearningPathAction } from '@/app/actions/creator-learning-path';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

interface ReviewSubmission {
  id: string;
  pathId: string;
  submittedBy: string;
  draftRevision: number;
  fingerprint: string;
  revision: number;
  snapshot: CreatorLearningPathDocument;
  createdAt: string;
  path: { id: string; slug: string; creatorId: string; status: string; draftRevision: number };
}

function readSubmission(value: Record<string, unknown>): ReviewSubmission | null {
  if (typeof value.id !== 'string' || typeof value.pathId !== 'string' || typeof value.submittedBy !== 'string'
    || typeof value.fingerprint !== 'string' || !Number.isSafeInteger(value.revision)
    || !Number.isSafeInteger(value.draftRevision) || typeof value.snapshot !== 'object' || value.snapshot === null
    || typeof value.path !== 'object' || value.path === null) return null;
  return value as unknown as ReviewSubmission;
}

export function CreatorLearningPathReviewQueue({ embedded = false }: { embedded?: boolean } = {}) {
  const [items, setItems] = useState<ReviewSubmission[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(new Map<string, string>());

  useEffect(() => {
    let active = true;
    void listAdminCreatorLearningPathSubmissionsAction().then((result) => {
      if (!active) return;
      if (!result.success || !result.data) setError(safeCreatorActionError(result.code, 'Không tải được hàng đợi duyệt.'));
      else setItems(result.data.map(readSubmission).filter((item): item is ReviewSubmission => item !== null));
      setLoading(false);
    }).catch(() => {
      if (active) { setError('Không thể kết nối để tải hàng đợi duyệt.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [attempt]);

  async function review(item: ReviewSubmission, decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT') {
    const reason = (reasons[item.id] || '').trim();
    if (reason.length < 3) { setError('Nhập nhận xét ít nhất 3 ký tự trước khi lưu quyết định.'); return; }
    const requestKey = `${item.id}:${decision}:${reason}:${item.revision}:${item.fingerprint}`;
    const commandId = pending.current.get(requestKey) ?? crypto.randomUUID();
    pending.current.set(requestKey, commandId);
    setBusy(item.id);
    setError(null);
    setNotice(null);
    try {
      const result = await reviewAdminCreatorLearningPathAction(item.pathId, {
        commandId, submissionId: item.id, expectedRevision: item.revision,
        expectedFingerprint: item.fingerprint, decision, reason,
      });
      if (!result.success) { setError(safeCreatorActionError(result.code, 'Chưa lưu được quyết định. Có thể thử lại an toàn.')); return; }
      pending.current.delete(requestKey);
      setNotice('Đã ghi nhận quyết định và audit.');
      setLoading(true);
      setAttempt((value) => value + 1);
    } catch {
      setError('Không thể kết nối để lưu quyết định. Hãy thử lại; mã thao tác vẫn được giữ nguyên.');
    } finally {
      setBusy(null);
    }
  }

  const queueContent = (
    <>
      {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
      {notice && <p role="status" aria-live="polite" className="rounded-lg border border-emerald-700/20 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
      {loading ? <p role="status" aria-live="polite">Đang tải hồ sơ cần duyệt…</p> : items.length === 0 ? (
        <Card className="border-white/70 bg-white/65"><CardContent className="space-y-3 p-6"><h3 className="text-lg font-semibold">Không có hồ sơ đang chờ</h3><p className="text-sm text-muted-foreground">Hàng đợi lộ trình Creator đã được kiểm tra từ Course service.</p><Button variant="outline" onClick={() => { setError(null); setLoading(true); setAttempt((value) => value + 1); }}><RefreshCw className="mr-2 size-4" aria-hidden="true" />Kiểm tra lại</Button></CardContent></Card>
      ) : <section aria-label="Lộ trình chờ xét duyệt" className="space-y-4">
        {items.map((item) => (
          <Card key={item.id} className="border-white/70 bg-white/70 shadow-sm"><CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>{item.snapshot.title}</CardTitle><p className="mt-2 text-sm text-muted-foreground">Creator {item.submittedBy} · Revision nội dung {item.draftRevision} · Submission {item.revision}</p></div><code className="max-w-full break-all rounded bg-muted px-2 py-1 text-xs">SHA-256 {item.fingerprint}</code></div></CardHeader>
            <CardContent className="space-y-4">
              {item.snapshot.thumbnailUrl && <img src={item.snapshot.thumbnailUrl} alt={`Ảnh bìa lộ trình ${item.snapshot.title}`} className="aspect-[15/4] w-full rounded-xl border border-border/60 object-cover" />}
              <p className="text-sm">{item.snapshot.description || item.snapshot.goal}</p>
              <div className="grid gap-3 md:grid-cols-2">
                {item.snapshot.stages.map((stage, stageIndex) => <section key={stage.id} aria-label={`Chặng ${stageIndex + 1}`} className="rounded-lg border bg-white/70 p-4"><h4 className="font-semibold">{stageIndex + 1}. {stage.title}</h4>{stage.description && <p className="mt-1 text-sm text-muted-foreground">{stage.description}</p>}<ul className="mt-3 space-y-2">{stage.entries.map((entry) => <li key={entry.id} className="border-l-2 border-primary/25 pl-3 text-sm"><span className="font-medium">{entry.kind === 'COURSE' ? 'Course tham chiếu' : entry.kind === 'SYSTEM_ITEM' ? 'Item Roadmap' : entry.kind === 'CONTENT' ? 'Creator Content' : entry.title}</span><p className="mt-0.5 text-muted-foreground">{entry.context}</p>{entry.kind === 'EXTERNAL_FREE' && <a className="break-all text-primary underline" href={entry.url} target="_blank" rel="noreferrer">{entry.url}</a>}</li>)}</ul></section>)}
              </div>
              <label className="block space-y-1.5 text-sm font-medium">Nhận xét có ý nghĩa cho Creator
                <Textarea value={reasons[item.id] ?? ''} maxLength={2000} rows={3} onChange={(event) => setReasons((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Ghi lý do duyệt, yêu cầu chỉnh sửa hoặc từ chối…" />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy === item.id} onClick={() => review(item, 'APPROVE')}><Check className="mr-2 size-4" aria-hidden="true" />Duyệt</Button>
                <Button disabled={busy === item.id} variant="outline" onClick={() => review(item, 'REQUEST_CHANGES')}><RotateCcw className="mr-2 size-4" aria-hidden="true" />Yêu cầu chỉnh sửa</Button>
                <Button disabled={busy === item.id} variant="destructive" onClick={() => review(item, 'REJECT')}><X className="mr-2 size-4" aria-hidden="true" />Từ chối</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>}
    </>
  );

  const heading = (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Admin · Creator</p>
        {embedded
          ? <h2 className="text-xl font-bold tracking-tight">Duyệt lộ trình Creator</h2>
          : <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Duyệt lộ trình Creator</h1>}
        <p className="max-w-3xl text-sm text-muted-foreground">Xem snapshot và fingerprint đã gửi. Người gửi không thể tự duyệt; quyết định chỉ áp dụng cho đúng revision này.</p>
      </div>
      <Button variant="outline" onClick={() => { setError(null); setLoading(true); setAttempt((value) => value + 1); }}>
        <RefreshCw className="mr-2 size-4" aria-hidden="true" />Làm mới
      </Button>
    </header>
  );

  if (embedded) {
    return <section aria-label="Hàng đợi duyệt lộ trình Creator" className="space-y-5">{heading}{queueContent}</section>;
  }

  return (
    <main className="glass-page min-h-screen px-4 py-8 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {heading}
        {queueContent}
      </div>
    </main>
  );
}
