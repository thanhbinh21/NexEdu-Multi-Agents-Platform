'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { listPublicCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CreatorLearningPathCards } from './creator-learning-path-cards';

export function CreatorLearningPathCatalog() {
  const [paths, setPaths] = useState<CreatorLearningPathPublicDto[]>([]);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void listPublicCreatorLearningPathsAction({ q: search || undefined, limit: 50 }).then((result) => {
      if (!active) return;
      if (!result.success || !result.data) setError(result.message || 'Chưa tải được lộ trình Creator.');
      else { setPaths(result.data); setError(null); }
      setLoading(false);
    }).catch(() => {
      if (active) { setError('Không thể kết nối để tải lộ trình Creator.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [search, attempt]);

  return (
    <main className="glass-page min-h-screen px-4 py-10 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-7">
        <header className="space-y-3"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Khám phá · Creator</p><h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Lộ trình từ người làm nghề</h1><p className="max-w-3xl text-muted-foreground">Lộ trình mới kết hợp Content của cùng Creator. Bạn có thể học theo thứ tự gợi ý hoặc mở bài bất kỳ; giá mua một lần chỉ tính Content trả phí chưa sở hữu. Lộ trình lịch sử vẫn giữ quyền truy cập cũ.</p></header>
        <form className="flex flex-col gap-2 sm:flex-row" role="search" onSubmit={(event) => { event.preventDefault(); setLoading(true); setSearch(query.trim()); setAttempt((value) => value + 1); }}>
          <label className="sr-only" htmlFor="creator-path-search">Tìm lộ trình Creator</label><Input id="creator-path-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo chủ đề hoặc mục tiêu" />
          <Button type="submit" variant="outline"><Search className="mr-2 size-4" aria-hidden="true" />Tìm kiếm</Button>
        </form>
        {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"><span>{error}</span><Button variant="outline" size="sm" onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}><RefreshCw className="mr-2 size-4" aria-hidden="true" />Thử lại</Button></div>}
        {loading ? <p role="status" aria-live="polite">Đang tải danh mục…</p> : paths.length === 0 ? <div className="rounded-xl border border-dashed bg-white/45 p-8 text-center"><h2 className="text-lg font-semibold">Chưa có lộ trình phù hợp</h2><p className="mt-2 text-sm text-muted-foreground">Lộ trình chỉ xuất hiện sau khi Creator gửi duyệt và xuất bản.</p></div> : (
          <section aria-label="Lộ trình Creator đã xuất bản" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <CreatorLearningPathCards paths={paths} />
          </section>
        )}
      </div>
    </main>
  );
}
