'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { AdminTimeBucket } from '@/lib/admin-time';
import { monotoneChartPath } from '@/lib/monotone-chart-path';

export type AdminTimeChartKind = 'line' | 'bar' | 'stacked-bar';
export type AdminTimeSeriesColorToken = 'primary' | 'success' | 'warning' | 'info' | 'destructive';

export interface AdminTimeSeries {
  key: string;
  label: string;
  colorToken: AdminTimeSeriesColorToken;
}

export interface AdminTimeSeriesDataPoint {
  bucketKey: string;
  values: Record<string, number>;
}

export interface AdminTimeSeriesChartProps {
  title: string;
  buckets: readonly AdminTimeBucket[];
  series: readonly AdminTimeSeries[];
  data: readonly AdminTimeSeriesDataPoint[];
  kind?: AdminTimeChartKind;
  presentation?: 'line' | 'area';
  description?: string;
  valueFormatter?: (value: number) => string;
  axisValueFormatter?: (value: number) => string;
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

function safeNumber(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function seriesOpacity(index: number, series: readonly AdminTimeSeries[]): number {
  const monochrome = series.every((item) => item.colorToken === series[0]?.colorToken);
  if (!monochrome || series.length <= 1) return 1;
  const opacity = series.length === 2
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
  valueFormatter = defaultValueFormatter,
  axisValueFormatter = valueFormatter,
}: AdminTimeSeriesChartProps) {
  const titleId = useId();
  const gradientId = `${titleId.replace(/:/g, '')}-gradient`;
  const plotRef = useRef<HTMLDivElement>(null);
  const [measuredWidth, setMeasuredWidth] = useState(WIDTH);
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
    return () => { observer.disconnect(); desktop.removeEventListener('change', update); };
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
    values: Object.fromEntries(series.map((item) => [item.key, safeNumber(dataByKey.get(bucket.key)?.[item.key])])),
  }));

  const allValues = rows.flatMap((row) => series.map((item) => row.values[item.key]));
  const stackedPositiveTotals = kind === 'stacked-bar'
    ? rows.map((row) => series.reduce((total, item) => total + Math.max(0, row.values[item.key]), 0))
    : [];
  const stackedNegativeTotals = kind === 'stacked-bar'
    ? rows.map((row) => series.reduce((total, item) => total + Math.min(0, row.values[item.key]), 0))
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
  const xForIndex = (index: number) => area && buckets.length > 1
    ? leftMargin + index * plotWidth / (buckets.length - 1)
    : leftMargin + index * bucketWidth + bucketWidth / 2;
  const labelCount = area ? Math.max(2, Math.floor(plotWidth / axisLabelWidth)) : 7;
  const labelStep = Math.max(1, Math.ceil(buckets.length / labelCount));
  const visibleLabelIndexes = new Set<number>();
  for (let index = 0; index < buckets.length; index += labelStep) visibleLabelIndexes.add(index);
  if (longAxisLabels) {
    const previousLabel = [...visibleLabelIndexes].at(-1);
    const lastIndex = buckets.length - 1;
    if (previousLabel !== undefined && previousLabel !== lastIndex && xForIndex(lastIndex) - xForIndex(previousLabel) < axisLabelWidth) {
      visibleLabelIndexes.delete(previousLabel);
    }
  }
  if (buckets.length > 0) visibleLabelIndexes.add(buckets.length - 1);
  const areaPaths = area ? series.map((item) => monotoneChartPath(rows.map((row, index) => ({ x: xForIndex(index), y: yForValue(row.values[item.key]) })))) : [];

  function pointLabel(bucketIndex: number, item: AdminTimeSeries): string {
    const row = rows[bucketIndex];
    return `${row.bucket.label} · ${item.label}: ${valueFormatter(row.values[item.key])}`;
  }

  return (
    <Card>
      <CardHeader className={area ? 'gap-3 pb-5 sm:flex-row sm:items-start sm:justify-between sm:space-y-0' : 'pb-3'}>
        <div className="min-w-0">
          <CardTitle className={area ? 'text-sm font-bold' : 'text-base'}>{title}</CardTitle>
          {description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {series.length > 0 && (
          <ul className={area ? 'flex shrink-0 flex-wrap gap-x-3 gap-y-2 text-xs text-muted-foreground sm:max-w-[55%] sm:justify-end' : 'flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground'} aria-label="Chú giải">
            {series.map((item, index) => (
              <li key={item.key} className="flex items-center gap-2">
                <span aria-hidden="true" style={{ opacity: seriesOpacity(index, series) }} className={`size-2.5 rounded-full ${CHART_COLORS[item.colorToken].swatchClass}`} />
                {item.label}
              </li>
            ))}
          </ul>
        )}
      </CardHeader>
      <CardContent>
        {buckets.length === 0 || series.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Chưa có số liệu cho khoảng thời gian này.</p>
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
                {area && <>
                  <defs>{series.map((item, index) => <linearGradient key={item.key} id={`${gradientId}-${index}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={CHART_COLORS[item.colorToken].value} stopOpacity="0.24" /><stop offset="100%" stopColor={CHART_COLORS[item.colorToken].value} stopOpacity="0" /></linearGradient>)}</defs>
                  {series.map((item, index) => <path key={item.key} d={`${areaPaths[index]} L ${xForIndex(rows.length - 1)} ${zeroY} L ${xForIndex(0)} ${zeroY} Z`} fill={`url(#${gradientId}-${index})`} aria-hidden="true" />)}
                </>}

                {Array.from({ length: Math.round((yMax - yMin) / tickStep) + 1 }, (_, index) => {
                  const value = yMax - tickStep * index;
                  const y = yForValue(value);
                  return (
                    <g key={`grid-${index}`}>
                      <line x1={leftMargin} x2={width - rightMargin} y1={y} y2={y} stroke="hsl(var(--border))" strokeWidth="1" />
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

                {kind === 'line' && series.map((item, seriesIndex) => {
                  const color = CHART_COLORS[item.colorToken].value;
                  const opacity = seriesOpacity(seriesIndex, series);
                  const path = area ? areaPaths[seriesIndex] : rows.map((row, index) => {
                    const command = index === 0 ? 'M' : 'L';
                    return `${command} ${xForIndex(index)} ${yForValue(row.values[item.key])}`;
                  }).join(' ');
                  return (
                    <g key={item.key}>
                      <path d={path} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                      {rows.map((row, index) => {
                        const label = pointLabel(index, item);
                        return (
                          <circle
                            key={`${item.key}-${row.bucket.key}`}
                            cx={xForIndex(index)}
                            cy={yForValue(row.values[item.key])}
                            r="3.5"
                            fill={color}
                            fillOpacity={opacity}
                            stroke={area ? 'hsl(var(--card))' : 'hsl(var(--background))'}
                            strokeWidth="2"
                            tabIndex={0}
                            aria-label={label}
                            onFocus={() => setActivePoint(label)}
                            onBlur={() => setActivePoint('')}
                            onMouseEnter={() => setActivePoint(label)}
                            onMouseLeave={() => setActivePoint('')}
                            className="cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <title>{label}</title>
                          </circle>
                        );
                      })}
                    </g>
                  );
                })}

                {kind === 'bar' && rows.map((row, bucketIndex) => {
                  const groupWidth = bucketWidth * 0.76;
                  const barWidth = Math.max(1, groupWidth / series.length);
                  const groupLeft = xForIndex(bucketIndex) - groupWidth / 2;
                  return series.map((item, seriesIndex) => {
                    const value = row.values[item.key];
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
                        aria-label={label}
                        onFocus={() => setActivePoint(label)}
                        onBlur={() => setActivePoint('')}
                        onMouseEnter={() => setActivePoint(label)}
                        onMouseLeave={() => setActivePoint('')}
                        className="cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <title>{label}</title>
                      </rect>
                    );
                  });
                })}

                {kind === 'stacked-bar' && rows.map((row, bucketIndex) => {
                  const barWidth = Math.max(1, bucketWidth * 0.68);
                  let positiveBase = 0;
                  let negativeBase = 0;
                  return series.map((item, seriesIndex) => {
                    const value = row.values[item.key];
                    const previous = value >= 0 ? positiveBase : negativeBase;
                    if (value >= 0) positiveBase += value;
                    else negativeBase += value;
                    const next = value >= 0 ? positiveBase : negativeBase;
                    const previousY = yForValue(previous);
                    const nextY = yForValue(next);
                    const label = `${row.bucket.label} · ${item.label}: ${valueFormatter(value)}`;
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
                        aria-label={label}
                        onFocus={() => setActivePoint(label)}
                        onBlur={() => setActivePoint('')}
                        onMouseEnter={() => setActivePoint(label)}
                        onMouseLeave={() => setActivePoint('')}
                        className="cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <title>{label}</title>
                      </rect>
                    );
                  });
                })}

                {rows.map((row, index) => visibleLabelIndexes.has(index) && (
                  <text
                    key={row.bucket.key}
                    x={xForIndex(index)}
                    y={HEIGHT - 14}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[11px]"
                  >
                    {row.bucket.label}
                  </text>
                ))}
              </svg>
            </div>

            {activePoint && (
              <p className="mt-2 text-sm text-foreground" role="status" aria-live="polite">
                {activePoint}
              </p>
            )}

            <table className="sr-only">
              <caption>{title}</caption>
              <thead>
                <tr>
                  <th scope="col">Thời gian</th>
                  {series.map((item) => <th key={item.key} scope="col">{item.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.bucket.key}>
                    <th scope="row">{row.bucket.label}</th>
                    {series.map((item) => <td key={item.key}>{valueFormatter(row.values[item.key])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </CardContent>
    </Card>
  );
}
