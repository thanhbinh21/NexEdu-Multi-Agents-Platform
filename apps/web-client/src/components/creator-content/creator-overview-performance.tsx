'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { CreatorContentLearningAnalyticsDto } from '@lms/types';
import { getCreatorContentAnalyticsAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { useAppSelector } from '@/lib/redux/hooks';
import { scheduleTask } from '@/lib/schedule-task';
import { buildCreatorPerformanceScale, getCreatorPerformanceTickIndexes, monotoneCurvePath } from '@/lib/creator/creator-performance-chart';

type RangeDays = 7 | 30 | 90;
type DailyPoint = CreatorContentLearningAnalyticsDto['dailySeries'][number];
type AnalyticsState = {
  key: string;
  data: CreatorContentLearningAnalyticsDto | null;
  loading: boolean;
  error: boolean;
};

const rangeOptions: Array<{ days: RangeDays; label: string }> = [
  { days: 7, label: '7 ngày' },
  { days: 30, label: '30 ngày' },
  { days: 90, label: '90 ngày' },
];

const CHART = { width: 640, height: 220, left: 48, right: 630, top: 12, bottom: 168 };

function formatCount(value: number) {
  return value.toLocaleString('vi-VN');
}

function formatDate(value: string, includeYear = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return includeYear ? `${match[3]}/${match[2]}/${match[1]}` : `${match[3]}/${match[2]}`;
}

function isValidDailySeries(data: CreatorContentLearningAnalyticsDto, days: RangeDays): boolean {
  const points = data.dailySeries;
  if (!Array.isArray(points) || points.length !== days || !data.timeZone) return false;
  return points.every((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.date)
    && Number.isInteger(point.enrollments) && point.enrollments >= 0
    && Number.isInteger(point.contentStarts) && point.contentStarts >= 0);
}

function pointCoordinates(points: DailyPoint[], index: number, value: number, maxValue: number) {
  const xRange = CHART.right - CHART.left;
  const x = points.length < 2 ? CHART.left + xRange / 2 : CHART.left + (index / (points.length - 1)) * xRange;
  const y = CHART.bottom - (value / maxValue) * (CHART.bottom - CHART.top);
  return { x, y };
}

function linePath(points: DailyPoint[], field: 'enrollments' | 'contentStarts', maxValue: number) {
  return monotoneCurvePath(points.map((point, index) => {
    const { x, y } = pointCoordinates(points, index, point[field], maxValue);
    return { x, y };
  }));
}

function areaPath(points: DailyPoint[], field: 'enrollments' | 'contentStarts', maxValue: number) {
  if (points.length === 0) return '';
  const path = linePath(points, field, maxValue);
  const first = pointCoordinates(points, 0, points[0][field], maxValue);
  const last = pointCoordinates(points, points.length - 1, points[points.length - 1][field], maxValue);
  return `${path} L ${last.x.toFixed(2)} ${CHART.bottom} L ${first.x.toFixed(2)} ${CHART.bottom} Z`;
}

function sumSeries(points: DailyPoint[], field: 'enrollments' | 'contentStarts') {
  return points.reduce((total, point) => total + point[field], 0);
}

export function CreatorOverviewPerformance() {
  const accountId = useAppSelector((state) => state.auth.user?.id ?? '');
  const [days, setDays] = useState<RangeDays>(30);
  const [retryVersion, setRetryVersion] = useState(0);
  const [requestState, setRequestState] = useState<AnalyticsState | null>(null);
  const generation = useRef(0);
  const requestKey = `${accountId}:${days}`;
  const activeState = requestState?.key === requestKey ? requestState : null;
  const data = activeState?.data ?? null;
  const loading = activeState?.loading ?? true;
  const error = activeState?.error ?? false;
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const requestGeneration = ++generation.current;
    const key = `${accountId}:${days}`;
    let cancel = () => {};

    if (!accountId) return () => {
      cancel();
      if (generation.current === requestGeneration) generation.current += 1;
    };

    cancel = scheduleTask(() => {
      if (requestGeneration !== generation.current) return;
      setRequestState({ key, data: null, loading: true, error: false });
      void (async () => {
        try {
          const result = await getCreatorContentAnalyticsAction(days);
          if (requestGeneration !== generation.current) return;
          if (!result.success || !result.data || !isValidDailySeries(result.data, days)) {
            setRequestState({ key, data: null, loading: false, error: true });
            return;
          }
          setRequestState({ key, data: result.data, loading: false, error: false });
        } catch {
          if (requestGeneration === generation.current) {
            setRequestState({ key, data: null, loading: false, error: true });
          }
        }
      })();
    });

    return () => {
      cancel();
      if (generation.current === requestGeneration) generation.current += 1;
    };
  }, [accountId, days, retryVersion]);

  const points = data?.dailySeries ?? [];
  const totals = {
    enrollments: sumSeries(points, 'enrollments'),
    contentStarts: sumSeries(points, 'contentStarts'),
  };
  const scale = buildCreatorPerformanceScale(points);
  const xTickIndexes = getCreatorPerformanceTickIndexes(points.length);
  const xTickIndexSet = new Set(xTickIndexes);
  const hasActivity = totals.enrollments > 0 || totals.contentStarts > 0;
  const timeZoneLabel = data?.timeZone === 'Asia/Bangkok' ? 'giờ Việt Nam' : data?.timeZone;

  return (
    <Card className="glass-panel h-full rounded-2xl border-white/80 !bg-white/55 !shadow-none">
      <CardHeader className="flex flex-col gap-3 p-4 pb-2 sm:flex-row sm:items-center sm:justify-between sm:p-5 sm:pb-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600" aria-hidden="true">
            <BarChart3 className="size-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900">Hiệu suất gần đây</h2>
            <p className="mt-0.5 text-xs text-slate-500">Content đang xuất bản · giờ Việt Nam</p>
          </div>
        </div>
        <div className="flex w-fit flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-white/60 p-1" role="group" aria-label="Khoảng thời gian thống kê">
          {rangeOptions.map((option) => (
            <Button
              key={option.days}
              type="button"
              size="sm"
              variant={days === option.days ? 'default' : 'ghost'}
              aria-pressed={days === option.days}
              onClick={() => setDays(option.days)}
              className="h-8 rounded-lg px-2.5 text-xs"
            >
              {option.label}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="p-4 pt-2 sm:p-5 sm:pt-2">
        {loading ? (
          <p role="status" className="flex h-[188px] items-center justify-center text-sm text-slate-500">Đang tải số liệu hiệu suất…</p>
        ) : error ? (
          <div className="flex min-h-[188px] flex-col items-center justify-center gap-2 text-center">
            <p role="alert" className="text-sm text-slate-600">Chưa tải được số liệu hiệu suất. Vui lòng thử lại.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setRetryVersion((value) => value + 1)}>Thử tải lại</Button>
          </div>
        ) : data ? (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-sky-500" aria-hidden="true" />
                Lượt ghi danh nội dung <strong className="font-bold tabular-nums text-slate-800">{formatCount(totals.enrollments)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-violet-500" aria-hidden="true" />
                Lượt bắt đầu học <strong className="font-bold tabular-nums text-slate-800">{formatCount(totals.contentStarts)}</strong>
              </span>
              <span className="ml-auto text-slate-400">Theo {timeZoneLabel}</span>
            </div>

            <div className="mt-2">
              <svg
                className="block h-[158px] w-full [&_text]:text-[18px] sm:h-[172px] sm:[&_text]:text-[11px]"
                viewBox={`0 0 ${CHART.width} ${CHART.height}`}
                role="group"
                aria-labelledby={titleId}
                aria-describedby={descriptionId}
              >
                <title id={titleId}>Lượt ghi danh nội dung và lượt bắt đầu học trong {days} ngày</title>
                <desc id={descriptionId}>Biểu đồ đường theo ngày. Hai đường được mô tả bằng bảng dữ liệu đầy đủ bên dưới.</desc>
                {scale.ticks.map((tick) => {
                  const y = CHART.bottom - (tick / scale.maxValue) * (CHART.bottom - CHART.top);
                  return (
                    <g key={tick}>
                      <line x1={CHART.left} x2={CHART.right} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 4" />
                      <text x={CHART.left - 8} y={y + 3.5} textAnchor="end" fill="#64748b" fontSize="11">{formatCount(tick)}</text>
                    </g>
                  );
                })}
                <line x1={CHART.left} x2={CHART.right} y1={CHART.bottom} y2={CHART.bottom} stroke="#cbd5e1" />

                <path d={areaPath(points, 'enrollments', scale.maxValue)} fill="#0ea5e9" fillOpacity="0.1" />
                <path d={areaPath(points, 'contentStarts', scale.maxValue)} fill="#8b5cf6" fillOpacity="0.1" />
                <path d={linePath(points, 'enrollments', scale.maxValue)} fill="none" stroke="#0284c7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d={linePath(points, 'contentStarts', scale.maxValue)} fill="none" stroke="#7c3aed" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                {points.map((point, index) => {
                  const enrollment = pointCoordinates(points, index, point.enrollments, scale.maxValue);
                  const starts = pointCoordinates(points, index, point.contentStarts, scale.maxValue);
                  const isTick = xTickIndexSet.has(index);
                  const date = formatDate(point.date, true);
                  return (
                    <g key={point.date}>
                      <circle
                        cx={enrollment.x}
                        cy={enrollment.y}
                        r={isTick ? 4 : 2.5}
                        fill="#0284c7"
                        stroke="white"
                        strokeWidth="1.5"
                        tabIndex={isTick ? 0 : undefined}
                        aria-label={`${date}: Lượt ghi danh nội dung, ${formatCount(point.enrollments)} lượt`}
                        className={isTick ? 'focus-visible:stroke-slate-900 focus-visible:stroke-[3px]' : undefined}
                      >
                        <title>{date} · Lượt ghi danh nội dung: {formatCount(point.enrollments)}</title>
                      </circle>
                      <circle
                        cx={starts.x}
                        cy={starts.y}
                        r={isTick ? 4 : 2.5}
                        fill="#7c3aed"
                        stroke="white"
                        strokeWidth="1.5"
                        tabIndex={isTick ? 0 : undefined}
                        aria-label={`${date}: Lượt bắt đầu học, ${formatCount(point.contentStarts)} lượt`}
                        className={isTick ? 'focus-visible:stroke-slate-900 focus-visible:stroke-[3px]' : undefined}
                      >
                        <title>{date} · Lượt bắt đầu học: {formatCount(point.contentStarts)}</title>
                      </circle>
                    </g>
                  );
                })}

                {xTickIndexes.map((index) => {
                  const { x } = pointCoordinates(points, index, 0, scale.maxValue);
                  const textAnchor = index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle';
                  return (
                    <text key={points[index].date} x={x} y={CHART.bottom + 23} textAnchor={textAnchor} fill="#64748b" fontSize="11">
                      {formatDate(points[index].date)}
                    </text>
                  );
                })}
              </svg>
            </div>

            {!hasActivity && (
              <p role="status" className="-mt-1 text-center text-xs text-slate-500">Chưa ghi nhận lượt ghi danh nội dung hoặc bắt đầu học trong khoảng này.</p>
            )}

            <table className="sr-only">
              <caption>Lượt ghi danh nội dung và lượt bắt đầu học theo ngày trong {days} ngày</caption>
              <thead><tr><th scope="col">Ngày ({data.timeZone})</th><th scope="col">Lượt ghi danh nội dung</th><th scope="col">Lượt bắt đầu học</th></tr></thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.date}>
                    <th scope="row">{formatDate(point.date, true)}</th>
                    <td>{point.enrollments}</td>
                    <td>{point.contentStarts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p role="status" className="flex h-[188px] items-center justify-center text-sm text-slate-500">Đang tải số liệu hiệu suất…</p>
        )}
      </CardContent>
    </Card>
  );
}
