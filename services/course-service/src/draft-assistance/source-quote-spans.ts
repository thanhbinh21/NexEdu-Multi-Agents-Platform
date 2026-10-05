export type SourceQuoteSpanSource = {
  sourceId: string;
  version: string;
  locator?: string;
  excerpt: string;
  excerptHash: string;
};

export type SourceQuoteSpan = {
  spanId: string;
  sourceId: string;
  version: string;
  locator?: string;
  text: string;
};

const SENTENCE_BOUNDARY = /[.!?。！？]+[\])}'"’”]*(?:\s+|$)/gu;
const MIN_QUOTE_SPAN_LENGTH = 12;
const MAX_QUOTE_SPAN_LENGTH = 1_000;

function sentenceRanges(excerpt: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  let cursor = 0;
  for (const match of excerpt.matchAll(SENTENCE_BOUNDARY)) {
    const boundaryStart = match.index ?? cursor;
    const boundary = match[0];
    const end = boundaryStart + boundary.trimEnd().length;
    const contentStart = cursor + (excerpt.slice(cursor, end).match(/^\s*/u)?.[0].length ?? 0);
    const contentEnd = end - (excerpt.slice(contentStart, end).match(/\s*$/u)?.[0].length ?? 0);
    if (contentEnd > contentStart) ranges.push({ start: contentStart, end: contentEnd });
    cursor = boundaryStart + boundary.length;
  }
  const tail = excerpt.slice(cursor);
  const contentStart = cursor + (tail.match(/^\s*/u)?.[0].length ?? 0);
  const contentEnd = excerpt.length - (excerpt.slice(contentStart).match(/\s*$/u)?.[0].length ?? 0);
  if (contentEnd > contentStart) ranges.push({ start: contentStart, end: contentEnd });
  return ranges;
}

function splitRangeAtQuoteBoundaries(excerpt: string, range: { start: number; end: number }): Array<{ start: number; end: number }> {
  const result: Array<{ start: number; end: number }> = [];
  let start = range.start;

  while (range.end - start > MAX_QUOTE_SPAN_LENGTH) {
    const upperBound = Math.min(start + MAX_QUOTE_SPAN_LENGTH, range.end - MIN_QUOTE_SPAN_LENGTH);
    let chunkEnd = -1;
    let nextStart = -1;
    for (let index = upperBound; index > start + MIN_QUOTE_SPAN_LENGTH; index -= 1) {
      if (!/\s/u.test(excerpt[index]!)) continue;
      let candidateStart = index + 1;
      while (candidateStart < range.end && /\s/u.test(excerpt[candidateStart]!)) candidateStart += 1;
      if (candidateStart <= range.end - MIN_QUOTE_SPAN_LENGTH) {
        chunkEnd = index;
        nextStart = candidateStart;
        break;
      }
    }

    if (chunkEnd < 0) {
      chunkEnd = upperBound;
      if (chunkEnd < range.end
        && /[\uD800-\uDBFF]/u.test(excerpt[chunkEnd - 1]!)
        && /[\uDC00-\uDFFF]/u.test(excerpt[chunkEnd]!)) {
        chunkEnd -= 1;
      }
      nextStart = chunkEnd;
    }

    result.push({ start, end: chunkEnd });
    start = nextStart;
  }

  if (range.end > start) result.push({ start, end: range.end });
  return result;
}

/** Builds stable, bounded citation spans whose text is always a contiguous server-owned source excerpt. */
export function buildSourceQuoteSpans(sources: readonly SourceQuoteSpanSource[]): SourceQuoteSpan[] {
  const result: SourceQuoteSpan[] = [];
  for (const source of sources) {
    const ranges = sentenceRanges(source.excerpt);
    const grouped: Array<{ start: number; end: number }> = [];
    let pending: { start: number; end: number } | undefined;
    for (const range of ranges) {
      pending = pending ? { start: pending.start, end: range.end } : range;
      if (source.excerpt.slice(pending.start, pending.end).length >= MIN_QUOTE_SPAN_LENGTH) {
        grouped.push(pending);
        pending = undefined;
      }
    }
    if (pending) {
      const previous = grouped.at(-1);
      if (previous) previous.end = pending.end;
      else grouped.push(pending);
    }
    const bounded = grouped.flatMap((range) => splitRangeAtQuoteBoundaries(source.excerpt, range));
    bounded.forEach((range, index) => {
      const text = source.excerpt.slice(range.start, range.end);
      result.push({
        spanId: `${source.sourceId}:span:${source.excerptHash.slice(0, 16)}:${index + 1}`,
        sourceId: source.sourceId,
        version: source.version,
        ...(source.locator ? { locator: source.locator } : {}),
        text,
      });
    });
  }
  return result;
}
