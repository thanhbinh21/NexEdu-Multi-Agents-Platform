import { BookOpen, FilePenLine, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { summarizeCreatorCourses } from '@/lib/creator/creator-studio-metrics';

type CreatorOverviewCourse = { status?: string | null; enrollmentCount?: number | null };

function formatCount(value: number) {
  return value.toLocaleString('vi-VN');
}

function StatusRing({ value, total, tone }: { value: number; total: number; tone: 'green' | 'violet' }) {
  const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
  const color = tone === 'green' ? '#16a36a' : '#8b5cf6';
  const circumference = 2 * Math.PI * 17;
  const progress = (circumference * percentage) / 100;

  return (
    <div className="relative size-12 shrink-0" aria-hidden="true">
      <svg viewBox="0 0 44 44" className="size-full -rotate-90">
        <circle cx="22" cy="22" r="17" fill="none" stroke="#e9eaf4" strokeWidth="4" />
        <circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${progress} ${circumference}`}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-slate-600">
        {percentage}%
      </span>
    </div>
  );
}

export function CreatorOverviewMetrics({ courses, loading, asOf }: { courses: CreatorOverviewCourse[] | null; loading: boolean; asOf: string }) {
  const stats = courses === null ? null : summarizeCreatorCourses(courses);
  const freshness = asOf ? `Cập nhật ${asOf}` : '';
  const unavailable = 'Số liệu chưa tải được từ dữ liệu Content của bạn.';
  const loadingHint = 'Đang tải số liệu Content…';

  const metrics = [
    {
      label: 'Tổng Content',
      value: stats ? formatCount(stats.total) : '—',
      hint: stats ? `${formatCount(stats.published)} đã xuất bản · ${formatCount(stats.draft)} bản nháp${freshness ? ` · ${freshness}` : ''}` : unavailable,
      icon: BookOpen,
      iconClass: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Lượt ghi danh',
      value: stats ? `${stats.enrollments.state === 'partial' ? '≥ ' : ''}${formatCount(stats.enrollments.value)}` : '—',
      hint: stats ? `${stats.enrollments.state === 'partial' ? 'Thiếu số liệu của một số Content' : 'Trên các Content của bạn'}${freshness ? ` · ${freshness}` : ''}` : unavailable,
      icon: Users,
      iconClass: 'bg-orange-50 text-orange-600',
    },
    {
      label: 'Đã xuất bản',
      value: stats ? formatCount(stats.published) : '—',
      hint: stats ? `${formatCount(stats.published)}/${formatCount(stats.total)} Content` : unavailable,
      icon: BookOpen,
      iconClass: 'bg-emerald-50 text-emerald-600',
      ring: stats ? <StatusRing value={stats.published} total={stats.total} tone="green" /> : null,
    },
    {
      label: 'Bản nháp',
      value: stats ? formatCount(stats.draft) : '—',
      hint: stats ? `${formatCount(stats.draft)}/${formatCount(stats.total)} Content` : unavailable,
      icon: FilePenLine,
      iconClass: 'bg-violet-50 text-violet-600',
      ring: stats ? <StatusRing value={stats.draft} total={stats.total} tone="violet" /> : null,
    },
  ];

  return (
    <section aria-label="Số liệu tổng quan Content" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(({ label, value, hint, icon: Icon, iconClass, ring }) => (
        <Card key={label} className="glass-panel rounded-2xl border-white/80 !bg-white/55 !shadow-none">
          <CardContent className="flex min-h-[100px] items-center gap-3 p-4 sm:p-4">
            <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`} aria-hidden="true">
              <Icon className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-500">{label}</p>
              <p className="mt-1 text-2xl font-extrabold leading-none tracking-tight text-slate-900" aria-live={loading ? 'polite' : undefined}>
                {loading ? '…' : value}
              </p>
              <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-slate-500">
                {loading ? loadingHint : hint}
              </p>
            </div>
            {ring}
          </CardContent>
        </Card>
      ))}
    </section>
  );
}
