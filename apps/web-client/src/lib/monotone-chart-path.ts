export interface ChartPoint { x: number; y: number }

/** Cubic interpolation with shared, slope-limited tangents at observations. */
export function monotoneChartPath(points: readonly ChartPoint[]): string {
  points.forEach((point, index) => {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || (index > 0 && point.x <= points[index - 1].x)) {
      throw new RangeError('Chart points must be finite with strictly increasing x coordinates.');
    }
  });
  if (points.length === 0) return '';
  const slopes = points.slice(1).map((point, index) => (point.y - points[index].y) / (point.x - points[index].x));
  const tangents = points.map((_, index) => {
    if (index === 0) return slopes[0] ?? 0;
    if (index === points.length - 1) return slopes[index - 1];
    const previous = slopes[index - 1];
    const next = slopes[index];
    // A turning point has zero tangent. Otherwise cap its magnitude by both
    // adjacent secants, keeping every Bezier control inside its endpoint range.
    return Math.sign(previous) === Math.sign(next)
      ? Math.sign(previous) * Math.min(Math.abs(previous), Math.abs(next))
      : 0;
  });
  const segments = points.slice(1).map((point, index) => {
    const start = points[index];
    const third = (point.x - start.x) / 3;
    return `C ${start.x + third} ${start.y + tangents[index] * third} ${point.x - third} ${point.y - tangents[index + 1] * third} ${point.x} ${point.y}`;
  });
  return [`M ${points[0].x} ${points[0].y}`, ...segments].join(' ');
}
