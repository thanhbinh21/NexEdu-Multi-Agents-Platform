import { describe, expect, it } from 'vitest';
import {
  cleanCanonicalUrl,
  computeContentHash,
  generateExternalKey,
} from '../../src/modules/technology/pipeline/deduplicator.js';

describe('Technology Deduplicator & Canonical URL', () => {
  it('strips tracking query params but preserves semantic params', () => {
    const raw = 'https://example.com/blog/ai-update?utm_source=twitter&utm_medium=social&ref=newsletter&id=123';
    const cleaned = cleanCanonicalUrl(raw);
    expect(cleaned).toBe('https://example.com/blog/ai-update?id=123');
  });

  it('normalizes http to https and lowercases domain', () => {
    const raw = 'http://GitHub.com/Vercel/Next.js/';
    const cleaned = cleanCanonicalUrl(raw);
    expect(cleaned).toBe('https://github.com/Vercel/Next.js');
  });

  it('removes trailing slash from non-root paths and removes URL fragments', () => {
    const raw = 'https://nodejs.org/en/blog/release/v22.0.0/#features';
    const cleaned = cleanCanonicalUrl(raw);
    expect(cleaned).toBe('https://nodejs.org/en/blog/release/v22.0.0');
  });

  it('computes identical contentHash for normalized text with whitespace differences', () => {
    const hash1 = computeContentHash('https://example.com/1', 'Next.js 15 Released', 'A new release with Turbopack.');
    const hash2 = computeContentHash('https://example.com/1', '  next.js 15   released ', 'a new release   with turbopack.  ');
    expect(hash1).toBe(hash2);
  });

  it('computes different contentHash when content text changes', () => {
    const hash1 = computeContentHash('https://example.com/1', 'Next.js 15', 'Version A');
    const hash2 = computeContentHash('https://example.com/1', 'Next.js 15', 'Version B');
    expect(hash1).not.toBe(hash2);
  });

  it('generates consistent external keys', () => {
    const key = generateExternalKey('github:release', 'vercel/next.js:v15.0.0');
    expect(key).toBe('github:release:vercel/next.js:v15.0.0');
  });
});
