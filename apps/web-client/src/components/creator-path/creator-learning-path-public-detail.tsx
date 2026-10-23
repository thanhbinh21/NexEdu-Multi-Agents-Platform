'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Clock3, ExternalLink, LockKeyhole, RefreshCw } from 'lucide-react';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { getPublicCreatorLearningPathAction } from '@/app/actions/creator-learning-path';
import { Button } from '@/components/ui/button';

function formatPrice(price: number | null, access: string): string {
  if (access === 'FREE') return 'Miễn phí';
  if (access === 'PAID' && price !== null) return `${price.toLocaleString('vi-VN')}đ · theo giá hiện tại`;
  if (access === 'EXTERNAL') return 'Tài liệu ngoài miễn phí';
  return 'Quyền truy cập được kiểm tra tại Course';
}

export function CreatorLearningPathPublicDetail({ slug }: { slug: string }) {
  const [path, setPath] = useState<CreatorLearningPathPublicDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void getPublicCreatorLearningPathAction(slug).then((result) => {
      if (!active) return;
      if (!result.success || !result.data) setError(result.message || 'Chưa tải được lộ trình.');
      else { setPath(result.data); setError(null); }
      setLoading(false);
    }).catch(() => {
      if (active) { setError('Không thể kết nối để tải lộ trình.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [slug, attempt]);

  return (
    <main className="glass-page min-h-screen px-4 py-8 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <Button asChild variant="ghost" size="sm"><Link href="/courses"><ArrowLeft className="mr-2 size-4" aria-hidden="true" />Nội dung Creator</Link></Button>
        {loading ? <p role="status" aria-live="polite">Đang tải snapshot đã xuất bản…</p> : error || !path ? (
          <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-white/65 p-6"><h1 className="text-xl font-semibold">Chưa tải được lộ trình</h1><p className="text-sm text-muted-foreground">{error || 'Lộ trình này không còn công khai.'}</p><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}><RefreshCw className="mr-2 size-4" aria-hidden="true" />Thử lại</Button><Button asChild variant="ghost"><Link href="/courses">Quay lại Nội dung Creator</Link></Button></div></div>
        ) : <>
          <header className="space-y-3"><span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Lộ trình của Creator</span><h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{path.title}</h1><p className="max-w-3xl text-muted-foreground">{path.description}</p><p className="text-sm text-muted-foreground">{path.creatorName ? `Tác giả: ${path.creatorName}` : 'Tác giả Creator'}{path.targetAudience ? ` · Dành cho ${path.targetAudience}` : ''}</p></header>
          <section aria-labelledby="path-goal" className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl border border-white/70 bg-white/60 p-5"><h2 id="path-goal" className="font-semibold">Mục tiêu</h2><p className="mt-2 text-sm text-muted-foreground">{path.goal || 'Tác giả chưa thêm mục tiêu mô tả.'}</p></div><div className="rounded-xl border border-white/70 bg-white/60 p-5"><h2 className="font-semibold">Đầu vào và thời lượng</h2><p className="mt-2 text-sm text-muted-foreground">{path.prerequisites.length ? path.prerequisites.join(' · ') : 'Không yêu cầu kiến thức đầu vào cụ thể.'}</p><p className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground"><Clock3 className="size-4" aria-hidden="true" />{path.estimatedHours === null ? 'Thời lượng chưa ước lượng' : `Ước lượng ${path.estimatedHours} giờ`}</p></div></section>
          <section aria-labelledby="path-stages" className="space-y-4"><h2 id="path-stages" className="text-2xl font-bold">Các chặng gợi ý</h2><p className="text-sm text-muted-foreground">Chọn nội dung bất kỳ. Lộ trình không tạo đơn hàng, enrollment hay tiến độ riêng.</p>
            {path.stages.map((stage, index) => <section key={stage.id} aria-labelledby={`stage-${stage.id}`} className="rounded-xl border border-white/70 bg-white/65 p-5 shadow-sm sm:p-6"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 font-bold text-primary" aria-hidden="true">{index + 1}</span><div><h3 id={`stage-${stage.id}`} className="text-lg font-semibold">{stage.title}</h3>{stage.description && <p className="mt-1 text-sm text-muted-foreground">{stage.description}</p>}</div></div>
              <ul className="mt-4 space-y-3">{stage.entries.map((entry) => <li key={entry.id} className="flex flex-col gap-3 rounded-lg border bg-white/75 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="font-medium">{entry.title}</p><p className="mt-1 text-sm text-muted-foreground">{entry.context}</p><p className="mt-2 text-xs text-muted-foreground">{formatPrice(entry.price, entry.access)}</p>{entry.reason && <p className="mt-1 text-xs text-amber-800">{entry.reason}</p>}</div>
                  {entry.availability === 'UNAVAILABLE' || !entry.href ? <span className="inline-flex items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4" aria-hidden="true" />Hiện chưa khả dụng</span> : entry.access === 'EXTERNAL' ? <a className="inline-flex shrink-0 items-center justify-center rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={entry.href} target="_blank" rel="noreferrer">Mở tài liệu <ExternalLink className="ml-2 size-4" aria-hidden="true" /></a> : <Button asChild variant="outline" className="shrink-0"><Link href={entry.href}>Mở nội dung <ExternalLink className="ml-2 size-4" aria-hidden="true" /></Link></Button>}
                </li>)}</ul>
            </section>)}
          </section>
          <p className="text-xs text-muted-foreground">Giá và khả năng truy cập của Course được cập nhật tại hệ thống Course. Mua hoặc đăng ký, nếu có, đi theo luồng hiện có của Course.</p>
        </>}
      </div>
    </main>
  );
}
