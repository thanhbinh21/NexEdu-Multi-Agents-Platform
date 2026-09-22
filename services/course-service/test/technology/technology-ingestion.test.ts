import { describe, expect, it } from 'vitest';
import { parseFeedItems } from '../../src/technology/technology-ingestion.service.js';

describe('Technology ingestion feed parsing', () => {
  it('parses RSS metadata without copying the full article body', () => {
    const items = parseFeedItems(`
      <rss><channel><item>
        <guid>release-1</guid>
        <title>Release &amp; notes</title>
        <link>https://example.com/releases/1</link>
        <description><![CDATA[<p>Short <strong>summary</strong></p>]]></description>
        <pubDate>Tue, 22 Sep 2026 08:00:00 GMT</pubDate>
      </item></channel></rss>
    `, 'RSS');

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      externalId: 'release-1',
      title: 'Release & notes',
      summary: 'Short summary',
      sourceUrl: 'https://example.com/releases/1',
    });
  });

  it('normalizes Atom entries and ignores malformed items', () => {
    const items = parseFeedItems(`
      <feed xmlns="http://www.w3.org/2005/Atom">
        <entry><id>http://arxiv.org/abs/1</id><title>Paper one</title><link href="http://arxiv.org/abs/1" /><published>2026-09-22T08:00:00Z</published><summary>Abstract</summary></entry>
        <entry><title>Missing id</title></entry>
      </feed>
    `, 'ARXIV');

    expect(items).toHaveLength(1);
    expect(items[0]?.externalId).toBe('http://arxiv.org/abs/1');
    expect(items[0]?.sourceUrl).toBe('http://arxiv.org/abs/1');
  });
});
