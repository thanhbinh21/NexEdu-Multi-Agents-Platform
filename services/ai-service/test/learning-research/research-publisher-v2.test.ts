import { describe, expect, it } from 'vitest';
import type { IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import {
  APPROVED_PUBLISHER_SCOPE_V1,
  APPROVED_PUBLISHER_SCOPE_V2,
  PUBLISHER_INDEX_POLICY_VERSION,
  PUBLISHER_INDEX_POLICY_VERSION_V2,
  isResearchEvidenceProviderExportable,
  matchApprovedPublisherUrl,
} from '../../src/learning-research/publisher-manifest.js';
import { collectResearchEvidence, readResearchSource, searchPublisherIndex, selectBalancedCandidatesForQuestions } from '../../src/learning-research/research-source-reader.js';

function response(body: string, mime = 'text/html'): IncomingMessage {
  const stream = Readable.from([Buffer.from(body)]) as unknown as IncomingMessage;
  stream.headers = { 'content-type': mime };
  stream.statusCode = 200;
  return stream;
}

describe('V2 research source scope', () => {
  it('uses Markdown frontmatter titles so a generic first heading does not hide another option', async () => {
    const candidates = await searchPublisherIndex({ version: 1, queries: ['Redis Sorted Set Redis Hash'],
      publisherFamilies: ['redis-docs'], subQuestions: [], clarificationNeeded: false }, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2, maxIndexGets: 2,
    }, new AbortController().signal, { fetchUrl: async url => response(
      `\uFEFF---\ntitle: "Redis ${url.pathname.includes('hashes') ? 'Hashes' : 'Sorted sets'}"\n---\n## Basic commands\nAn official data type reference.`, 'text/plain') });
    expect(candidates.find(c => c.normalizedUrl.endsWith('hashes.md'))?.title).toBe('Redis Hashes');
  });
  it('approves only the licensed official Redis legacy documentation paths in V2', async () => {
    const sorted = 'https://raw.githubusercontent.com/redis/redis-doc/master/docs/data-types/sorted-sets.md';
    const hash = 'https://raw.githubusercontent.com/redis/redis-doc/master/docs/data-types/hashes.md';
    expect(matchApprovedPublisherUrl(sorted)).toBeNull();
    expect(matchApprovedPublisherUrl(sorted, APPROVED_PUBLISHER_SCOPE_V2)?.rightsRef).toBe('REDIS_DOCS_CC_BY_SA_4_0');
    for (const url of ['https://redis.io/docs/latest/develop/data-types/hashes/',
      'https://raw.githubusercontent.com/other/repo/master/secret.md',
      `${hash}?token=secret`, 'https://raw.githubusercontent.com/redis/redis-doc/master/clients/private.json']) {
      expect(matchApprovedPublisherUrl(url, APPROVED_PUBLISHER_SCOPE_V2)).toBeNull();
    }
    const result = await collectResearchEvidence([sorted, hash].map((url, i) => ({ evidenceId: `redis-${i}`,
      sourceKind: 'EXTERNAL' as const, publisherKey: 'redis-docs', normalizedUrl: url,
      rightsRef: 'REDIS_DOCS_CC_BY_SA_4_0', score: 100 })), {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      maxSourceGets: 2, maxWireBytes: 512_000, maxDecodedBytes: 2_000_000, maxChars: 3200,
    }, new AbortController().signal, { fetchUrl: async url => response(
      `Redis legacy ${url.pathname.includes('hashes') ? 'Hash field-value pairs' : 'Sorted Set ranked scores'} documentation.`, 'text/plain') });
    expect(result.evidence).toHaveLength(2);
    expect(result.evidence.every(e => e.licenseUrl?.includes('redis/redis-doc') && e.attribution?.includes('CC BY-SA 4.0'))).toBe(true);
  });
  it('extracts nested list paragraphs once and retains parent text and later restrictions', async () => {
    const quote = 'The expression can only use immutable functions.';
    const url = 'https://www.postgresql.org/docs/18/ddl-generated-columns.html';
    const evidence = await collectResearchEvidence([{ evidenceId: 'nested', sourceKind: 'EXTERNAL',
      publisherKey: 'postgresql-docs', normalizedUrl: url, rightsRef: 'POSTGRESQL_DOC_LICENSE', score: 100 }], {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      maxSourceGets: 1, maxWireBytes: 512_000, maxDecodedBytes: 2_000_000, maxChars: 3200,
      queryTokens: ['immutable', 'functions'], maxExcerptChars: 3200,
    }, new AbortController().signal, { fetchUrl: async () => response(`<main><h1>Generated columns</h1><p>${'Background reference material. '.repeat(120)}</p><ul><li>Restriction:<p>${quote}</p><ul><li><p>Only built-in functions are allowed.</p></li></ul></li></ul></main>`) });
    const excerpt = evidence.evidence[0]!.excerpt!;
    expect(excerpt.split(quote).length - 1).toBe(1);
    expect(excerpt).toContain('Restriction:');
    expect(excerpt.split('Only built-in functions are allowed.').length - 1).toBe(1);
  });
  it('keeps a caller-balanced evidence need ahead of a higher global-score duplicate within the GET cap', async () => {
    const candidates = [
      { publisherKey: 'kafka-docs', normalizedUrl: 'https://kafka.apache.org/43/streams/architecture/', score: 66 },
      { publisherKey: 'rabbitmq-docs', normalizedUrl: 'https://www.rabbitmq.com/docs/classic-queues', score: 54 },
      { publisherKey: 'rabbitmq-docs', normalizedUrl: 'https://www.rabbitmq.com/docs/streams', score: 48 },
      { publisherKey: 'kafka-docs', normalizedUrl: 'https://kafka.apache.org/43/design/', score: 60 },
    ].map((candidate, index) => ({ ...candidate, evidenceId: `ev-${index}`, sourceKind: 'EXTERNAL' as const,
      title: candidate.normalizedUrl, rightsRef: matchApprovedPublisherUrl(candidate.normalizedUrl, APPROVED_PUBLISHER_SCOPE_V2)!.rightsRef }));
    const readUrls: string[] = [];
    const result = await collectResearchEvidence(candidates, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      maxSourceGets: 3, maxWireBytes: 512_000, maxDecodedBytes: 2_000_000, maxChars: 3200,
      preserveCandidateOrder: true,
    }, new AbortController().signal, {
      fetchUrl: async (url) => {
        readUrls.push(url.href);
        return response(`<main><p>Unique evidence at ${url.pathname}.</p></main>`);
      },
    });
    expect(result.sourceGets).toBe(3);
    expect(readUrls).toEqual(candidates.slice(0, 3).map(candidate => candidate.normalizedUrl));
    expect(result.evidence.some(evidence => evidence.normalizedUrl.endsWith('/docs/streams'))).toBe(true);
  });

  it('keeps newly approved publisher hosts out of legacy policy while allowing the explicit V2 scope', () => {
    const kafkaUrl = 'https://kafka.apache.org/intro/';
    expect(APPROVED_PUBLISHER_SCOPE_V1).toContain('nestjs-docs');
    expect(APPROVED_PUBLISHER_SCOPE_V1).not.toContain('kafka-docs');
    expect(APPROVED_PUBLISHER_SCOPE_V2).toEqual(expect.arrayContaining([...APPROVED_PUBLISHER_SCOPE_V1, 'kafka-docs', 'rabbitmq-docs', 'spring-boot-docs']));
    expect(PUBLISHER_INDEX_POLICY_VERSION).toBe('publisher-index-v1');
    expect(matchApprovedPublisherUrl(kafkaUrl)).toBeNull();
    expect(matchApprovedPublisherUrl(kafkaUrl, APPROVED_PUBLISHER_SCOPE_V2)?.publisherKey).toBe('kafka-docs');
    expect(PUBLISHER_INDEX_POLICY_VERSION_V2).toBe('publisher-index-v2');
  });

  it('keeps balanced top-level needs ahead of newly discovered child links', async () => {
    const urls = ['https://www.postgresql.org/docs/18/index.html', 'https://nodejs.org/api/events.html',
      'https://www.postgresql.org/docs/17/ddl-generated-columns.html'];
    const candidates = urls.map((normalizedUrl, index) => {
      const matched = matchApprovedPublisherUrl(normalizedUrl, APPROVED_PUBLISHER_SCOPE_V2)!;
      return { ...matched, evidenceId: `top-${index}`, sourceKind: 'EXTERNAL' as const, title: normalizedUrl, score: 50 - index };
    });
    const readUrls: string[] = [];
    await collectResearchEvidence(candidates, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      maxSourceGets: 3, maxWireBytes: 512_000, maxDecodedBytes: 2_000_000, maxChars: 3200,
      preserveCandidateOrder: true, queryTokens: ['sql', 'select', 'queries'],
    }, new AbortController().signal, {
      fetchUrl: async (url) => {
        readUrls.push(url.href);
        const child = url.href === urls[0] ? '<a href="/docs/18/sql-select.html">SQL SELECT queries</a>' : '';
        return response(`<main><p>Unique documentation at ${url.pathname}.</p>${child}</main>`);
      },
    });
    expect(readUrls).toEqual(urls);
  });

  it('discovers Kafka only when the V2 publisher scope is explicitly supplied', async () => {
    const urls: string[] = [];
    const plan = {
      version: 1 as const,
      subQuestions: [{ questionId: 'q1', question: 'Kafka event streams and replay', desiredEvidenceKind: 'MANUAL' as const }],
      queries: ['Kafka event streams durable storage replay'],
      publisherFamilies: ['kafka-docs'],
      clarificationNeeded: false,
    };
    const responseHtml = '<main><a href="https://kafka.apache.org/43/design/design/">Kafka event streams and storage</a></main>';
    const legacy = await searchPublisherIndex(plan, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
      maxIndexGets: 1,
    }, new AbortController().signal, { fetchUrl: async (url) => { urls.push(url.href); return response(responseHtml); } });
    expect(legacy).toEqual([]);
    expect(urls.every((url) => new URL(url).hostname !== 'kafka.apache.org')).toBe(true);
    urls.length = 0;

    const v2 = await searchPublisherIndex(plan, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
      publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      maxIndexGets: 1,
    }, new AbortController().signal, { fetchUrl: async (url) => { urls.push(url.href); return response(responseHtml); } });
    expect(v2[0]?.normalizedUrl).toBe('https://kafka.apache.org/43/design/design/');
    expect(urls).toEqual(['https://kafka.apache.org/43/']);
  });

  it('discovers RabbitMQ documents by slug through its official sitemap and discards non-doc pages', async () => {
    const sitemap = `<urlset><url><loc>https://www.rabbitmq.com/blog/confirms</loc></url>
      <url><loc>https://www.rabbitmq.com/docs/confirms</loc></url></urlset>`;
    const candidates = await searchPublisherIndex({ version: 1, subQuestions: [], queries: ['publisher confirms'],
      publisherFamilies: ['rabbitmq-docs'], clarificationNeeded: false }, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2, maxIndexGets: 1,
    }, new AbortController().signal, {
      fetchUrl: async (requested) => {
        expect(requested.href).toBe('https://www.rabbitmq.com/sitemap.xml');
        return response(sitemap, 'application/xml');
      },
    });
    expect(candidates.map(candidate => candidate.normalizedUrl)).toEqual(['https://www.rabbitmq.com/docs/confirms']);
  });

  it('starts unversioned PostgreSQL research from the official current manual index', async () => {
    const requested: string[] = [];
    const plan = { version: 1 as const, subQuestions: [
      { questionId: 'q1', question: 'Which transactions should be rolled back?', desiredEvidenceKind: 'MANUAL' as const },
    ], queries: ['PostgreSQL transaction COMMIT ROLLBACK'], publisherFamilies: ['postgresql-docs'], clarificationNeeded: false };
    const candidates = await searchPublisherIndex(plan, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2, maxIndexGets: 1,
    }, new AbortController().signal, {
      fetchUrl: async (url) => {
        requested.push(url.href);
        return response(`<main><a href="/docs/current/tutorial-transactions.html">Transactions</a>
          <a href="/docs/current/sql-rollback.html">ROLLBACK</a></main>`);
      },
    });

    expect(requested).toEqual(['https://www.postgresql.org/docs/current/index.html']);
    expect(candidates.filter(candidate => candidate.score > 0).map(candidate => candidate.normalizedUrl)).toEqual(expect.arrayContaining([
      'https://www.postgresql.org/docs/current/sql-rollback.html',
      'https://www.postgresql.org/docs/current/tutorial-transactions.html',
    ]));
  });

  it('reads approved source text under V2 scope and rejects the same URL under legacy scope', async () => {
    const observedRef = {
      evidenceId: 'ev-kafka-intro',
      sourceKind: 'EXTERNAL' as const,
      publisherKey: 'kafka-docs',
      normalizedUrl: 'https://kafka.apache.org/intro/',
      title: 'Apache Kafka Introduction',
      rightsRef: 'APACHE_KAFKA_DOCS_APACHE_2_0',
    };
    const readPolicy = {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
      publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      maxWireBytes: 512 * 1024,
      maxDecodedBytes: 2 * 1024 * 1024,
      maxChars: 2_000,
    };
    const body = '<html><head><title>Kafka Introduction</title></head><body><main><p>Kafka stores event streams durably for later retrieval and supports publishing and subscribing to streams of events.</p></main></body></html>';
    await expect(readResearchSource(observedRef, { ...readPolicy, publisherKeys: undefined }, new AbortController().signal, {
      fetchUrl: async () => response(body),
    })).rejects.toMatchObject({ code: 'INVALID_URL' });
    const evidence = await readResearchSource(observedRef, readPolicy, new AbortController().signal, {
      fetchUrl: async () => response(body),
    });
    expect(evidence.excerpt).toContain('event streams durably');
    expect(evidence.contentHash).toMatch(/^[a-f0-9]{64}$/u);
    expect(isResearchEvidenceProviderExportable(evidence)).toBe(true);
  });

  it('discovers NestJS topics from the official index while preserving legacy source access', async () => {
    const url = 'https://docs.nestjs.com/microservices/kafka.md';
    const plan = { version: 1 as const, subQuestions: [], queries: ['NestJS Kafka transport request reply'],
      publisherFamilies: ['nestjs-docs'], clarificationNeeded: false };
    const v2 = await searchPublisherIndex(plan, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2, maxIndexGets: 1,
      seeds: ['https://docs.nestjs.com/websockets/gateways'],
    }, new AbortController().signal, {
      fetchUrl: async (requested) => {
        expect(requested.href).toBe('https://docs.nestjs.com/llms.txt');
        return response(`- [Kafka transport](${url})`, 'text/plain');
      },
    });
    expect(v2[0]?.normalizedUrl).toBe('https://docs.nestjs.com/websockets/gateways.md');
    expect(v2.some(candidate => candidate.normalizedUrl === url)).toBe(true);
    expect(matchApprovedPublisherUrl(url)).toBeNull();
    expect(matchApprovedPublisherUrl(url.slice(0, -3), APPROVED_PUBLISHER_SCOPE_V2)?.normalizedUrl).toBe(url);
    expect(matchApprovedPublisherUrl('https://docs.nestjs.com/script.js', APPROVED_PUBLISHER_SCOPE_V2)).toBeNull();
    expect(matchApprovedPublisherUrl('https://raw.githubusercontent.com/nestjs/docs.nestjs.com/master/content/microservices/kafka.md')).toBeTruthy();
  });

  it('supports Adaptive V2 publishers (floating-ui, duckdb, datafusion) and MDN CSS URLs in V2 scope only', async () => {
    expect(APPROVED_PUBLISHER_SCOPE_V2).toEqual(expect.arrayContaining([
      'floating-ui-docs', 'duckdb-docs', 'datafusion-docs', 'mdn-docs',
    ]));
    expect(matchApprovedPublisherUrl('https://floating-ui.com/docs/shift', APPROVED_PUBLISHER_SCOPE_V2)?.publisherKey).toBe('floating-ui-docs');
    const duckMatched = matchApprovedPublisherUrl('https://duckdb.org/docs/1.4/guides/performance/how_to_tune_workloads.html', APPROVED_PUBLISHER_SCOPE_V2);
    expect(duckMatched?.publisherKey).toBe('duckdb-docs');
    expect(duckMatched?.normalizedUrl).toBe('https://duckdb.org/docs/1.4/guides/performance/how_to_tune_workloads');
    expect(matchApprovedPublisherUrl('https://duckdb.org/docs/2.0/configuration/overview.html', APPROVED_PUBLISHER_SCOPE_V2)?.normalizedUrl)
      .toBe('https://duckdb.org/docs/2.0/configuration/overview');
    expect(matchApprovedPublisherUrl('https://datafusion.apache.org/user-guide/configs.html', APPROVED_PUBLISHER_SCOPE_V2)?.publisherKey).toBe('datafusion-docs');
    expect(matchApprovedPublisherUrl('https://floating-ui.com/docs/shift')).toBeNull();

    const duckSitemap = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
      + '<url><loc>https://duckdb.org/docs/2.0/core_extensions/autocomplete.html</loc></url>'
      + '<url><loc>https://duckdb.org/docs/2.0/configuration/overview.html</loc></url>'
      + '</urlset>';
    const duckCandidates = await searchPublisherIndex(
      { version: 1, subQuestions: [], queries: ['DuckDB configuration memory limit'], publisherFamilies: ['duckdb-docs'], clarificationNeeded: false },
      { policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2, maxIndexGets: 1 },
      new AbortController().signal,
      { fetchUrl: async () => response(duckSitemap, 'application/xml') },
    );
    expect(duckCandidates[0]?.normalizedUrl).toBe('https://duckdb.org/docs/2.0/configuration/overview');

    const requested: string[] = [];
    await searchPublisherIndex(
      { version: 1, subQuestions: [], queries: ['CSS anchor positioning fallback'], publisherFamilies: ['mdn-docs'], clarificationNeeded: false },
      { policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: APPROVED_PUBLISHER_SCOPE_V2, maxIndexGets: 1 },
      new AbortController().signal,
      {
        fetchUrl: async (url) => {
          requested.push(url.href);
          return response('<main><a href="/en-US/docs/Web/CSS/Guides/Anchor_positioning">CSS Anchor Positioning</a></main>');
        },
      },
    );
    expect(requested[0]).toBe('https://developer.mozilla.org/en-US/docs/Web/CSS');
  });

  it('keeps explicit V2 seed priority >= 100 and prefers canonical streams/ddl docs over release notes or consumer-cancel', async () => {
    const pgIndex = `<main>
      <a href="/docs/17/release.html">Release Notes</a>
      <a href="/docs/17/ddl.html">Chapter 5. Data Definition</a>
    </main>`;
    const pgCandidates = await searchPublisherIndex(
      {
        version: 1,
        subQuestions: [{ questionId: 'q1', question: 'PostgreSQL 17 virtual generated columns', desiredEvidenceKind: 'MANUAL' }],
        queries: ['PostgreSQL 17 virtual generated columns'],
        publisherFamilies: ['postgresql-docs'],
        clarificationNeeded: false,
      },
      {
        policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
        publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
        versionConstraint: '17',
        maxIndexGets: 1,
        seeds: ['https://www.postgresql.org/docs/17/ddl-generated-columns.html'],
      },
      new AbortController().signal,
      { fetchUrl: async () => response(pgIndex) },
    );
    const rel = pgCandidates.find((c) => c.normalizedUrl === 'https://www.postgresql.org/docs/17/release.html');
    const ddl = pgCandidates.find((c) => c.normalizedUrl === 'https://www.postgresql.org/docs/17/ddl.html');
    expect((ddl?.score ?? -999)).toBeGreaterThan(rel?.score ?? -999);

    const rmqSitemap = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <url><loc>https://www.rabbitmq.com/docs/consumer-cancel</loc></url>
      <url><loc>https://www.rabbitmq.com/docs/consumer-prefetch</loc></url>
      <url><loc>https://www.rabbitmq.com/docs/consumers</loc></url>
      <url><loc>https://www.rabbitmq.com/docs/3.13/streams</loc></url>
      <url><loc>https://www.rabbitmq.com/docs/next/streams</loc></url>
      <url><loc>https://www.rabbitmq.com/docs/streams</loc></url>
      <url><loc>https://www.rabbitmq.com/docs/stream-core-plugin-comparison</loc></url>
    </urlset>`;
    const rmqCandidates = await searchPublisherIndex(
      {
        version: 1,
        subQuestions: [{ questionId: 'q2', question: 'rabbitmq Có khả năng đọc lại các sự kiện đã xử lý và nhiều nhóm consumer độc lập', desiredEvidenceKind: 'MANUAL' }],
        queries: ['So sánh Apache Kafka và RabbitMQ về phát lại sự kiện và nhiều consumer group đọc độc lập'],
        publisherFamilies: ['rabbitmq-docs'],
        clarificationNeeded: false,
      },
      {
        policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
        publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
        maxIndexGets: 1,
      },
      new AbortController().signal,
      { fetchUrl: async () => response(rmqSitemap, 'application/xml') },
    );
    expect(rmqCandidates.slice(0, 2).map((c) => c.normalizedUrl)).toContain('https://www.rabbitmq.com/docs/streams');

    const mixedBalanced = selectBalancedCandidatesForQuestions(
      [
        {
          evidenceId: 'ev-k-cli',
          sourceKind: 'EXTERNAL',
          publisherKey: 'kafka-docs',
          normalizedUrl: 'https://kafka.apache.org/43/streams/developer-guide/kafka-streams-group-sh/',
          title: 'Kafka Streams Group Tool',
          rightsRef: 'APACHE_KAFKA_DOCS_APACHE_2_0',
          score: 30,
        },
        {
          evidenceId: 'ev-k-design',
          sourceKind: 'EXTERNAL',
          publisherKey: 'kafka-docs',
          normalizedUrl: 'https://kafka.apache.org/43/design/design/',
          title: 'Design',
          rightsRef: 'APACHE_KAFKA_DOCS_APACHE_2_0',
          score: 28,
        },
        {
          evidenceId: 'ev-r-cancel',
          sourceKind: 'EXTERNAL',
          publisherKey: 'rabbitmq-docs',
          normalizedUrl: 'https://www.rabbitmq.com/docs/consumer-cancel',
          title: 'https://www.rabbitmq.com/docs/consumer-cancel',
          rightsRef: 'RABBITMQ_DOCS_APACHE_2_0_OR_MPL_2_0',
          score: 14,
        },
        {
          evidenceId: 'ev-r-streams',
          sourceKind: 'EXTERNAL',
          publisherKey: 'rabbitmq-docs',
          normalizedUrl: 'https://www.rabbitmq.com/docs/streams',
          title: 'https://www.rabbitmq.com/docs/streams',
          rightsRef: 'RABBITMQ_DOCS_APACHE_2_0_OR_MPL_2_0',
          score: 28,
        },
      ],
      [
        { questionId: 'opt-k', question: 'kafka Có khả năng đọc lại sự kiện và nhiều nhóm consumer độc lập' },
        { questionId: 'opt-r', question: 'rabbitmq Có khả năng đọc lại sự kiện và nhiều nhóm consumer độc lập' },
      ],
      4,
      undefined,
      PUBLISHER_INDEX_POLICY_VERSION_V2,
    );
    expect(mixedBalanced.slice(0, 2).map((c) => c.normalizedUrl)).toEqual([
      'https://kafka.apache.org/43/design/design/',
      'https://www.rabbitmq.com/docs/streams',
    ]);
  });

  it('reads an explicit off-topic V2 seed within a tight source budget despite stronger index matches', async () => {
    const seedUrl = 'https://www.postgresql.org/docs/17/tutorial-start.html';
    const indexedUrl = 'https://www.postgresql.org/docs/17/ddl-generated-columns.html';
    const candidates = await searchPublisherIndex({
      version: 1,
      subQuestions: [{ questionId: 'q1', question: 'PostgreSQL 17 generated columns' , desiredEvidenceKind: 'MANUAL' }],
      queries: ['PostgreSQL 17 generated columns'],
      publisherFamilies: ['postgresql-docs'],
      clarificationNeeded: false,
    }, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
      publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      versionConstraint: '17',
      maxIndexGets: 1,
      seeds: [seedUrl],
    }, new AbortController().signal, {
      fetchUrl: async () => response(`<main><a href="${indexedUrl}">PostgreSQL generated columns stored or virtual</a></main>`),
    });
    const seed = candidates.find((candidate) => candidate.normalizedUrl === seedUrl);
    const indexed = candidates.find((candidate) => candidate.normalizedUrl === indexedUrl);
    expect(seed).toBeDefined();
    expect(indexed).toBeDefined();

    const readUrls: string[] = [];
    const result = await collectResearchEvidence(candidates, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
      publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      maxSourceGets: 1,
    }, new AbortController().signal, {
      fetchUrl: async (url) => {
        readUrls.push(url.href);
        return response(`<html><head><title>${url.pathname}</title></head><body><main><p>Unique documentation text from ${url.pathname}.</p></main></body></html>`);
      },
    });

    expect(result.sourceGets).toBe(1);
    expect(readUrls).toEqual([seedUrl]);
    expect(result.evidence.map((evidence) => evidence.normalizedUrl)).toEqual([seedUrl]);
    expect(result.failedUrls).toEqual([]);
  });
});
