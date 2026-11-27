import { describe, expect, it } from 'vitest';
import {
  buildSegmentedAreaPaths,
  buildSegmentedLinePath,
  isFiniteObservation,
  splitFiniteSegments,
} from './AdminTimeSeriesChart';

describe('AdminTimeSeriesChart null-gap handling', () => {
  it('distinguishes 0 from null/undefined/NaN observations', () => {
    expect(isFiniteObservation(0)).toBe(true);
    expect(isFiniteObservation(42)).toBe(true);
    expect(isFiniteObservation(null)).toBe(false);
    expect(isFiniteObservation(undefined)).toBe(false);
    expect(isFiniteObservation(Number.NaN)).toBe(false);
  });

  it('splits contiguous segments at null gaps instead of bridging across missing buckets', () => {
    const points = [
      { x: 10, y: 100 },
      { x: 20, y: 80 },
      null,
      { x: 40, y: 60 },
      { x: 50, y: 40 },
    ];

    const segments = splitFiniteSegments(points);
    expect(segments).toHaveLength(2);
    expect(segments[0]).toEqual([
      { x: 10, y: 100 },
      { x: 20, y: 80 },
    ]);
    expect(segments[1]).toEqual([
      { x: 40, y: 60 },
      { x: 50, y: 40 },
    ]);

    const linePath = buildSegmentedLinePath(points);
    expect(linePath).toBe('M 10 100 L 20 80 M 40 60 L 50 40');
  });

  it('closes each contiguous area segment independently without bridging gaps', () => {
    const points = [
      { x: 10, y: 100 },
      { x: 20, y: 80 },
      null,
      { x: 40, y: 60 },
      { x: 50, y: 40 },
    ];

    const areas = buildSegmentedAreaPaths(points, 200);
    expect(areas).toHaveLength(2);
    expect(areas[0].areaPath).toContain('L 20 200 L 10 200 Z');
    expect(areas[1].areaPath).toContain('L 50 200 L 40 200 Z');
  });
});
