import { describe, expect, it } from 'vitest';
import { extractStructuredReadme } from '../../src/technology/pipeline/readme-extractor.js';
import { detectReleaseType, extractNotableChanges } from '../../src/technology/pipeline/release-extractor.js';
import { calculateRankScore, computeVelocityScore } from '../../src/technology/pipeline/ranking.js';
import { enrichCandidate, deterministicEnrich } from '../../src/technology/pipeline/enricher.js';
import { AiOfficialBlogAdapter } from '../../src/technology/adapters/ai-official-blog.adapter.js';
import { GenericRssAdapter } from '../../src/technology/adapters/generic-rss.adapter.js';
import type { CanonicalItemCandidate, FetchContext, TechnologySourceRecord } from '../../src/technology/types/technology.types.js';

describe('Enhanced Technology Radar Ingestion & Presentation Requirements', () => {
  const fixedNow = new Date('2026-09-24T12:00:00.000Z');

  // 1. Hot repository với starsDelta7d > 10000
  it('handles hot repository with starsDelta7d > 10000 and calculates peak velocity', () => {
    const summary = extractStructuredReadme(
      '# SuperLLM\n\nA blazingly fast inference engine for edge devices.\n\n- Zero-latency startup\n- Quantization support',
      {
        fullName: 'org/super-llm',
        starsDelta7d: 12500,
        starsDelta24h: 1800,
        primaryLanguage: 'C++',
        topics: ['llm', 'inference'],
      },
    );

    expect(summary.whyTrending).toContain('12.500 stars');
    expect(summary.whatItDoes).toContain('inference engine');
    expect(summary.keyFeatures).toContain('Zero-latency startup');

    const velocityScore = computeVelocityScore(
      {
        itemType: 'REPOSITORY',
        publishedAt: new Date('2026-09-20T00:00:00.000Z'),
        starsDelta7d: 12500,
        starsDelta24h: 1800,
      },
      fixedNow,
    );
    expect(velocityScore).toBeGreaterThanOrEqual(30); // Max velocity score
  });

  // 2. Old repository nhưng vừa trending
  it('ranks old repository with high velocity above stagnant old high-star repository', () => {
    const publishedThreeYearsAgo = new Date('2023-01-01T00:00:00.000Z');

    const trendingOldRepoScore = calculateRankScore(
      {
        itemType: 'REPOSITORY',
        publishedAt: publishedThreeYearsAgo,
        stars: 15000,
        starsDelta7d: 6500,
        starsDelta24h: 900,
        trustLevel: 'SECONDARY',
      },
      fixedNow,
    );

    const stagnantOldRepoScore = calculateRankScore(
      {
        itemType: 'REPOSITORY',
        publishedAt: publishedThreeYearsAgo,
        stars: 200000,
        starsDelta7d: 10,
        starsDelta24h: 1,
        trustLevel: 'SECONDARY',
      },
      fixedNow,
    );

    expect(trendingOldRepoScore).toBeGreaterThan(stagnantOldRepoScore);
  });

  // 3. README changed vs unchanged
  it('detects README hash changes and produces stable hash when content is identical', () => {
    const metadata = { fullName: 'vercel/next.js', starsDelta7d: 500 };
    const readmeA = '# Next.js\nThe React Framework for the Web.';
    const readmeB = '# Next.js\nThe React Framework for Production with Turbopack.';

    const summary1 = extractStructuredReadme(readmeA, metadata);
    const summary2 = extractStructuredReadme(readmeA, metadata);
    const summary3 = extractStructuredReadme(readmeB, metadata);

    expect(summary1.readmeHash).toBe(summary2.readmeHash);
    expect(summary1.readmeHash).not.toBe(summary3.readmeHash);
    expect(summary3.whatItDoes).toContain('Turbopack');
  });

  // 4. Canary release detection & formatting
  it('detects CANARY release and formats notable changes without commit hashes or raw PRs', () => {
    const rawBody = `
      - Fix hydration issue in streaming (#78901) by @contributor (abcdef1)
      - Bump internal react compiler to 19.1
      - chore: update CI workflows
    `;
    const release = extractNotableChanges(rawBody, 'Next.js', 'v16.0.0-canary.15');

    expect(release.releaseType).toBe('CANARY');
    expect(release.impact).toContain('thử nghiệm');
    expect(release.notableChanges.length).toBeGreaterThanOrEqual(1);
    // Ensure raw hashes and PR tags are stripped
    expect(release.notableChanges[0]).not.toContain('abcdef1');
    expect(release.notableChanges[0]).not.toContain('(#78901)');
    expect(release.notableChanges[0]).not.toContain('@contributor');
  });

  // 5. Security release detection
  it('detects SECURITY release from CVE mention and creates urgent impact statement', () => {
    const rawBody = `
      This release fixes CVE-2026-9999 critical prototype pollution vulnerability in query parsing.
      - Backport fix for CVE-2026-9999
    `;
    const release = extractNotableChanges(rawBody, 'Express', 'v4.20.1');

    expect(release.releaseType).toBe('SECURITY');
    expect(release.impact).toContain('lỗ hổng bảo mật');
  });

  // 6. Model release extraction
  it('identifies MODEL_RELEASE and provides capabilities from AI official source', async () => {
    const adapter = new AiOfficialBlogAdapter();
    const source: TechnologySourceRecord = {
      id: 's-ai',
      key: 'anthropic-feed',
      name: 'Anthropic News',
      kind: 'AI_OFFICIAL',
      endpoint: 'https://www.anthropic.com/feed.xml',
      enabled: true,
      config: { vendor: 'Anthropic' },
    };

    const xml = `
      <feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <id>https://www.anthropic.com/news/claude-3-7-sonnet</id>
          <title>Introducing Claude 3.7 Sonnet and hybrid reasoning</title>
          <link href="https://www.anthropic.com/news/claude-3-7-sonnet" />
          <updated>2026-09-24T08:00:00Z</updated>
          <summary>Our first hybrid model capable of instantaneous responses and extended reasoning.</summary>
        </entry>
      </feed>
    `;

    const context: FetchContext = {
      fetchAllowed: async () => ({ body: xml }),
      now: fixedNow,
    };

    const candidates = await adapter.fetch(source, context);
    expect(candidates).toHaveLength(1);
    const candidate = candidates[0];
    expect(candidate.itemType).toBe('MODEL_RELEASE');
    expect(candidate.vendor).toBe('Anthropic');
    expect(candidate.keyFeatures?.length).toBeGreaterThan(0);
    expect(candidate.useCases?.length).toBeGreaterThan(0);
  });

  // 7. Research article extraction
  it('extracts research paper with primary finding from arXiv', async () => {
    const adapter = new GenericRssAdapter();
    const source: TechnologySourceRecord = {
      id: 's-arxiv',
      key: 'arxiv-ai',
      name: 'arXiv AI',
      kind: 'ARXIV',
      endpoint: 'https://export.arxiv.org/api/query',
      enabled: true,
      config: {},
    };

    const xml = `
      <feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <id>http://arxiv.org/abs/2609.99999</id>
          <title>Attention Over Long Contexts With Bounded Memory</title>
          <link href="http://arxiv.org/abs/2609.99999" />
          <published>2026-09-24T00:00:00Z</published>
          <summary>We present a novel linear attention algorithm achieving 10x throughput.</summary>
        </entry>
      </feed>
    `;

    const context: FetchContext = {
      fetchAllowed: async () => ({ body: xml }),
      now: fixedNow,
    };

    const candidates = await adapter.fetch(source, context);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].itemType).toBe('PAPER');
    expect(candidates[0].primaryFinding).toContain('linear attention algorithm');
  });

  // 8. Missing README handling
  it('gracefully handles missing README by falling back to repository description', () => {
    const summary = extractStructuredReadme(undefined, {
      fullName: 'org/minimal-tool',
      description: 'A lightweight CLI utility for monitoring ports without dependencies.',
      primaryLanguage: 'Go',
    });

    expect(summary.readmeHash).toBeDefined();
    expect(summary.whatItDoes).toContain('monitoring ports');
    expect(summary.useCases).toContain('Phát triển và tích hợp với hệ sinh thái Go');
  });

  // 9. Missing stars velocity handling
  it('handles missing stars velocity safely without NaN', () => {
    const score = computeVelocityScore(
      {
        itemType: 'REPOSITORY',
        publishedAt: new Date('2026-09-20T00:00:00.000Z'),
        starsDelta24h: undefined,
        starsDelta7d: undefined,
        stars: 50,
      },
      fixedNow,
    );

    expect(score).toBe(0);
    expect(Number.isNaN(score)).toBe(false);
  });

  // 10. AI enrichment disabled
  it('operates reliably with deterministic fallback when AI enrichment is disabled', async () => {
    const previousEnv = process.env.TECH_RADAR_AI_ENRICHMENT_ENABLED;
    process.env.TECH_RADAR_AI_ENRICHMENT_ENABLED = 'false';

    const candidate: CanonicalItemCandidate = {
      externalKey: 'github:repo:astral-sh/uv',
      itemType: 'REPOSITORY',
      title: 'astral-sh/uv',
      summary: 'Fast Python package manager',
      canonicalUrl: 'https://github.com/astral-sh/uv',
      publishedAt: fixedNow,
      primaryLanguage: 'Rust',
      starsDelta24h: 300,
      tags: ['Python', 'Rust'],
      provenance: { sourceKey: 'github', sourceUrl: 'https://github.com/astral-sh/uv', fetchedAt: fixedNow.toISOString() },
    };

    const enriched = await enrichCandidate(candidate);
    expect(enriched.summary).toBe('Fast Python package manager');
    expect(enriched.whyItMatters).toContain('mã nguồn mở');
    expect(enriched.useCases).toContain('Ứng dụng trong các dự án dùng Rust');

    process.env.TECH_RADAR_AI_ENRICHMENT_ENABLED = previousEnv;
  });
});
