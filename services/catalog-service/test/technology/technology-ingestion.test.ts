import { describe, expect, it } from 'vitest';
import { GenericRssAdapter } from '../../src/modules/technology/adapters/generic-rss.adapter.js';

describe('Technology ingestion feed parsing', () => {
  const adapter = new GenericRssAdapter();
  const fixedNow = new Date('2026-09-24T12:00:00.000Z');

  it('parses RSS metadata without copying the full article body', async () => {
    const rawRss = `
      <rss><channel><item>
        <guid>release-1</guid>
        <title>Release &amp; notes</title>
        <link>https://example.com/releases/1</link>
        <description><![CDATA[<p>Short <strong>summary</strong></p>]]></description>
        <pubDate>Tue, 22 Sep 2026 08:00:00 GMT</pubDate>
      </item></channel></rss>
    `;

    const candidates = await adapter.fetch(
      {
        id: 's1',
        key: 'test-rss',
        name: 'Test RSS',
        kind: 'RSS',
        endpoint: 'https://example.com/rss.xml',
        enabled: true,
        config: {},
      },
      {
        fetchAllowed: async () => ({ body: rawRss }),
        now: fixedNow,
      },
    );

    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      title: 'Release & notes',
      summary: 'Short summary',
      canonicalUrl: 'https://example.com/releases/1',
      itemType: 'ARTICLE',
    });
  });

  it('normalizes Atom entries and ignores malformed items', async () => {
    const rawAtom = `
      <feed xmlns="http://www.w3.org/2005/Atom">
        <entry><id>http://arxiv.org/abs/1</id><title>Paper one</title><link href="http://arxiv.org/abs/1" /><published>2026-09-22T08:00:00Z</published><summary>Abstract</summary></entry>
        <entry><title>Missing id</title></entry>
      </feed>
    `;

    const candidates = await adapter.fetch(
      {
        id: 's2',
        key: 'test-arxiv',
        name: 'arXiv Test',
        kind: 'ARXIV',
        endpoint: 'https://export.arxiv.org/api/query',
        enabled: true,
        config: {},
      },
      {
        fetchAllowed: async () => ({ body: rawAtom }),
        now: fixedNow,
      },
    );

    expect(candidates).toHaveLength(1);
    expect(candidates[0].canonicalUrl).toBe('https://arxiv.org/abs/1');
    expect(candidates[0].itemType).toBe('PAPER');
  });
});
