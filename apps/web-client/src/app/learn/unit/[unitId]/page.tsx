'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock3, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { getLearningUnitAction, type GoalLearningUnitDto } from '@/app/actions/learning';
import { listKnowledgeChecksAction, type KnowledgeCheckSummary } from '@/app/actions/assessment';
import { AssessmentPanel } from '@/components/learning/assessment-panel';
import { Button } from '@/components/ui/button';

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
  const unitId = String(params.unitId || '');
  const [unit, setUnit] = useState<GoalLearningUnitDto | null>(null);
  const [knowledgeChecks, setKnowledgeChecks] = useState<KnowledgeCheckSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getLearningUnitAction(unitId).then((result) => {
      if (!active) return;
      if (result.success && result.data) setUnit(result.data);
      else setError(result.message || 'Không thể mở learning unit.');
    });
    return () => { active = false; };
  }, [unitId]);

  useEffect(() => {
    if (!unit?.courseId) return;
    let active = true;
    void listKnowledgeChecksAction(unit.courseId, unit.key).then((result) => {
      if (active && result.success && result.data) setKnowledgeChecks(result.data);
    });
    return () => { active = false; };
  }, [unit]);

  if (error) return <UnitState message={error} />;
  if (!unit) return <UnitState loading />;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      <article className="mx-auto max-w-4xl space-y-6">
        <Link href={`/learning-packs/${unit.pack.key}`} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-primary"><ArrowLeft className="size-4" /> {unit.pack.title}</Link>
        <header className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary"><span>{unit.pack.goalId}</span><span>·</span><span>{unit.conceptKey}</span><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-600"><Clock3 className="size-3.5" /> {unit.estimatedMinutes} phút</span></div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{unit.title}</h1>
          <p className="mt-3 text-base leading-7 text-slate-600">{unit.summary}</p>
        </header>
        <section className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-5" aria-labelledby="mental-model-title">
          <h2 id="mental-model-title" className="text-base font-bold text-slate-900">Mental model</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">{unit.mentalModel}</p>
        </section>
        <div className="grid gap-4 md:grid-cols-2">
          {contentSections.slice(1).map(([label, key]) => {
            const values = unit[key] as string[];
            return <section key={key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-base font-bold text-slate-900">{label}</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700">{values.map((value) => <li key={value}>{value}</li>)}</ul></section>;
          })}
        </div>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="verification-title">
          <div className="flex items-center gap-2"><ShieldCheck className="size-5 text-emerald-600" /><h2 id="verification-title" className="text-base font-bold text-slate-900">Verification blueprint</h2></div>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">{(unit.assessmentBlueprint.claims || []).map((claim) => <li key={claim} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />{claim}</li>)}</ul>
          <p className="mt-4 text-xs text-slate-500">Blueprint này được map vào knowledge check đã publish khi có assessment phù hợp.</p>
        </section>
        {unit.courseId && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="knowledge-check-title">
          <div>
            <h2 id="knowledge-check-title" className="text-base font-bold text-slate-900">Knowledge check</h2>
            <p className="mt-1 text-sm text-slate-600">Bài kiểm tra ghi nhận objective evidence cho unit, không tự hoàn thành course.</p>
          </div>
          {knowledgeChecks.length > 0 ? knowledgeChecks.map((check) => <AssessmentPanel key={check.id} assessmentVersionId={check.id} onCompleted={() => undefined} />) : <p className="text-sm text-slate-500">Chưa có knowledge check được publish cho unit này.</p>}
        </section>}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-base font-bold text-slate-900">Sources</h2><ul className="mt-3 space-y-2 text-sm">{unit.sourceReferences.map((source) => <li key={`${source.uri}-${source.version}`}><a href={source.uri} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">{source.title} <ExternalLink className="size-3.5" /></a><span className="ml-2 text-xs text-slate-500">v{source.version} · reviewed {new Date(source.reviewedAt).toLocaleDateString('vi-VN')}</span></li>)}</ul></section>
        {unit.courseVersion?.courseId && <Button asChild variant="outline"><Link href={`/learn/${unit.courseVersion.courseId}`}>Mở course container</Link></Button>}
      </article>
    </main>
  );
}

function UnitState({ loading, message }: { loading?: boolean; message?: string }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-center">{loading ? <div className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Loader2 className="size-5 animate-spin" /> Đang tải learning unit...</div> : <div><p className="text-sm font-semibold text-rose-700">{message}</p><Button asChild variant="outline" className="mt-4"><Link href="/dashboard">Về dashboard</Link></Button></div>}</div>;
}
