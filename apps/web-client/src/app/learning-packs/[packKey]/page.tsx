'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, BookOpen, Clock3, Lock, Loader2, Target } from 'lucide-react';
import { getGoalLearningPackAction, getPublicGoalLearningPackAction, type GoalLearningPackDto } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';

export default function LearningPackPage() {
  const params = useParams<{ packKey: string }>();
  const packKey = String(params.packKey || '');
  const [pack, setPack] = useState<GoalLearningPackDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setPack(null);
    setError(null);
    void (async () => {
      try {
        const authenticated = await getGoalLearningPackAction(packKey);
        if (!active) return;
        if (authenticated.success && authenticated.data) {
          setPack(authenticated.data);
          return;
        }
        if (authenticated.code !== 401 && authenticated.code !== 403) {
          setError(authenticated.message || 'Không thể tải gói kiến thức.');
          return;
        }
        const publicResult = await getPublicGoalLearningPackAction(packKey);
        if (!active) return;
        if (publicResult.success && publicResult.data) setPack(publicResult.data);
        else setError(publicResult.message || 'Không thể tải gói kiến thức.');
      } catch {
        if (active) setError('Dịch vụ gói kiến thức hiện không khả dụng.');
      }
    })();
    return () => { active = false; };
  }, [packKey, retryKey]);

  if (error) return <PackState message={error} onRetry={() => setRetryKey((value) => value + 1)} />;
  if (!pack) return <PackState loading />;

  const outcomeLabels = pack.outcomes?.map((outcome) => outcome.label).filter(Boolean) ?? [];
  const displayedClaims = outcomeLabels.length > 0 ? outcomeLabels : pack.units.map((unit) => unit.summary).filter(Boolean);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href="/learning-packs" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"><ArrowLeft className="size-4" /> Gói kiến thức</Link>
        <header className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary"><Target className="size-4" /> Phần học theo mục tiêu</div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{pack.title}</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">{pack.description || 'Một gói kiến thức tập trung vào những phần cần cho mục tiêu hiện tại.'}</p>
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Sau khi học, bạn sẽ làm được</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{displayedClaims.map((claim) => <li key={claim}>{claim}</li>)}</ul></div>
            <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Nên biết trước</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{pack.prerequisites.length ? pack.prerequisites.map((item) => <li key={item}>{item}</li>) : <li>Không yêu cầu thêm.</li>}</ul></div>
          </div>
        </header>
        <section aria-labelledby="learning-units-title" className="space-y-3">
          <div className="flex items-center gap-2"><BookOpen className="size-5 text-primary" /><h2 id="learning-units-title" className="text-xl font-bold text-slate-900">Các phần kiến thức</h2></div>
          {pack.units.map((unit) => {
            const access = unit.courseId
              ? (unit.access ?? 'ENROLLMENT_REQUIRED')
              : 'AVAILABLE';
            const isGated = access !== 'AVAILABLE';
            if (isGated) {
              return (
                <div key={unit.id} className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm opacity-80">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-primary">Phần {unit.order + 1}</p>
                      <h3 className="mt-1 text-lg font-bold text-slate-900">{unit.title}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-700">
                        <Lock className="size-3" /> {access === 'UNAVAILABLE' ? 'Quyền truy cập đang gián đoạn' : 'Cần ghi danh đúng phiên bản'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600"><Clock3 className="size-3.5" /> {unit.estimatedMinutes} phút</span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{unit.summary}</p>
                  {access === 'ENROLLMENT_REQUIRED' && unit.courseId && <Link href={`/courses/${unit.courseId}`} className="mt-3 inline-flex text-sm font-semibold text-primary hover:underline">Xem khóa học để ghi danh</Link>}
                </div>
              );
            }
            return (
              <Link key={unit.id} href={`/learn/unit/${unit.id}`} className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-primary">Phần {unit.order + 1}</p><h3 className="mt-1 text-lg font-bold text-slate-900">{unit.title}</h3></div><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600"><Clock3 className="size-3.5" /> {unit.estimatedMinutes} phút</span></div>
                <p className="mt-2 text-sm leading-6 text-slate-600">{unit.summary}</p>
              </Link>
            );
          })}
        </section>
      </div>
    </main>
  );
}

function PackState({ loading, message, onRetry }: { loading?: boolean; message?: string; onRetry?: () => void }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-center">{loading ? <div className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="size-5 animate-spin" /> Đang tải gói kiến thức...</div> : <div role="alert"><p className="text-sm font-semibold text-rose-700">{message}</p><Button type="button" variant="outline" className="mt-4" onClick={onRetry}>Thử tải lại</Button><Button asChild variant="outline" className="ml-2 mt-4"><Link href="/learning-packs">Xem gói kiến thức</Link></Button></div>}</div>;
}
