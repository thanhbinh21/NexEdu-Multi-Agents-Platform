'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Table2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { AdminTimeBucket } from '@/lib/admin-time';
import { monotoneChartPath, type ChartPoint } from '@/lib/monotone-chart-path';

export type AdminTimeChartKind = 'line' | 'bar' | 'stacked-bar';
export type AdminTimeSeriesColorToken = 'primary' | 'success' | 'warning' | 'info' | 'destructive';

export interface AdminTimeSeries {
  key: string;
  label: string;
  colorToken: AdminTimeSeriesColorToken;
}

export interface AdminTimeSeriesDataPoint {
  bucketKey: string;
  values: Record<string, number | null | undefined>;
}

export interface AdminTimeSeriesChartProps {
  title: string;
  buckets: readonly AdminTimeBucket[];
  series: readonly AdminTimeSeries[];
  data: readonly AdminTimeSeriesDataPoint[];
  kind?: AdminTimeChartKind;
  presentation?: 'line' | 'area';
  description?: string;
  asOf?: string;
  coverageNote?: string;
  valueFormatter?: (value: number) => string;
  axisValueFormatter?: (value: number) => string;
  onPointClick?: (bucketKey: string, seriesKey: string) => void;
}

const CHART_COLORS: Record<AdminTimeSeriesColorToken, { value: string; swatchClass: string }> = {
  primary: { value: 'hsl(var(--primary))', swatchClass: 'bg-primary' },
  success: { value: 'hsl(var(--success))', swatchClass: 'bg-success' },
  warning: { value: 'hsl(var(--warning))', swatchClass: 'bg-warning' },
  info: { value: 'hsl(var(--info))', swatchClass: 'bg-info' },
  destructive: { value: 'hsl(var(--destructive))', swatchClass: 'bg-destructive' },
};

const WIDTH = 800;
const HEIGHT = 300;
const MARGIN = { top: 16, right: 20, bottom: 44, left: 56 };
const GRID_LINE_COUNT = 4;

function niceStep(value: number): number {
  const safeValue = Math.max(value, Number.EPSILON);
  const magnitude = 10 ** Math.floor(Math.log10(safeValue));
  const normalized = safeValue / magnitude;
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return factor * magnitude;
}

function defaultValueFormatter(value: number): string {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value);
}

export function isFiniteObservation(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Splits a series into contiguous runs of finite observations so missing (`null`/`undefined`)
 * buckets break the line instead of bridging across gaps or coercing to 0.
 */
export function splitFiniteSegments<T extends ChartPoint>(
  points: ReadonlyArray<T | null>,
): T[][] {
  const segments: T[][] = [];
  let current: T[] = [];
  for (const point of points) {
    if (point === null) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    } else {
      current.push(point);
    }
  }
  if (current.length > 0) segments.push(current);
  return segments;
}

export function buildSegmentedLinePath(points: ReadonlyArray<ChartPoint | null>): string {
  return splitFiniteSegments(points)
    .map((segment) =>
      segment
        .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
        .join(' '),
    )
    .join(' ');
}

export function buildSegmentedAreaPaths(
  points: ReadonlyArray<ChartPoint | null>,
  zeroY: number,
): Array<{ linePath: string; areaPath: string }> {
  return splitFiniteSegments(points).map((segment) => {
    const linePath = monotoneChartPath(segment);
    const first = segment[0];
    const last = segment[segment.length - 1];
    const areaPath =
      segment.length >= 2
        ? `${linePath} L ${last.x} ${zeroY} L ${first.x} ${zeroY} Z`
        : '';
    return { linePath, areaPath };
  });
}

function seriesOpacity(index: number, series: readonly AdminTimeSeries[]): number {
  const monochrome = series.every((item) => item.colorToken === series[0]?.colorToken);
  if (!monochrome || series.length <= 1) return 1;
  const opacity =
    series.length === 2
      ? [1, 0.45]
      : series.length === 3
        ? [1, 0.45, 0.15]
        : [1, 0.65, 0.35, 0.15];
  return opacity[index] ?? 0.15;
}

export function AdminTimeSeriesChart({
  title,
  buckets,
  series,
  data,
  kind = 'line',
  presentation = 'line',
  description,
  asOf,
  coverageNote,
  valueFormatter = defaultValueFormatter,
  axisValueFormatter = valueFormatter,
  onPointClick,
}: AdminTimeSeriesChartProps) {
  const titleId = useId();
  const gradientId = `${titleId.replace(/:/g, '')}-gradient`;
  const plotRef = useRef<HTMLDivElement>(null);
  const [measuredWidth, setMeasuredWidth] = useState(WIDTH);
  const [showTable, setShowTable] = useState(false);
  const area = presentation === 'area' && kind === 'line';
  const hasPlot = buckets.length > 0 && series.length > 0;

  useEffect(() => {
    const element = plotRef.current;
    if (!area || !hasPlot || !element) return;
    const desktop = window.matchMedia('(min-width: 768px)');
    const update = () => setMeasuredWidth(desktop.matches ? Math.max(240, element.clientWidth) : 640);
    const observer = new ResizeObserver(update);
    observer.observe(element);
    desktop.addEventListener('change', update);
    return () => {
      observer.disconnect();
      desktop.removeEventListener('change', update);
    };
  }, [area, hasPlot]);

  const width = area ? measuredWidth : WIDTH;
  const [activePoint, setActivePoint] = useState('');
  const axisLabelWidth = area ? Math.max(70, ...buckets.map((bucket) => bucket.label.length * 7 + 12)) : 70;
  const longAxisLabels = area && axisLabelWidth > 70;
  const leftMargin = longAxisLabels ? Math.max(MARGIN.left, axisLabelWidth / 2) : MARGIN.left;
  const rightMargin = longAxisLabels ? Math.max(MARGIN.right, axisLabelWidth / 2) : MARGIN.right;
  const plotWidth = width - leftMargin - rightMargin;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const bucketWidth = buckets.length > 0 ? plotWidth / buckets.length : plotWidth;
  const dataByKey = new Map(data.map((point) => [point.bucketKey, point.values]));

  const rows = buckets.map((bucket) => ({
    bucket,
    values: Object.fromEntries(
      series.map((item) => {
        const raw = dataByKey.get(bucket.key)?.[item.key];
        return [item.key, isFiniteObservation(raw) ? raw : null];
      }),
    ) as Record<string, number | null>,
  }));

  const allValues = rows.flatMap((row) =>
    series.map((item) => row.values[item.key]).filter((v): v is number => v !== null),
  );
  const stackedPositiveTotals =
    kind === 'stacked-bar'
      ? rows.map((row) =>
          series.reduce((total, item) => total + Math.max(0, row.values[item.key] ?? 0), 0),
        )
      : [];
  const stackedNegativeTotals =
    kind === 'stacked-bar'
      ? rows.map((row) =>
          series.reduce((total, item) => total + Math.min(0, row.values[item.key] ?? 0), 0),
        )
      : [];
  const lowestValue = Math.min(0, ...allValues, ...stackedNegativeTotals);
  const highestValue = Math.max(0, ...allValues, ...stackedPositiveTotals);
  const nonNegative = lowestValue === 0;
  const tickStep = niceStep((highestValue - lowestValue || 1) / GRID_LINE_COUNT);
  const yMin = nonNegative
    ? 0
    : Math.floor((lowestValue - tickStep * 0.1) / tickStep) * tickStep;
  let yMax = Math.ceil((highestValue + tickStep * 0.1) / tickStep) * tickStep;
  if (yMax <= highestValue) yMax += tickStep;
  const yForValue = (value: number) => MARGIN.top + ((yMax - value) / (yMax - yMin)) * plotHeight;
  const zeroY = yForValue(0);
  const xForIndex = (index: number) =>
    area && buckets.length > 1
      ? leftMargin + (index * plotWidth) / (buckets.length - 1)
      : leftMargin + index * bucketWidth + bucketWidth / 2;
  const labelCount = area ? Math.max(2, Math.floor(plotWidth / axisLabelWidth)) : 7;
  const labelStep = Math.max(1, Math.ceil(buckets.length / labelCount));
  const visibleLabelIndexes = new Set<number>();
  for (let index = 0; index < buckets.length; index += labelStep) visibleLabelIndexes.add(index);
  if (longAxisLabels) {
    const previousLabel = [...visibleLabelIndexes].at(-1);
    const lastIndex = buckets.length - 1;
    if (
      previousLabel !== undefined &&
      previousLabel !== lastIndex &&
      xForIndex(lastIndex) - xForIndex(previousLabel) < axisLabelWidth
    ) {
      visibleLabelIndexes.delete(previousLabel);
    }
  }
  if (buckets.length > 0) visibleLabelIndexes.add(buckets.length - 1);

  const areaSegmentsBySeries = area
    ? series.map((item) =>
        buildSegmentedAreaPaths(
          rows.map((row, index) => {
            const val = row.values[item.key];
            return val === null ? null : { x: xForIndex(index), y: yForValue(val) };
          }),
          zeroY,
        ),
      )
    : [];

  function pointLabel(bucketIndex: number, item: AdminTimeSeries): string {
    const row = rows[bucketIndex];
    const val = row.values[item.key];
    return `${row.bucket.label} · ${item.label}: ${val === null ? 'Thiếu dữ liệu' : valueFormatter(val)}`;
  }

  return (
    <Card>
      <CardHeader className="gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
        <div className="min-w-0">
          <CardTitle className={area ? 'text-sm font-bold' : 'text-base'}>{title}</CardTitle>
          {description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>}
          {(asOf || coverageNote) && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              {asOf ? `Cập nhật: ${asOf}` : null}
              {asOf && coverageNote ? ' · ' : null}
              {coverageNote ?? null}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {series.length > 0 && (
            <ul
              className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-muted-foreground"
              aria-label="Chú giải"
            >
              {series.map((item, index) => (
                <li key={item.key} className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    style={{ opacity: seriesOpacity(index, series) }}
                    className={`size-2.5 rounded-full ${CHART_COLORS[item.colorToken].swatchClass}`}
                  />
                  {item.label}
                </li>
              ))}
            </ul>
          )}
          {hasPlot && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={showTable}
              onClick={() => setShowTable((prev) => !prev)}
              className="h-8 gap-1.5 px-2.5 text-xs"
            >
              <Table2 className="size-3.5" aria-hidden="true" />
              {showTable ? 'Ẩn bảng' : 'Xem bảng'}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {buckets.length === 0 || series.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Chưa có số liệu cho khoảng thời gian này.
          </p>
        ) : (
          <>
            <div ref={plotRef} className="overflow-x-auto" role="group" aria-label={`Biểu đồ ${title}`}>
              <svg
                className={area ? 'h-[300px] max-w-none' : 'h-[260px] w-full min-w-[640px]'}
                style={area ? { width } : undefined}
                viewBox={`0 0 ${width} ${HEIGHT}`}
                role="img"
                aria-labelledby={titleId}
              >
                <title id={titleId}>{title}</title>
                {area && (
                  <>
                    <defs>
                      {series.map((item, index) => (
                        <linearGradient key={item.key} id={`${gradientId}-${index}`} x1="0" x2="0" y1="0" y2="1">
                          <stop offset="0%" stopColor={CHART_COLORS[item.colorToken].value} stopOpacity="0.24" />
                          <stop offset="100%" stopColor={CHART_COLORS[item.colorToken].value} stopOpacity="0" />
                        </linearGradient>
                      ))}
                    </defs>
                    {series.map((item, index) =>
                      areaSegmentsBySeries[index]?.map(
                        (seg, segIndex) =>
                          seg.areaPath && (
                            <path
                              key={`${item.key}-area-${segIndex}`}
                              d={seg.areaPath}
                              fill={`url(#${gradientId}-${index})`}
                              aria-hidden="true"
                            />
                          ),
                      ),
                    )}
                  </>
                )}

                {Array.from({ length: Math.round((yMax - yMin) / tickStep) + 1 }, (_, index) => {
                  const value = yMax - tickStep * index;
                  const y = yForValue(value);
                  return (
                    <g key={`grid-${index}`}>
                      <line
                        x1={leftMargin}
                        x2={width - rightMargin}
                        y1={y}
                        y2={y}
                        stroke="hsl(var(--border))"
                        strokeWidth="1"
                      />
                      <text x={leftMargin - 8} y={y + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
                        {axisValueFormatter(value)}
                      </text>
                    </g>
                  );
                })}

                <line
                  x1={leftMargin}
                  x2={width - rightMargin}
                  y1={zeroY}
                  y2={zeroY}
                  stroke="hsl(var(--border-strong, var(--border)))"
                  strokeWidth="1"
                />

                {kind === 'line' &&
                  series.map((item, seriesIndex) => {
                    const color = CHART_COLORS[item.colorToken].value;
                    const opacity = seriesOpacity(seriesIndex, series);
                    const path = area
                      ? areaSegmentsBySeries[seriesIndex]
                          ?.map((seg) => seg.linePath)
                          .filter(Boolean)
                          .join(' ')
                      : buildSegmentedLinePath(
                          rows.map((row, index) => {
                            const val = row.values[item.key];
                            return val === null ? null : { x: xForIndex(index), y: yForValue(val) };
                          }),
                        );
                    return (
                      <g key={item.key}>
                        {path && (
                          <path
                            d={path}
                            fill="none"
                            stroke={color}
                            strokeOpacity={opacity}
                            strokeWidth="2.5"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                        )}
                        {rows.map((row, index) => {
                          const val = row.values[item.key];
                          if (val === null) return null;
                          const label = pointLabel(index, item);
                          return (
                            <circle
                              key={`${item.key}-${row.bucket.key}`}
                              cx={xForIndex(index)}
                              cy={yForValue(val)}
                              r="3.5"
                              fill={color}
                              fillOpacity={opacity}
                              stroke={area ? 'hsl(var(--card))' : 'hsl(var(--background))'}
                              strokeWidth="2"
                              tabIndex={0}
                              role={onPointClick ? 'button' : undefined}
                              aria-label={label}
                              onClick={onPointClick ? () => onPointClick(row.bucket.key, item.key) : undefined}
                              onKeyDown={
                                onPointClick
                                  ? (event) => {
                                      if (event.key === 'Enter' || event.key === ' ') {
                                        event.preventDefault();
                                        onPointClick(row.bucket.key, item.key);
                                      }
                                    }
                                  : undefined
                              }
                              onFocus={() => setActivePoint(label)}
                              onBlur={() => setActivePoint('')}
                              onMouseEnter={() => setActivePoint(label)}
                              onMouseLeave={() => setActivePoint('')}
                              className={
                                onPointClick
                                  ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                                  : 'cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                              }
                            >
                              <title>{label}</title>
                            </circle>
                          );
                        })}
                      </g>
                    );
                  })}

                {kind === 'bar' &&
                  rows.map((row, bucketIndex) => {
                    const groupWidth = bucketWidth * 0.76;
                    const barWidth = Math.max(1, groupWidth / series.length);
                    const groupLeft = xForIndex(bucketIndex) - groupWidth / 2;
                    return series.map((item, seriesIndex) => {
                      const value = row.values[item.key];
                      if (value === null) return null;
                      const valueY = yForValue(value);
                      const top = Math.min(valueY, zeroY);
                      const height = Math.max(1, Math.abs(zeroY - valueY));
                      const label = pointLabel(bucketIndex, item);
                      return (
                        <rect
                          key={`${item.key}-${row.bucket.key}`}
                          x={groupLeft + seriesIndex * barWidth}
                          y={top}
                          width={barWidth * 0.86}
                          height={height}
                          rx="2"
                          fill={CHART_COLORS[item.colorToken].value}
                          fillOpacity={seriesOpacity(seriesIndex, series)}
                          tabIndex={0}
                          role={onPointClick ? 'button' : undefined}
                          aria-label={label}
                          onClick={onPointClick ? () => onPointClick(row.bucket.key, item.key) : undefined}
                          onKeyDown={
                            onPointClick
                              ? (event) => {
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    onPointClick(row.bucket.key, item.key);
                                  }
                                }
                              : undefined
                          }
                          onFocus={() => setActivePoint(label)}
                          onBlur={() => setActivePoint('')}
                          onMouseEnter={() => setActivePoint(label)}
                          onMouseLeave={() => setActivePoint('')}
                          className={
                            onPointClick
                              ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                              : 'cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                          }
                        >
                          <title>{label}</title>
                        </rect>
                      );
                    });
                  })}

                {kind === 'stacked-bar' &&
                  rows.map((row, bucketIndex) => {
                    const barWidth = Math.max(1, bucketWidth * 0.68);
                    let positiveBase = 0;
                    let negativeBase = 0;
                    return series.map((item, seriesIndex) => {
                      const value = row.values[item.key];
                      if (value === null) return null;
                      const previous = value >= 0 ? positiveBase : negativeBase;
                      if (value >= 0) positiveBase += value;
                      else negativeBase += value;
                      const next = value >= 0 ? positiveBase : negativeBase;
                      const previousY = yForValue(previous);
                      const nextY = yForValue(next);
                      const label = pointLabel(bucketIndex, item);
                      return (
                        <rect
                          key={`${item.key}-${row.bucket.key}`}
                          x={xForIndex(bucketIndex) - barWidth / 2}
                          y={Math.min(previousY, nextY)}
                          width={barWidth}
                          height={Math.max(1, Math.abs(previousY - nextY))}
                          fill={CHART_COLORS[item.colorToken].value}
                          fillOpacity={seriesOpacity(seriesIndex, series)}
                          tabIndex={0}
                          role={onPointClick ? 'button' : undefined}
                          aria-label={label}
                          onClick={onPointClick ? () => onPointClick(row.bucket.key, item.key) : undefined}
                          onKeyDown={
                            onPointClick
                              ? (event) => {
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    onPointClick(row.bucket.key, item.key);
                                  }
                                }
                              : undefined
                          }
                          onFocus={() => setActivePoint(label)}
                          onBlur={() => setActivePoint('')}
                          onMouseEnter={() => setActivePoint(label)}
                          onMouseLeave={() => setActivePoint('')}
                          className={
                            onPointClick
                              ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                              : 'cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                          }
                        >
                          <title>{label}</title>
                        </rect>
                      );
                    });
                  })}

                {rows.map(
                  (row, index) =>
                    visibleLabelIndexes.has(index) && (
                      <text
                        key={row.bucket.key}
                        x={xForIndex(index)}
                        y={HEIGHT - 14}
                        textAnchor="middle"
                        className="fill-muted-foreground text-[11px]"
                      >
                        {row.bucket.label}
                      </text>
                    ),
                )}
              </svg>
            </div>

            {activePoint && (
              <p className="mt-2 text-sm text-foreground" role="status" aria-live="polite">
                {activePoint}
              </p>
            )}

            <div className={showTable ? 'mt-4 overflow-x-auto rounded-xl border border-border/70' : 'sr-only'}>
              <table className="w-full border-collapse text-left text-xs">
                <caption className={showTable ? 'px-3 py-2 text-left font-semibold text-muted-foreground' : undefined}>
                  {title}
                </caption>
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Thời gian
                    </th>
                    {series.map((item) => (
                      <th key={item.key} scope="col" className="px-3 py-2 text-right font-semibold">
                        {item.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {rows.map((row) => (
                    <tr key={row.bucket.key} className="hover:bg-muted/30">
                      <th scope="row" className="px-3 py-2 font-medium text-foreground">
                        {row.bucket.label}
                      </th>
                      {series.map((item) => {
                        const val = row.values[item.key];
                        return (
                          <td key={item.key} className="px-3 py-2 text-right tabular-nums">
                            {val === null ? '—' : valueFormatter(val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
