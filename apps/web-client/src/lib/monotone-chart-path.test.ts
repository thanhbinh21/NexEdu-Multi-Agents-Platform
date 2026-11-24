import { describe, expect, it } from 'vitest';
import { monotoneChartPath } from './monotone-chart-path';

describe('monotone chart path', () => {
  it('handles empty and single-point datasets without inventing another point', () => {
    expect(monotoneChartPath([])).toBe('');
    expect(monotoneChartPath([{ x: 12, y: 34 }])).toBe('M 12 34');
  });

  it('keeps exact observed endpoints including a flat zero series', () => {
    expect(monotoneChartPath([{ x: 0, y: 0 }, { x: 30, y: 0 }])).toBe('M 0 0 C 10 0 20 0 30 0');
    const path = monotoneChartPath([{ x: 5, y: 17 }, { x: 12, y: 29 }, { x: 32, y: 11 }]);
    expect(path.startsWith('M 5 17 ')).toBe(true);
    expect(path.endsWith('32 11')).toBe(true);
  });

  it.each([
    [12, 18, 15, 24, 29, 31, 36],
    [0, 0, 80, 0, 0, 2, 0],
    [70, 30, 29, 0, -20, -50, -50],
    [0, 1000, 1, 2, 900, 0, 0],
  ])('never exceeds either endpoint between observations: %j', (...values) => {
    const points = values.map((y, index) => ({ x: index * index + index, y }));
    const path = monotoneChartPath(points);
    const commands = path.split(' C ').slice(1).map((command) => command.split(' ').map(Number));
    expect(commands).toHaveLength(points.length - 1);
    commands.forEach(([x1, y1, x2, y2, x3, y3], index) => {
      const start = points[index];
      const end = points[index + 1];
      expect([x3, y3]).toEqual([end.x, end.y]);
      for (let step = 0; step <= 100; step += 1) {
        const t = step / 100;
        const value = (coordinate: 'x' | 'y', c1: number, c2: number, last: number) => (1 - t) ** 3 * start[coordinate] + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * last;
        expect(value('y', y1, y2, y3)).toBeGreaterThanOrEqual(Math.min(start.y, end.y) - 1e-9);
        expect(value('y', y1, y2, y3)).toBeLessThanOrEqual(Math.max(start.y, end.y) + 1e-9);
        expect(value('x', x1, x2, x3)).toBeGreaterThanOrEqual(start.x - 1e-9);
        expect(value('x', x1, x2, x3)).toBeLessThanOrEqual(end.x + 1e-9);
      }
    });
  });

  it('rejects invalid coordinates rather than rendering NaN or reversed segments', () => {
    expect(() => monotoneChartPath([{ x: 0, y: Number.NaN }])).toThrow(RangeError);
    expect(() => monotoneChartPath([{ x: 2, y: 1 }, { x: 2, y: 3 }])).toThrow(RangeError);
    expect(() => monotoneChartPath([{ x: 3, y: 1 }, { x: 2, y: 3 }])).toThrow(RangeError);
  });
});
