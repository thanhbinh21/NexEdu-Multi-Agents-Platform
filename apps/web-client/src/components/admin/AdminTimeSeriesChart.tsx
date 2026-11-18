'use client';

import { useId, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { AdminTimeBucket } from '@/lib/admin-time';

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
  valueFormatter?: (value: number) => string;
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
  valueFormatter = defaultValueFormatter,
}: AdminTimeSeriesChartProps) {
  const titleId = useId();
  const [activePoint, setActivePoint] = useState('');
  const plotWidth = WIDTH - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const plotBottom = MARGIN.top + plotHeight;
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
  const xForIndex = (index: number) => MARGIN.left + index * bucketWidth + bucketWidth / 2;
  const labelStep = Math.max(1, Math.ceil(buckets.length / 7));
  const visibleLabelIndexes = new Set<number>();
  for (let index = 0; index < buckets.length; index += labelStep) visibleLabelIndexes.add(index);
  if (buckets.length > 0) visibleLabelIndexes.add(buckets.length - 1);

  function pointLabel(bucketIndex: number, item: AdminTimeSeries): string {
    const row = rows[bucketIndex];
    return `${row.bucket.label} · ${item.label}: ${valueFormatter(row.values[item.key])}`;
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        {series.length > 0 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground" aria-label="Chú giải">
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
            <div className="overflow-x-auto" role="group" aria-label={`Biểu đồ ${title}`}>
              <svg
                className="h-[260px] w-full min-w-[640px]"
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                role="img"
                aria-labelledby={titleId}
              >
                <title id={titleId}>{title}</title>

                {Array.from({ length: Math.round((yMax - yMin) / tickStep) + 1 }, (_, index) => {
                  const value = yMax - tickStep * index;
                  const y = yForValue(value);
                  return (
                    <g key={`grid-${index}`}>
                      <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y} y2={y} stroke="hsl(var(--border))" strokeWidth="1" />
                      <text x={MARGIN.left - 8} y={y + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
                        {valueFormatter(value)}
                      </text>
                    </g>
                  );
                })}

                <line
                  x1={MARGIN.left}
                  x2={WIDTH - MARGIN.right}
                  y1={zeroY}
                  y2={zeroY}
                  stroke="hsl(var(--border-strong, var(--border)))"
                  strokeWidth="1"
                />

                {kind === 'line' && series.map((item, seriesIndex) => {
                  const color = CHART_COLORS[item.colorToken].value;
                  const opacity = seriesOpacity(seriesIndex, series);
                  const path = rows.map((row, index) => {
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
                            stroke="hsl(var(--background))"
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
