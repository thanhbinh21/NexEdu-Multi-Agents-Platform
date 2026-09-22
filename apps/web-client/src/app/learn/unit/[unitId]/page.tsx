'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock3, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { getLearningUnitAction, getPublicLearningUnitAction, type GoalLearningUnitDto } from '@/app/actions/learning';
import { listKnowledgeChecksAction, type KnowledgeCheckSummary } from '@/app/actions/assessment';
import { AssessmentPanel } from '@/components/learning/assessment-panel';
import { RetryReasoningLab } from '@/components/learning/retry-reasoning-lab';
import { Button } from '@/components/ui/button';
import { useObservationHeartbeat } from '@/hooks/use-observation-heartbeat';
import { getSafeJourneyReturnPath } from '@/lib/goal-journey';
import { useAppSelector } from '@/lib/redux/hooks';
import { normalizeReturnIntent } from '@/lib/return-intent';

const contentSections = [
  ['Mental model', 'mentalModel'],
  ['Examples', 'examples'],
  ['Counterexamples', 'counterexamples'],
  ['Misconceptions', 'misconceptions'],
  ['Trade-offs', 'tradeoffs'],
  ['Verification cues', 'verificationCues'],
] as const;

export default function LearningUnitPage() {
  const params = useParams<{ unitId: string }>();
  const searchParams = useSearchParams();
  const unitId = String(params.unitId || '');
  const requestedReturnTo = searchParams.get('returnTo');
  const returnHref = normalizeReturnIntent(requestedReturnTo) || (requestedReturnTo?.startsWith('/dashboard') ? getSafeJourneyReturnPath(requestedReturnTo) : '/learning-packs');
  const [unit, setUnit] = useState<GoalLearningUnitDto | null>(null);
  const [knowledgeChecks, setKnowledgeChecks] = useState<KnowledgeCheckSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { isAuthenticated, isLoading: isAuthLoading } = useAppSelector((state) => state.auth);

  // At-source effort and exposure observation instrumentation (18-A2, M17-08, Finding 10)
  useObservationHeartbeat({
    targetType: 'UNIT',
    targetId: unitId,
    unitKey: unit?.key,
    packVersionId: unit?.packVersionId ?? undefined,
    enabled: Boolean(unit) && isAuthenticated,
  });

  useEffect(() => {
    if (isAuthLoading) return;
    let active = true;
    void (isAuthenticated ? getLearningUnitAction(unitId) : getPublicLearningUnitAction(unitId)).then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        setError(null);
        setUnit(result.data);
      }
      else setError(result.message || 'Không thể mở learning unit.');
    });
    return () => { active = false; };
  }, [isAuthenticated, isAuthLoading, unitId]);

  useEffect(() => {
    if (!isAuthenticated || !unit?.courseId) return;
    let active = true;
    void listKnowledgeChecksAction(unit.courseId, unit.key).then((result) => {
      if (active && result.success && result.data) setKnowledgeChecks(result.data);
    });
    return () => { active = false; };
  }, [isAuthenticated, unit]);

  if (error) return <UnitState message={error} returnHref={returnHref} />;
  if (isAuthLoading || !unit) return <UnitState loading />;

  const mappedClaims = unit.pack.requirements
    ?.filter((requirement) => requirement.unitKeys.includes(unit.key))
    .map((requirement) => requirement.description)
    .filter(Boolean);
  const verificationClaims = mappedClaims && mappedClaims.length > 0
    ? mappedClaims
    : (unit.assessmentBlueprint?.claims || []).filter((claim) => !claim.includes('.'));
  const presentLearnerText = (value: string) => {
    if (value.startsWith('Inspect a concrete ')) return `Xem một tình huống thực tế về ${unit.title.toLowerCase()}.`;
    if (value.startsWith('Apply a shortcut that ignores ')) return 'Phân tích một cách làm tắt bỏ qua bằng chứng của phần này.';
    if (value.startsWith('A passing request or query automatically proves ')) return 'Một request chạy thành công chưa đủ chứng minh bạn đã hiểu phần này.';
    if (value.startsWith('Name the signal, expected result and stopping rule for ')) return 'Nêu tín hiệu, kết quả mong đợi và điều kiện dừng khi kiểm chứng phần này.';
    return value.replaceAll(unit.key, unit.title).replaceAll(unit.conceptKey, unit.title);
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      <article className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={returnHref} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"><ArrowLeft className="size-4" /> Quay lại workspace</Link>
          <Link href={`/learning-packs/${unit.pack.key}`} className="text-sm font-semibold text-slate-600 hover:text-primary">Xem gói kiến thức</Link>
        </div>
        <header className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary"><span>Kiến thức cốt lõi</span><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-600"><Clock3 className="size-3.5" /> {unit.estimatedMinutes} phút</span></div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{unit.title}</h1>
          <p className="mt-3 text-base leading-7 text-slate-600">{unit.summary}</p>
          <p className="mt-4 text-xs font-medium text-slate-500">Nguồn: {unit.pack.title} · phiên bản v{unit.pack.version}{unit.courseVersion ? ` · nội dung ${unit.courseVersion.versionNumber}` : ''}</p>
        </header>
        <section className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-5" aria-labelledby="mental-model-title">
          <h2 id="mental-model-title" className="text-base font-bold text-slate-900">Mental model</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">{unit.mentalModel}</p>
        </section>
        {['RETRY_MENTAL_MODEL', 'IDEMPOTENCY_BOUNDARY', 'ERROR_REASONING'].includes(unit.key) && <RetryReasoningLab />}
        <div className="grid gap-4 md:grid-cols-2">
          {contentSections.slice(1).map(([label, key]) => {
            const values = (unit[key] as string[]).map(presentLearnerText);
            return <section key={key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-base font-bold text-slate-900">{label}</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700">{values.map((value) => <li key={value}>{value}</li>)}</ul></section>;
          })}
        </div>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="verification-title">
          <div className="flex items-center gap-2"><ShieldCheck className="size-5 text-emerald-600" /><h2 id="verification-title" className="text-base font-bold text-slate-900">Bạn sẽ kiểm tra được gì</h2></div>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">{verificationClaims.map((claim) => <li key={claim} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />{claim}</li>)}</ul>
          <p className="mt-4 text-xs text-slate-500">Các ý này giúp bạn biết mình cần hiểu và kiểm chứng điều gì sau khi học.</p>
        </section>
        {isAuthenticated && unit.courseId && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="knowledge-check-title">
          <div>
            <h2 id="knowledge-check-title" className="text-base font-bold text-slate-900">Knowledge check</h2>
            <p className="mt-1 text-sm text-slate-600">Bài kiểm tra ngắn giúp bạn kiểm tra mức hiểu trước khi chuyển sang phần tiếp theo.</p>
          </div>
          {knowledgeChecks.length > 0 ? knowledgeChecks.map((check) => <AssessmentPanel key={check.id} assessmentVersionId={check.id} onCompleted={() => undefined} />) : <p className="text-sm text-slate-500">Chưa có knowledge check được publish cho unit này.</p>}
        </section>}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-base font-bold text-slate-900">Nguồn tham khảo</h2><ul className="mt-3 space-y-2 text-sm">{unit.sourceReferences.map((source) => <li key={`${source.uri}-${source.version}`}><a href={source.uri} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">{source.title} <ExternalLink className="size-3.5" /></a><span className="ml-2 text-xs text-slate-500">Cập nhật {new Date(source.reviewedAt).toLocaleDateString('vi-VN')}</span></li>)}</ul></section>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline"><Link href={returnHref}>Quay lại mục tiêu</Link></Button>
          {unit.courseVersion?.courseId && <Button asChild variant="outline"><Link href={`/learn/${unit.courseVersion.courseId}`}>Xem khóa học đầy đủ</Link></Button>}
        </div>
      </article>
    </main>
  );
}

function UnitState({ loading, message, returnHref = '/dashboard' }: { loading?: boolean; message?: string; returnHref?: string }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-center">{loading ? <div className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="size-5 animate-spin" /> Đang tải learning unit...</div> : <div><p className="text-sm font-semibold text-rose-700">{message}</p><p className="mx-auto mt-2 max-w-md text-xs leading-5 text-slate-500">Nội dung có thể đã được retire, withdraw hoặc yêu cầu ghi danh course. Bạn có thể quay lại discovery để chọn mapping đang hoạt động.</p><div className="mt-4 flex flex-wrap justify-center gap-2"><Button asChild><Link href={returnHref}>Quay lại workspace</Link></Button><Button asChild variant="outline"><Link href="/learning-packs">Mở learning packs</Link></Button><Button asChild variant="outline"><Link href="/courses">Khám phá courses</Link></Button></div></div>}</div>;
}
