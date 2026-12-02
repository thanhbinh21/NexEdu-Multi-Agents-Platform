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
import { readResearchSource, searchPublisherIndex } from '../../src/learning-research/research-source-reader.js';

function response(body: string, mime = 'text/html'): IncomingMessage {
  const stream = Readable.from([Buffer.from(body)]) as unknown as IncomingMessage;
  stream.headers = { 'content-type': mime };
  stream.statusCode = 200;
  return stream;
}

describe('V2 research source scope', () => {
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
    expect(v2[0]?.normalizedUrl).toBe(url);
    expect(matchApprovedPublisherUrl(url)).toBeNull();
    expect(matchApprovedPublisherUrl(url.slice(0, -3), APPROVED_PUBLISHER_SCOPE_V2)?.normalizedUrl).toBe(url);
    expect(matchApprovedPublisherUrl('https://docs.nestjs.com/script.js', APPROVED_PUBLISHER_SCOPE_V2)).toBeNull();
    expect(matchApprovedPublisherUrl('https://raw.githubusercontent.com/nestjs/docs.nestjs.com/master/content/microservices/kafka.md')).toBeTruthy();
  });
});
