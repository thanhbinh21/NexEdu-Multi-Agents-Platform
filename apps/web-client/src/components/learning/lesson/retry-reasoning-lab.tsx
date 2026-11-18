'use client';

import { useMemo, useState } from 'react';
import { Check, CircleAlert, FlaskConical, ShieldCheck, X } from 'lucide-react';
import { simulateRetryLab, type RetryLabFailureMode } from '@lms/types';
import { Select } from '@/components/ui/select';

const failureModes: Array<{ value: RetryLabFailureMode; label: string }> = [
  { value: 'TRANSIENT', label: 'Lỗi tạm thời' },
  { value: 'TIMEOUT', label: 'Timeout, chưa biết server đã xử lý chưa' },
  { value: 'DUPLICATE_REQUEST', label: 'Request bị gửi trùng' },
];

export function RetryReasoningLab() {
  const [attempts, setAttempts] = useState(3);
  const [failureMode, setFailureMode] = useState<RetryLabFailureMode>('DUPLICATE_REQUEST');
  const [idempotencyEnabled, setIdempotencyEnabled] = useState(true);
  const result = useMemo(() => simulateRetryLab({ attempts, failureMode, idempotencyEnabled }), [attempts, failureMode, idempotencyEnabled]);

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 text-slate-100 shadow-xl" aria-labelledby="retry-lab-title">
      <div className="border-b border-white/10 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-cyan-300"><FlaskConical className="size-5" /><span className="text-xs font-bold uppercase tracking-[0.18em]">Phòng thí nghiệm nhỏ</span></div>
            <h2 id="retry-lab-title" className="mt-3 text-xl font-bold tracking-tight md:text-2xl">Điều gì xảy ra khi retry?</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Thử các tình huống khác nhau để nhìn thấy ranh giới giữa lỗi retry được và side effect cần bảo vệ.</p>
          </div>
          <div className="rounded-2xl border border-cyan-300/20 bg-cyan-300/10 px-3 py-2 text-xs text-cyan-100">Không ghi vào tiến độ học</div>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-[1fr_1.6fr_auto] md:items-end">
          <label className="text-xs font-semibold text-slate-300">Số lần gửi
            <input type="number" min={1} max={5} value={attempts} onChange={(event) => setAttempts(Number(event.target.value) || 1)} className="mt-1 block h-10 w-full rounded-xl border border-white/15 bg-white/10 px-3 text-sm text-white outline-none focus:border-cyan-300 focus:ring-2 focus:ring-cyan-300/30" />
          </label>
          <label className="text-xs font-semibold text-slate-300">Tình huống
            <Select value={failureMode} onChange={(event) => setFailureMode(event.target.value as RetryLabFailureMode)} className="mt-1 block h-10 w-full rounded-xl border border-white/15 bg-slate-900 px-3 text-sm text-white outline-none focus:border-cyan-300 focus:ring-2 focus:ring-cyan-300/30">
              {failureModes.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
            </Select>
          </label>
          <label className="flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-slate-200">
            <input type="checkbox" checked={idempotencyEnabled} onChange={(event) => setIdempotencyEnabled(event.target.checked)} className="size-4 accent-cyan-300" />
            Có idempotency
          </label>
        </div>
      </div>
      <div className="grid gap-4 p-5 md:grid-cols-[1.2fr_0.8fr] md:p-6">
        <div className="space-y-2" aria-live="polite">
          {result.steps.map((step) => {
            const Icon = step.result === 'SUCCEEDED' ? Check : step.result === 'DEDUPLICATED' ? ShieldCheck : X;
            const tone = step.result === 'SUCCEEDED' ? 'border-emerald-300/20 bg-emerald-300/10' : step.result === 'DEDUPLICATED' ? 'border-cyan-300/20 bg-cyan-300/10' : 'border-rose-300/20 bg-rose-300/10';
            return <div key={step.attempt} className={`rounded-2xl border p-3 ${tone}`}><div className="flex items-start gap-3"><Icon className="mt-0.5 size-4 shrink-0" /><div className="min-w-0"><div className="flex flex-wrap items-center gap-2 text-sm font-bold"><span>Lần gửi {step.attempt}</span><span className="text-xs font-semibold text-slate-300">{step.result === 'DEDUPLICATED' ? 'Đã loại request trùng' : step.result === 'SUCCEEDED' ? 'Thành công' : 'Thất bại'}</span></div><p className="mt-1 text-xs leading-5 text-slate-300">{step.explanation}</p></div></div></div>;
          })}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4"><div className="flex items-center gap-2 text-sm font-bold"><CircleAlert className="size-4 text-amber-300" /> Kết luận</div><p className="mt-3 text-sm leading-6 text-slate-200">{result.lesson}</p><div className="mt-5 rounded-xl bg-black/20 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Side effect thực thi</p><p className="mt-1 text-3xl font-bold text-cyan-200">{result.totalSideEffects}</p><p className="mt-1 text-xs text-slate-400">mỗi side effect cần một boundary rõ ràng</p></div></div>
      </div>
    </section>
  );
}
