import { describe, expect, it } from 'vitest';
import { buildCreatorPerformanceScale, getCreatorPerformanceTickIndexes, monotoneCurvePath } from './creator-performance-chart';

function cubicSegments(path: string) {
  const values = path.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
  const segments: Array<{ x1: number; y1: number; x2: number; y2: number; x: number; y: number }> = [];
  for (let offset = 2; offset < values.length; offset += 6) {
    segments.push({
      x1: values[offset], y1: values[offset + 1],
      x2: values[offset + 2], y2: values[offset + 3],
      x: values[offset + 4], y: values[offset + 5],
    });
  }
  return segments;
}

describe('creator performance chart scale', () => {
  it('keeps a visible zero baseline and a nonzero axis for genuine zero activity', () => {
    expect(buildCreatorPerformanceScale([
      { enrollments: 0, contentStarts: 0 },
      { enrollments: 0, contentStarts: 0 },
    ])).toEqual({ maxValue: 1, ticks: [0, 1] });
  });

  it('covers equal counts with readable integer ticks', () => {
    const scale = buildCreatorPerformanceScale(Array.from({ length: 7 }, () => ({ enrollments: 5, contentStarts: 5 })));
    expect(scale.maxValue).toBeGreaterThanOrEqual(5);
    expect(scale.ticks[0]).toBe(0);
    expect(scale.ticks.at(-1)).toBe(scale.maxValue);
    expect(scale.ticks.every(Number.isInteger)).toBe(true);
  });

  it('selects no more than seven evenly distributed dates and includes both ends', () => {
    const indexes = getCreatorPerformanceTickIndexes(90);
    expect(indexes).toHaveLength(7);
    expect(indexes[0]).toBe(0);
    expect(indexes.at(-1)).toBe(89);
    expect(new Set(indexes).size).toBe(indexes.length);
  });
});

describe('creator performance chart smoothing', () => {
  it('handles empty, single, and two-point inputs without changing measured endpoints', () => {
    expect(monotoneCurvePath([])).toBe('');
    expect(monotoneCurvePath([{ x: 3, y: 2 }])).toBe('M 3 2');
    expect(monotoneCurvePath([{ x: 0, y: 1 }, { x: 6, y: 7 }])).toBe('M 0 1 C 2 3 4 5 6 7');
  });

  it('keeps flat zero runs exactly on the baseline', () => {
    const segments = cubicSegments(monotoneCurvePath([
      { x: 0, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 4 },
    ]));
    expect(segments.slice(0, 2).map(({ y1, y2, y }) => [y1, y2, y])).toEqual([[0, 0, 0], [0, 0, 0]]);
    expect(segments[0].x1).toBeCloseTo(2 / 3);
    expect(segments[0].x2).toBeCloseTo(4 / 3);
    expect(segments[1].x1).toBeCloseTo(2 + 1 / 3);
    expect(segments[1].x2).toBeCloseTo(2 + 2 / 3);
  });

  it('keeps peak and floor controls within each observed interval', () => {
    const points = [{ x: 0, y: 3 }, { x: 1, y: 5 }, { x: 2, y: 0 }, { x: 3, y: 4 }];
    const path = monotoneCurvePath(points);
    const segments = cubicSegments(path);

    expect(path.startsWith('M 0 3 C ')).toBe(true);
    expect(segments.map(({ x, y }) => ({ x, y }))).toEqual(points.slice(1));
    segments.forEach((segment, index) => {
      const [start, end] = [points[index], points[index + 1]];
      const min = Math.min(start.y, end.y);
      const max = Math.max(start.y, end.y);
      expect(segment.x1).toBeCloseTo(start.x + (end.x - start.x) / 3);
      expect(segment.x2).toBeCloseTo(end.x - (end.x - start.x) / 3);
      expect(segment.y1).toBeGreaterThanOrEqual(min);
      expect(segment.y1).toBeLessThanOrEqual(max);
      expect(segment.y2).toBeGreaterThanOrEqual(min);
      expect(segment.y2).toBeLessThanOrEqual(max);
    });
    expect(segments[0].y2).toBe(5);
    expect(segments[1].y1).toBe(5);
    expect(segments[1].y2).toBe(0);
    expect(segments[2].y1).toBe(0);
  });
});
