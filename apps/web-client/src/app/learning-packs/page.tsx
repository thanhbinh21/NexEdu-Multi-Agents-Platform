'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, BookOpen, Loader2, Target } from 'lucide-react';
import { getPublicGoalLearningPacksAction, type GoalLearningPackDto } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { normalizeReturnIntent, withNestedReturnIntent } from '@/lib/return-intent';

function coverageLabel(pack: GoalLearningPackDto): string {
  if (pack.coverage?.support === 'SUPPORTED_LIVE') return `Supported-live · ${pack.coverage.baseline}`;
  if (pack.coverage?.support === 'EXPLORATION') return `Khám phá · bản ${pack.version}`;
  return `Chưa có nhãn hỗ trợ · bản ${pack.version}`;
}

export default function LearningPacksPage() {
  const searchParams = useSearchParams();
  const origin = normalizeReturnIntent(searchParams.get('returnTo'));
  const [packs, setPacks] = useState<GoalLearningPackDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getPublicGoalLearningPacksAction().then((result) => {
      if (!active) return;
      if (result.success && result.data) setPacks(result.data);
      else setError(result.message || 'Không thể tải các gói kiến thức.');
    });
    return () => { active = false; };
  }, []);

  if (error) return <PackListState message={error} />;
  if (!packs) return <PackListState loading />;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href={origin || '/'} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"><ArrowLeft className="size-4" /> {origin ? 'Quay lại nhu cầu trước' : 'Trang chủ'}</Link>
        <header><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Học theo mục tiêu</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Gói kiến thức đã xuất bản</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Trạng thái hỗ trợ được lấy từ coverage do Course công bố cho đúng phiên bản. Publish tự nó không đưa một gói vào supported-live; các gói chưa có nhãn đó là nội dung khám phá với phạm vi riêng.</p></header>
        {packs.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Chưa có gói kiến thức được phát hành.</div> : <div className="grid gap-4 md:grid-cols-2">{packs.map((pack) => <Link key={`${pack.key}-${pack.version}`} href={withNestedReturnIntent(`/learning-packs/${encodeURIComponent(pack.key)}`, origin)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><div className="flex flex-wrap items-center justify-between gap-3"><span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary"><Target className="size-4" /> {pack.goalId}</span><span className="text-xs font-semibold text-slate-500">Bản {pack.version}</span></div><p className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{coverageLabel(pack)}</p><h2 className="mt-3 text-lg font-bold text-slate-900">{pack.title}</h2><p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{pack.description || 'Gói kiến thức cốt lõi cho mục tiêu này.'}</p><p className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500"><BookOpen className="size-3.5" /> {pack.units.length} phần học</p></Link>)}</div>}
      </div>
    </main>
  );
}

function PackListState({ loading, message }: { loading?: boolean; message?: string }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-center">{loading ? <div className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="size-5 animate-spin" /> Đang tải các gói kiến thức...</div> : <div><p className="text-sm font-semibold text-rose-700">{message}</p><Button asChild variant="outline" className="mt-4"><Link href="/learning-packs">Thử lại</Link></Button></div>}</div>;
}
