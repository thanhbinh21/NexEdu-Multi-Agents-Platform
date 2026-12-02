type DailyPerformanceCounts = { enrollments: number; contentStarts: number };
export type ChartCoordinate = Readonly<{ x: number; y: number }>;

function sign(value: number) {
  return value === 0 ? 0 : value > 0 ? 1 : -1;
}

function endpointTangent(firstWidth: number, secondWidth: number, firstSlope: number, secondSlope: number) {
  if (firstSlope === 0) return 0;
  let tangent = ((2 * firstWidth + secondWidth) * firstSlope - firstWidth * secondSlope)
    / (firstWidth + secondWidth);
  if (sign(tangent) !== sign(firstSlope)) return 0;
  if (sign(firstSlope) !== sign(secondSlope) && Math.abs(tangent) > 3 * Math.abs(firstSlope)) {
    tangent = 3 * firstSlope;
  }
  return tangent;
}

/** Creates a shape-preserving cubic Hermite curve through every supplied point. */
export function monotoneCurvePath(points: readonly ChartCoordinate[]) {
  if (points.length === 0) return '';
  const format = (value: number) => Object.is(value, -0) ? '0' : String(value);
  const move = `M ${format(points[0].x)} ${format(points[0].y)}`;
  if (points.length === 1) return move;

  const widths = points.slice(0, -1).map((point, index) => points[index + 1].x - point.x);
  const slopes = points.slice(0, -1).map((point, index) => (points[index + 1].y - point.y) / widths[index]);
  const tangents = Array<number>(points.length).fill(0);

  if (points.length === 2) {
    tangents[0] = slopes[0];
    tangents[1] = slopes[0];
  } else {
    tangents[0] = endpointTangent(widths[0], widths[1], slopes[0], slopes[1]);
    const last = slopes.length - 1;
    tangents[tangents.length - 1] = endpointTangent(
      widths[last], widths[last - 1], slopes[last], slopes[last - 1],
    );

    for (let index = 1; index < points.length - 1; index += 1) {
      const previousSlope = slopes[index - 1];
      const nextSlope = slopes[index];
      if (previousSlope === 0 || nextSlope === 0 || sign(previousSlope) !== sign(nextSlope)) continue;

      const previousWidth = widths[index - 1];
      const nextWidth = widths[index];
      const firstWeight = 2 * nextWidth + previousWidth;
      const secondWeight = nextWidth + 2 * previousWidth;
      tangents[index] = (firstWeight + secondWeight)
        / (firstWeight / previousSlope + secondWeight / nextSlope);
    }

    // Limit each segment so its Bezier control points remain between the measured endpoints.
    for (let index = 0; index < slopes.length; index += 1) {
      const slope = slopes[index];
      if (slope === 0) {
        tangents[index] = 0;
        tangents[index + 1] = 0;
        continue;
      }

      let firstRatio = tangents[index] / slope;
      let secondRatio = tangents[index + 1] / slope;
      if (firstRatio < 0) {
        tangents[index] = 0;
        firstRatio = 0;
      }
      if (secondRatio < 0) {
        tangents[index + 1] = 0;
        secondRatio = 0;
      }

      const ratioLength = Math.hypot(firstRatio, secondRatio);
      if (ratioLength > 3) {
        const factor = 3 / ratioLength;
        tangents[index] = factor * firstRatio * slope;
        tangents[index + 1] = factor * secondRatio * slope;
      }
    }
  }

  const segments = slopes.map((_, index) => {
    const start = points[index];
    const end = points[index + 1];
    const width = widths[index];
    const firstControlX = start.x + width / 3;
    const secondControlX = end.x - width / 3;
    const firstControlY = start.y + (tangents[index] * width) / 3;
    const secondControlY = end.y - (tangents[index + 1] * width) / 3;
    return `C ${format(firstControlX)} ${format(firstControlY)} ${format(secondControlX)} ${format(secondControlY)} ${format(end.x)} ${format(end.y)}`;
  });

  return `${move} ${segments.join(' ')}`;
}

export function buildCreatorPerformanceScale(points: readonly DailyPerformanceCounts[]) {
  const observedMaximum = points.reduce(
    (maximum, point) => Math.max(maximum, point.enrollments, point.contentStarts),
    0,
  );

  if (observedMaximum === 0) return { maxValue: 1, ticks: [0, 1] };

  const targetStep = observedMaximum / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const normalized = targetStep / magnitude;
  const niceFraction = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = Math.max(1, niceFraction * magnitude);
  const maxValue = Math.ceil(observedMaximum / step) * step;
  const ticks: number[] = [];

  for (let tick = 0; tick <= maxValue; tick += step) ticks.push(tick);
  return { maxValue, ticks };
}

export function getCreatorPerformanceTickIndexes(pointCount: number, maxTicks = 7) {
  if (pointCount <= 0 || maxTicks <= 0) return [];
  if (pointCount <= maxTicks) return Array.from({ length: pointCount }, (_, index) => index);
  if (maxTicks === 1) return [0];
  return Array.from({ length: maxTicks }, (_, index) => Math.round((index * (pointCount - 1)) / (maxTicks - 1)));
}
