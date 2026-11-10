import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { buildSourceQuoteSpans } from '../../src/modules/creator-assistance/draft-assistance/source-quote-spans.js';

function source(excerpt: string, locator?: string) {
  const sourceId = crypto.createHash('sha256').update('source:' + excerpt).digest('hex');
  return {
    sourceId,
    version: 'v1',
    ...(locator ? { locator } : {}),
    excerpt,
    excerptHash: crypto.createHash('sha256').update(excerpt).digest('hex'),
  };
}

describe('server-owned source quote spans', () => {
  it('returns stable bounded spans that are exact contiguous source text', () => {
    const excerpt = 'Clients send one request. The server stores its reservation first. Then it calls the provider.';
    const pinned = source(excerpt, 'section 4');
    const first = buildSourceQuoteSpans([pinned]);
    const second = buildSourceQuoteSpans([pinned]);

    expect(first).toEqual(second);
    expect(first.length).toBeGreaterThan(1);
    expect(first.every((span) => span.text.length >= 12 && span.text.length <= 1_000)).toBe(true);
    expect(first.every((span) => excerpt.includes(span.text))).toBe(true);
    expect(first.every((span) => span.sourceId === pinned.sourceId && span.version === pinned.version && span.locator === 'section 4')).toBe(true);
    expect(first[0]!.spanId).toContain(pinned.excerptHash.slice(0, 16));
  });

  it('keeps long source sentences within the public citation bound', () => {
    const excerpt = 'The server verifies a request reservation before contacting the provider while preserving the approved source snapshot and preventing retries with changed content. '.repeat(8).trim();
    const spans = buildSourceQuoteSpans([source(excerpt)]);

    expect(spans.length).toBeGreaterThan(1);
    expect(spans.every((span) => span.text.length >= 12 && span.text.length <= 1_000)).toBe(true);
    expect(spans.every((span) => excerpt.includes(span.text))).toBe(true);
  });
});
