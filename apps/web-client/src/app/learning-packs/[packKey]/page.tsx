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

  useEffect(() => {
    let active = true;
    // Thử authenticated endpoint trước (nếu đã đăng nhập thì nhận đúng entitlement);
    // nếu 401 hoặc fail, fallback về public endpoint.
    void getGoalLearningPackAction(packKey).then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        setPack(result.data);
        return;
      }
      // 401 hoặc không có session → dùng public endpoint
      return getPublicGoalLearningPackAction(packKey);
    }).then((result) => {
      if (!active || !result) return;
      if (result.success && result.data) setPack(result.data);
      else setError(result.message || 'Không thể tải gói kiến thức.');
    });
    return () => { active = false; };
  }, [packKey]);

  if (error) return <PackState message={error} />;
  if (!pack) return <PackState loading />;

  const learnerClaims = pack.requirements?.map((requirement) => requirement.description).filter(Boolean);
  const displayedClaims = learnerClaims && learnerClaims.length > 0 ? learnerClaims : pack.targetClaims.filter((claim) => !claim.includes('.'));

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
            // Unit có courseId là course-gated: hiển thị outline nhưng không cho vào detail
            // Learner cần ghi danh khóa học tương ứng để truy cập nội dung đầy đủ.
            const isGated = Boolean(unit.courseId);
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
                        <Lock className="size-3" /> Cần ghi danh khóa học
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600"><Clock3 className="size-3.5" /> {unit.estimatedMinutes} phút</span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{unit.summary}</p>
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

function PackState({ loading, message }: { loading?: boolean; message?: string }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-center">{loading ? <div className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="size-5 animate-spin" /> Đang tải gói kiến thức...</div> : <div><p className="text-sm font-semibold text-rose-700">{message}</p><Button asChild variant="outline" className="mt-4"><Link href="/learning-packs">Xem gói kiến thức</Link></Button></div>}</div>;
}
