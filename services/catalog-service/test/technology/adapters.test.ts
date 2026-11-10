import { describe, expect, it } from 'vitest';
import { GithubReleaseAdapter } from '../../src/modules/technology/adapters/github-release.adapter.js';
import { GithubTrendingAdapter } from '../../src/modules/technology/adapters/github-trending.adapter.js';
import { AiOfficialBlogAdapter } from '../../src/modules/technology/adapters/ai-official-blog.adapter.js';
import { GenericRssAdapter } from '../../src/modules/technology/adapters/generic-rss.adapter.js';
import type { FetchContext, TechnologySourceRecord } from '../../src/modules/technology/types/technology.types.js';

describe('Technology Source Adapters', () => {
  const fixedNow = new Date('2026-09-24T12:00:00.000Z');

  describe('GithubReleaseAdapter', () => {
    const adapter = new GithubReleaseAdapter();

    it('parses GitHub release payload into CanonicalItemCandidate', async () => {
      const mockReleases = [
        {
          tag_name: 'v15.0.0',
          name: 'Next.js 15.0.0',
          html_url: 'https://github.com/vercel/next.js/releases/tag/v15.0.0?utm_source=github',
          body: 'Turbopack is now stable for dev and build.',
          published_at: '2026-09-23T10:00:00Z',
        },
      ];

      const source: TechnologySourceRecord = {
        id: 's1',
        key: 'github-nextjs',
        name: 'Next.js Releases',
        kind: 'GITHUB_RELEASE',
        endpoint: 'https://api.github.com/repos/vercel/next.js/releases',
        enabled: true,
        config: { repository: 'vercel/next.js', vendor: 'Vercel', technologyKeys: ['Next.js', 'React'] },
      };

      const context: FetchContext = {
        fetchAllowed: async () => ({ body: JSON.stringify(mockReleases) }),
        now: fixedNow,
      };

      const candidates = await adapter.fetch(source, context);

      expect(candidates).toHaveLength(1);
      const item = candidates[0];
      expect(item.externalKey).toBe('github:release:vercel/next.js:v15.0.0');
      expect(item.itemType).toBe('LIBRARY_RELEASE');
      expect(item.canonicalUrl).toBe('https://github.com/vercel/next.js/releases/tag/v15.0.0');
      expect(item.vendor).toBe('Vercel');
      expect(item.repository).toBe('vercel/next.js');
      expect(item.tags).toContain('Next.js');
    });

    it('returns empty array when source returns 304 notModified', async () => {
      const source: TechnologySourceRecord = {
        id: 's1',
        key: 'github-nextjs',
        name: 'Next.js Releases',
        kind: 'GITHUB_RELEASE',
        endpoint: 'https://api.github.com/repos/vercel/next.js/releases',
        enabled: true,
        config: {},
      };
      const context: FetchContext = {
        fetchAllowed: async () => ({ body: '', notModified: true }),
        now: fixedNow,
      };
      const candidates = await adapter.fetch(source, context);
      expect(candidates).toHaveLength(0);
    });
  });

  describe('GithubTrendingAdapter', () => {
    const adapter = new GithubTrendingAdapter();

    it('parses repository items and computes velocity', async () => {
      const mockSearchPayload = {
        items: [
          {
            full_name: 'astral-sh/uv',
            html_url: 'https://github.com/astral-sh/uv?ref=trending',
            description: 'An extremely fast Python package and project manager, written in Rust.',
            stargazers_count: 32000,
            forks_count: 1200,
            stars_today: 450,
            language: 'Rust',
            pushed_at: '2026-09-24T08:00:00Z',
          },
        ],
      };

      const source: TechnologySourceRecord = {
        id: 's2',
        key: 'github-trending',
        name: 'GitHub Trending',
        kind: 'GITHUB_TRENDING',
        endpoint: 'https://api.github.com/search/repositories',
        enabled: true,
        config: {},
      };

      const context: FetchContext = {
        fetchAllowed: async () => ({ body: JSON.stringify(mockSearchPayload) }),
        now: fixedNow,
      };

      const candidates = await adapter.fetch(source, context);
      expect(candidates).toHaveLength(1);
      const repo = candidates[0];
      expect(repo.externalKey).toBe('github:repo:astral-sh/uv');
      expect(repo.itemType).toBe('REPOSITORY');
      expect(repo.stars).toBe(32000);
      expect(repo.starsDelta24h).toBe(450);
      expect(repo.primaryLanguage).toBe('Rust');
      expect(repo.canonicalUrl).toBe('https://github.com/astral-sh/uv');
    });
  });

  describe('AiOfficialBlogAdapter', () => {
    const adapter = new AiOfficialBlogAdapter();

    it('parses RSS feed and tags AI model releases appropriately', async () => {
      const mockRssXml = `
        <rss version="2.0">
          <channel>
            <title>OpenAI News</title>
            <item>
              <title>Introducing GPT-4.5: Next Frontier Model</title>
              <link>https://openai.com/news/introducing-gpt-4-5?utm_source=twitter</link>
              <guid>https://openai.com/news/introducing-gpt-4-5</guid>
              <description>A new frontier model with enhanced reasoning and multimodal capabilities.</description>
              <pubDate>Thu, 24 Sep 2026 09:00:00 GMT</pubDate>
            </item>
          </channel>
        </rss>
      `;

      const source: TechnologySourceRecord = {
        id: 's3',
        key: 'openai-blog',
        name: 'OpenAI News',
        kind: 'AI_OFFICIAL',
        endpoint: 'https://openai.com/news/rss.xml',
        enabled: true,
        config: { vendor: 'OpenAI' },
      };

      const context: FetchContext = {
        fetchAllowed: async () => ({ body: mockRssXml }),
        now: fixedNow,
      };

      const candidates = await adapter.fetch(source, context);
      expect(candidates).toHaveLength(1);
      const item = candidates[0];
      expect(item.itemType).toBe('MODEL_RELEASE');
      expect(item.vendor).toBe('OpenAI');
      expect(item.canonicalUrl).toBe('https://openai.com/news/introducing-gpt-4-5');
      expect(item.tags).toContain('Model Release');
    });

    it('does not classify generic announcing language as a model release or invent model benefits', async () => {
      const source: TechnologySourceRecord = {
        id: 's-generic', key: 'openai-blog', name: 'OpenAI News', kind: 'AI_OFFICIAL',
        endpoint: 'https://openai.com/news/rss.xml', enabled: true, config: { vendor: 'OpenAI' },
      };
      const context: FetchContext = {
        fetchAllowed: async () => ({ body: '<rss><channel><item><title>Introducing a new robotics research program</title><link>https://openai.com/news/robotics</link><guid>robotics</guid><description>Details from the official announcement.</description><pubDate>Thu, 24 Sep 2026 09:00:00 GMT</pubDate></item></channel></rss>' }),
        now: fixedNow,
      };

      const [item] = await adapter.fetch(source, context);

      expect(item.itemType).toBe('ARTICLE');
      expect(item.whatItDoes).toBe('Details from the official announcement.');
      expect(item.keyFeatures).toEqual([]);
      expect(item.useCases).toEqual([]);
    });

    it('drops entries with missing or future publication dates instead of dating them as now', async () => {
      const source: TechnologySourceRecord = {
        id: 's-date', key: 'openai-blog', name: 'OpenAI News', kind: 'AI_OFFICIAL',
        endpoint: 'https://openai.com/news/rss.xml', enabled: true, config: { vendor: 'OpenAI' },
      };
      const context: FetchContext = {
        fetchAllowed: async () => ({ body: '<rss><channel><item><title>Undated announcement</title><link>https://openai.com/news/undated</link><guid>undated</guid></item><item><title>Future announcement</title><link>https://openai.com/news/future</link><guid>future</guid><pubDate>Mon, 01 Jan 2035 00:00:00 GMT</pubDate></item></channel></rss>' }),
        now: fixedNow,
      };

      expect(await adapter.fetch(source, context)).toEqual([]);
    });
  });

  describe('GenericRssAdapter', () => {
    const adapter = new GenericRssAdapter();

    it('parses arXiv atom entries as PAPER', async () => {
      const mockAtomXml = `
        <feed xmlns="http://www.w3.org/2005/Atom">
          <entry>
            <id>http://arxiv.org/abs/2609.12345v1</id>
            <title>Scaling Test-Time Compute in Mathematical Reasoning</title>
            <link href="http://arxiv.org/abs/2609.12345v1" />
            <published>2026-09-24T05:00:00Z</published>
            <summary>We investigate compute allocation strategies during inference.</summary>
          </entry>
        </feed>
      `;

      const source: TechnologySourceRecord = {
        id: 's4',
        key: 'arxiv-cs-ai',
        name: 'arXiv cs.AI',
        kind: 'ARXIV',
        endpoint: 'https://export.arxiv.org/api/query',
        enabled: true,
        config: { technologyKeys: ['AI', 'Research'] },
      };

      const context: FetchContext = {
        fetchAllowed: async () => ({ body: mockAtomXml }),
        now: fixedNow,
      };

      const candidates = await adapter.fetch(source, context);
      expect(candidates).toHaveLength(1);
      expect(candidates[0].itemType).toBe('PAPER');
      expect(candidates[0].canonicalUrl).toBe('https://arxiv.org/abs/2609.12345v1');
    });
  });
});
