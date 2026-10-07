import Link from 'next/link';
import { CalendarDays, TrendingUp } from 'lucide-react';

const FILTER_TYPES = [
  { label: 'Tất cả loại', value: '' },
  { label: 'Kho mã nguồn', value: 'REPOSITORY' },
  { label: 'Mô hình AI', value: 'MODEL_RELEASE' },
  { label: 'Bản phát hành', value: 'LIBRARY_RELEASE' },
  { label: 'Nghiên cứu', value: 'PAPER' },
];

const FILTER_TOPICS = [
  { label: 'Tất cả chủ đề', value: '' },
  { label: 'AI & mô hình', value: 'ai' },
  { label: 'AI Agent', value: 'agent' },
  { label: 'Frontend', value: 'frontend' },
  { label: 'Backend', value: 'backend' },
  { label: 'DevOps & Cloud', value: 'devops' },
  { label: 'Cơ sở dữ liệu', value: 'database' },
  { label: 'Bảo mật', value: 'security' },
  { label: 'Mã nguồn mở', value: 'open-source' },
];

interface RadarFiltersProps {
  currentTab: 'notable' | 'latest';
  currentType?: string;
  currentTopic?: string;
  currentWindow?: string;
  returnTo?: string | null;
}

export function RadarFilters({
  currentTab,
  currentType = '',
  currentTopic = '',
  currentWindow,
  returnTo,
}: RadarFiltersProps) {
  const buildHref = (overrides: { tab?: string; type?: string; topic?: string; window?: string }) => {
    const params = new URLSearchParams();
    const tab = overrides.tab ?? currentTab;
    const type = overrides.type !== undefined ? overrides.type : currentType;
    const topic = overrides.topic !== undefined ? overrides.topic : currentTopic;
    const window = overrides.window !== undefined ? overrides.window : currentWindow;

    if (tab && tab !== 'notable') params.set('tab', tab);
    if (type) params.set('type', type);
    if (topic) params.set('topic', topic);
    if (window) params.set('window', window);
    if (returnTo) params.set('returnTo', returnTo);

    const qs = params.toString();
    return qs ? `/technology?${qs}` : '/technology';
  };

  return (
    <div className="space-y-4 rounded-3xl border border-border/70 bg-card/60 p-5 shadow-sm">
      {/* Top row: Source-notable vs latest + time window */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/50 pb-4">
        <div className="flex items-center gap-1.5 rounded-2xl bg-muted/60 p-1">
          <Link
            href={buildHref({ tab: 'notable' })}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              currentTab === 'notable'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <TrendingUp className="size-3.5 text-primary" />
            Đáng chú ý theo nguồn
          </Link>
          <Link
            href={buildHref({ tab: 'latest' })}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              currentTab === 'latest'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <CalendarDays className="size-3.5" />
            Mới nhất
          </Link>
        </div>

        {/* Time window selector */}
        <div className="flex items-center gap-1 text-xs">
          <span className="mr-1 text-muted-foreground">Khoảng thời gian:</span>
          {['', '24h', '72h', '7d'].map((w) => {
            const isSelected = (currentWindow || '') === w;
            const label = w === '' ? 'Tất cả' : w;
            return (
              <Link
                key={w}
                href={buildHref({ window: w })}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  isSelected
                    ? 'bg-primary/10 font-bold text-primary'
                    : 'text-muted-foreground hover:bg-muted'
                }`}
              >
            {label === 'Tất cả' ? '7 ngày' : label}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Dimension 1: Type Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <span className="w-20 text-xs font-bold text-foreground shrink-0">Loại cập nhật:</span>
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TYPES.map((t) => {
            const isSelected = currentType === t.value;
            return (
              <Link
                key={t.value}
                href={buildHref({ type: t.value })}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'border border-border/70 bg-background/80 text-muted-foreground hover:bg-muted'
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Dimension 2: Topic Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <span className="w-20 text-xs font-bold text-foreground shrink-0">Chủ đề:</span>
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TOPICS.map((top) => {
            const isSelected = currentTopic === top.value;
            return (
              <Link
                key={top.value}
                href={buildHref({ topic: top.value })}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  isSelected
                    ? 'bg-foreground text-background font-bold'
                    : 'border border-border/60 bg-muted/30 text-muted-foreground hover:bg-muted'
                }`}
              >
                {top.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
