import { validatePublicHttpsUrl } from '@lms/nestjs-common/pinned-https';
import type { ResearchEvidenceV1 } from '@lms/types';

export const PUBLISHER_INDEX_POLICY_VERSION = 'publisher-index-v1';
export const PUBLISHER_INDEX_POLICY_VERSION_V2 = 'publisher-index-v2';

export const APPROVED_PUBLISHER_SCOPE_V1 = [
  'postgresql-docs', 'w3c-standards', 'nodejs-docs', 'react-docs', 'owasp-cheatsheets', 'ietf-rfc',
  'sqlite-docs', 'fastapi-docs', 'python-docs', 'kubernetes-docs', 'docker-docs', 'mdn-docs', 'nextjs-docs', 'nestjs-docs',
] as const;
const LEGACY_APPROVED_PUBLISHER_KEYS = APPROVED_PUBLISHER_SCOPE_V1;
export const APPROVED_PUBLISHER_SCOPE_V2: readonly string[] = [
  ...APPROVED_PUBLISHER_SCOPE_V1,
  'kafka-docs',
  'rabbitmq-docs',
  'spring-boot-docs',
  'nestjs-site-docs',
  'floating-ui-docs',
  'duckdb-docs',
  'datafusion-docs',
  'redis-docs',
];
export const PUBLISHER_INDEX_POLICY_V2_PUBLISHER_KEYS = APPROVED_PUBLISHER_SCOPE_V2;

export type ApprovedPublisher = {
  publisherKey: string;
  label: string;
  host: string;
  allowedPathPrefixes: readonly string[];
  allowedQueryKeys: readonly string[];
  indexUrls: readonly string[];
  rightsRef: string;
  allowProviderExport: boolean;
  defaultFreshnessTtlMs: number;
  discoveryKind?: 'LLMS_TXT' | 'SITEMAP_XML' | 'SEARCH_INDEX_JSON';
  attribution?: string;
  licenseUrl?: string;
  replacesDiscoveryFor?: string;
  markdownRoutes?: boolean;
  topicHints?: readonly string[];
};

export const APPROVED_PUBLISHERS: readonly ApprovedPublisher[] = [
  {
    publisherKey: 'redis-docs', label: 'Redis Official Legacy Documentation', host: 'raw.githubusercontent.com',
    allowedPathPrefixes: ['/redis/redis-doc/master/docs/', '/redis/redis-doc/master/commands/', '/redis/redis-doc/master/LICENSE'],
    allowedQueryKeys: [], discoveryKind: 'LLMS_TXT',
    indexUrls: [
      'https://raw.githubusercontent.com/redis/redis-doc/master/docs/data-types/sorted-sets.md',
      'https://raw.githubusercontent.com/redis/redis-doc/master/docs/data-types/hashes.md',
    ],
    rightsRef: 'REDIS_DOCS_CC_BY_SA_4_0', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Redis contributors; NexEdu summaries under CC BY-SA 4.0',
    licenseUrl: 'https://github.com/redis/redis-doc/blob/master/LICENSE',
    topicHints: ['redis', 'sorted set', 'zset', 'zrange', 'hgetall'],
  },
  {
    publisherKey: 'postgresql-docs',
    label: 'PostgreSQL Official Documentation',
    host: 'www.postgresql.org',
    allowedPathPrefixes: ['/docs/current/', '/docs/16/', '/docs/17/', '/docs/18/', '/docs/release/', '/docs/manuals/', '/about/licence/'],
    allowedQueryKeys: [],
    indexUrls: [
      'https://www.postgresql.org/docs/current/index.html',
      'https://www.postgresql.org/docs/16/index.html',
      'https://www.postgresql.org/docs/17/index.html',
      'https://www.postgresql.org/docs/18/index.html',
      'https://www.postgresql.org/docs/manuals/',
      'https://www.postgresql.org/docs/release/',
    ],
    rightsRef: 'POSTGRESQL_DOC_LICENSE',
    allowProviderExport: true,
    defaultFreshnessTtlMs: 24 * 60 * 60 * 1000,
    topicHints: ['postgres', 'postgresql', 'sql', 'json_table', 'jsonb', 'plpgsql', 'vacuum', 'mvcc'],
  },
  {
    publisherKey: 'w3c-standards',
    label: 'W3C Technical Reports & Accessibility Guidelines',
    host: 'www.w3.org',
    allowedPathPrefixes: ['/TR/', '/WAI/WCAG22/', '/copyright/document-license-2023/'],
    allowedQueryKeys: [],
    indexUrls: ['https://www.w3.org/TR/WCAG22/', 'https://www.w3.org/TR/'],
    rightsRef: 'W3C_DOC_LICENSE_2023',
    allowProviderExport: true,
    defaultFreshnessTtlMs: 24 * 60 * 60 * 1000,
  },
  {
    publisherKey: 'nodejs-docs',
    label: 'Node.js Official Documentation',
    host: 'nodejs.org',
    allowedPathPrefixes: ['/api/', '/docs/latest/api/', '/learn', '/en/learn/', '/dist/latest-v22.x/docs/api/'],
    allowedQueryKeys: [],
    indexUrls: ['https://nodejs.org/api/', 'https://nodejs.org/learn', 'https://nodejs.org/dist/latest-v22.x/docs/api/index.html'],
    rightsRef: 'NODEJS_MIT_DOC_LICENSE',
    allowProviderExport: true,
    defaultFreshnessTtlMs: 24 * 60 * 60 * 1000,
    topicHints: ['node', 'nodejs', 'npm', 'typescript', 'esm', 'commonjs', 'async_hooks', 'worker_threads'],
  },
  {
    publisherKey: 'react-docs',
    label: 'React Official Documentation',
    host: 'react.dev',
    allowedPathPrefixes: ['/learn', '/reference/'],
    allowedQueryKeys: [],
    indexUrls: ['https://react.dev/learn', 'https://react.dev/reference/react'],
    rightsRef: 'REACT_CC_BY_4_0',
    allowProviderExport: true,
    defaultFreshnessTtlMs: 24 * 60 * 60 * 1000,
  },
  {
    publisherKey: 'owasp-cheatsheets',
    label: 'OWASP Cheat Sheet Series',
    host: 'cheatsheetseries.owasp.org',
    allowedPathPrefixes: ['/cheatsheets/', '/index.html'],
    allowedQueryKeys: [],
    indexUrls: ['https://cheatsheetseries.owasp.org/index.html'],
    rightsRef: 'OWASP_CC_BY_SA_4_0',
    allowProviderExport: true,
    defaultFreshnessTtlMs: 24 * 60 * 60 * 1000,
  },
  {
    publisherKey: 'ietf-rfc',
    label: 'IETF RFC Official Specifications',
    host: 'www.rfc-editor.org',
    allowedPathPrefixes: ['/rfc/', '/info/'],
    allowedQueryKeys: [],
    indexUrls: [
      'https://www.rfc-editor.org/rfc/rfc9110.html',
      'https://www.rfc-editor.org/rfc/rfc9457.html',
      'https://www.rfc-editor.org/rfc/rfc6749.html',
      'https://www.rfc-editor.org/rfc/rfc8725.html',
      'https://www.rfc-editor.org/rfc/rfc7519.html',
      'https://www.rfc-editor.org/rfc/rfc9700.html',
      'https://www.rfc-editor.org/rfc/rfc7662.html',
    ],
    rightsRef: 'IETF_TRUST_LEGAL_PROVISIONS',
    allowProviderExport: true,
    defaultFreshnessTtlMs: 24 * 60 * 60 * 1000,
  },
  {
    publisherKey: 'sqlite-docs', label: 'SQLite Documentation', host: 'sqlite.org',
    allowedPathPrefixes: ['/'], allowedQueryKeys: [], indexUrls: ['https://sqlite.org/docs.html'],
    rightsRef: 'SQLITE_PUBLIC_DOMAIN', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'SQLite authors — Public Domain', licenseUrl: 'https://sqlite.org/copyright.html',
    topicHints: ['sqlite', 'wal', 'write-ahead', 'nas', 'nfs', 'network filesystem', 'locking'],
  },
  {
    publisherKey: 'fastapi-docs', label: 'FastAPI Documentation', host: 'fastapi.tiangolo.com',
    allowedPathPrefixes: ['/tutorial/', '/advanced/', '/reference/', '/sitemap.xml'], allowedQueryKeys: [],
    indexUrls: ['https://fastapi.tiangolo.com/sitemap.xml'], discoveryKind: 'SITEMAP_XML',
    rightsRef: 'FASTAPI_MIT', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Sebastián Ramírez — MIT; summaries by NexEdu', licenseUrl: 'https://github.com/fastapi/fastapi/blob/master/LICENSE',
  },
  {
    publisherKey: 'python-docs', label: 'Python Documentation', host: 'docs.python.org',
    allowedPathPrefixes: ['/3/'], allowedQueryKeys: [], indexUrls: ['https://docs.python.org/3/library/index.html', 'https://docs.python.org/3/tutorial/index.html'],
    rightsRef: 'PYTHON_PSF_V2', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Copyright © 2001 Python Software Foundation; All Rights Reserved — PSF v2; summaries by NexEdu', licenseUrl: 'https://docs.python.org/3/license.html',
  },
  {
    publisherKey: 'kubernetes-docs', label: 'Kubernetes Documentation', host: 'kubernetes.io',
    allowedPathPrefixes: ['/docs/'], allowedQueryKeys: [], indexUrls: ['https://kubernetes.io/docs/home/'],
    rightsRef: 'KUBERNETES_CC_BY_4_0', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'The Kubernetes Authors — CC BY 4.0; summaries by NexEdu', licenseUrl: 'https://github.com/kubernetes/website/blob/main/LICENSE',
  },
  {
    publisherKey: 'docker-docs', label: 'Docker Documentation', host: 'docs.docker.com',
    allowedPathPrefixes: ['/engine/', '/compose/', '/build/', '/get-started/', '/llms.txt'], allowedQueryKeys: [],
    indexUrls: ['https://docs.docker.com/llms.txt'], discoveryKind: 'LLMS_TXT',
    rightsRef: 'DOCKER_DOCS_APACHE_2_0', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Docker documentation contributors — Apache 2.0; summaries by NexEdu', licenseUrl: 'https://github.com/docker/docs/blob/main/LICENSE',
  },
  {
    publisherKey: 'mdn-docs', label: 'MDN Web Docs', host: 'developer.mozilla.org',
    allowedPathPrefixes: ['/en-US/docs/'], allowedQueryKeys: [],
    indexUrls: ['https://developer.mozilla.org/en-US/docs/Web', 'https://developer.mozilla.org/en-US/docs/Web/CSS'],
    rightsRef: 'MDN_CC_BY_SA_2_5', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'MDN contributors — CC BY-SA 2.5 or later; summaries by NexEdu under CC BY-SA 2.5',
    licenseUrl: 'https://developer.mozilla.org/en-US/docs/MDN/Writing_guidelines/Attrib_copyright_license',
    topicHints: ['mdn', 'css', 'anchor positioning', 'popover', 'overflow', 'clipping', 'scroll', 'browser compatibility', 'html', 'dom', 'web api'],
  },
  {
    publisherKey: 'nextjs-docs', label: 'Next.js Documentation', host: 'nextjs.org',
    allowedPathPrefixes: ['/docs'], allowedQueryKeys: [], indexUrls: ['https://nextjs.org/docs'], discoveryKind: 'LLMS_TXT',
    rightsRef: 'NEXTJS_MIT', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Copyright © Vercel, Inc. — MIT; summaries by NexEdu', licenseUrl: 'https://github.com/vercel/next.js/blob/canary/license.md',
  },
  {
    publisherKey: 'nestjs-docs', label: 'NestJS Documentation (official Markdown)', host: 'raw.githubusercontent.com',
    allowedPathPrefixes: ['/nestjs/docs.nestjs.com/master/content/', '/nestjs/docs.nestjs.com/master/README.md'], allowedQueryKeys: [],
    indexUrls: ['https://raw.githubusercontent.com/nestjs/docs.nestjs.com/master/content/http/performance.md',
      'https://raw.githubusercontent.com/nestjs/docs.nestjs.com/master/content/faq/http-adapter.md',
      'https://raw.githubusercontent.com/nestjs/docs.nestjs.com/master/content/middlewares.md'], discoveryKind: 'LLMS_TXT',
    rightsRef: 'NESTJS_DOCS_MIT', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Copyright © Kamil Myśliwiec — MIT; summaries by NexEdu', licenseUrl: 'https://github.com/nestjs/docs.nestjs.com/blob/master/LICENSE',
  },
  {
    publisherKey: 'nestjs-site-docs', label: 'NestJS Official Documentation', host: 'docs.nestjs.com',
    allowedPathPrefixes: ['/'], allowedQueryKeys: [], indexUrls: ['https://docs.nestjs.com/llms.txt'], discoveryKind: 'LLMS_TXT',
    replacesDiscoveryFor: 'nestjs-docs', markdownRoutes: true,
    rightsRef: 'NESTJS_DOCS_MIT', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Copyright © Kamil Myśliwiec — MIT; summaries by NexEdu', licenseUrl: 'https://github.com/nestjs/docs.nestjs.com/blob/master/LICENSE',
    topicHints: ['nestjs', 'fastify', 'express', 'middleware', 'decorator', 'interceptor'],
  },
  {
    publisherKey: 'kafka-docs', label: 'Apache Kafka Official Documentation', host: 'kafka.apache.org',
    allowedPathPrefixes: ['/43/', '/intro/', '/documentation/', '/quickstart/'], allowedQueryKeys: [],
    indexUrls: ['https://kafka.apache.org/43/', 'https://kafka.apache.org/intro/'],
    rightsRef: 'APACHE_KAFKA_DOCS_APACHE_2_0', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Apache Kafka contributors — Apache License 2.0; summaries by NexEdu',
    licenseUrl: 'https://github.com/apache/kafka-site/blob/markdown/hugo.yaml',
    topicHints: ['kafka', 'broker', 'topic', 'partition', 'consumer', 'consumers', 'consumer group', 'offset', 'retention', 'replay', 'log', 'kraft', 'event streaming'],
  },
  {
    publisherKey: 'rabbitmq-docs', label: 'RabbitMQ Official Documentation', host: 'www.rabbitmq.com',
    allowedPathPrefixes: ['/docs', '/sitemap.xml'], allowedQueryKeys: [],
    indexUrls: ['https://www.rabbitmq.com/sitemap.xml'], discoveryKind: 'SITEMAP_XML',
    rightsRef: 'RABBITMQ_DOCS_APACHE_2_0_OR_MPL_2_0', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'RabbitMQ documentation contributors — Apache-2.0 OR MPL-2.0; summaries by NexEdu',
    licenseUrl: 'https://github.com/rabbitmq/rabbitmq-website#copyright-and-license',
    topicHints: ['rabbitmq', 'amqp', 'exchange', 'quorum', 'quorum queue', 'message broker', 'routing key', 'stream', 'streams', 'consumer', 'consumers', 'offset', 'retention', 'replay', 'event streaming'],
  },
  {
    publisherKey: 'spring-boot-docs', label: 'Spring Boot Official Documentation', host: 'docs.spring.io',
    allowedPathPrefixes: ['/spring-boot/'], allowedQueryKeys: [],
    indexUrls: ['https://docs.spring.io/spring-boot/reference/index.html'],
    rightsRef: 'SPRING_BOOT_DOCS_APACHE_2_0', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Spring Boot contributors — Apache License 2.0; summaries by NexEdu',
    licenseUrl: 'https://github.com/spring-projects/spring-boot/blob/main/LICENSE.txt',
    topicHints: ['spring boot', 'spring', 'jvm', 'virtual threads', 'actuator', 'autoconfiguration'],
  },
  {
    publisherKey: 'floating-ui-docs', label: 'Floating UI Official Documentation', host: 'floating-ui.com',
    allowedPathPrefixes: ['/docs/'], allowedQueryKeys: [],
    indexUrls: ['https://floating-ui.com/docs/getting-started'],
    rightsRef: 'FLOATING_UI_MIT', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Floating UI contributors — MIT; summaries by NexEdu',
    licenseUrl: 'https://github.com/floating-ui/floating-ui/blob/master/LICENSE',
    topicHints: ['floating ui', 'floating-ui', 'tooltip', 'popover', 'dropdown', 'anchor positioning', 'shift', 'flip', 'autoUpdate', 'overflow', 'clipping'],
  },
  {
    publisherKey: 'duckdb-docs', label: 'DuckDB Official Documentation', host: 'duckdb.org',
    allowedPathPrefixes: ['/docs/', '/sitemap.xml'], allowedQueryKeys: [],
    indexUrls: ['https://duckdb.org/sitemap.xml'], discoveryKind: 'SITEMAP_XML',
    rightsRef: 'DUCKDB_MIT', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'DuckDB Foundation contributors — MIT; summaries by NexEdu',
    licenseUrl: 'https://github.com/duckdb/duckdb-web/blob/main/LICENSE',
    topicHints: ['duckdb', 'parquet', 'olap', 'analytical sql', 'memory_limit', 'spill', 'temp_directory', 'out-of-core'],
  },
  {
    publisherKey: 'datafusion-docs', label: 'Apache DataFusion Official Documentation', host: 'datafusion.apache.org',
    allowedPathPrefixes: ['/user-guide/'], allowedQueryKeys: [],
    indexUrls: ['https://datafusion.apache.org/user-guide/', 'https://datafusion.apache.org/user-guide/configs.html'],
    rightsRef: 'APACHE_DATAFUSION_DOCS_APACHE_2_0', allowProviderExport: true, defaultFreshnessTtlMs: 86_400_000,
    attribution: 'Apache DataFusion contributors — Apache License 2.0; summaries by NexEdu',
    licenseUrl: 'https://github.com/apache/datafusion/blob/main/LICENSE.txt',
    topicHints: ['datafusion', 'apache datafusion', 'parquet', 'arrow', 'memory_pool', 'spill', 'fair_spill_pool', 'runtime.memory_limit'],
  },
] as const;

const SIGNED_QUERY_KEYS = new Set([
  'x-amz-signature',
  'x-amz-credential',
  'x-amz-security-token',
  'signature',
  'sig',
  'token',
  'auth',
  'key',
  'apikey',
  'api_key',
]);

export type MatchedPublisherUrl = {
  publisherKey: string;
  normalizedUrl: string;
  rightsRef: string;
  allowProviderExport: boolean;
  freshnessTtlMs: number;
};

/**
 * Validates and normalizes an external URL against the deny-by-default publisher manifest.
 * Rejects non-HTTPS, credentials, private IPs, signed queries, and unapproved hosts/paths.
 */
export function matchApprovedPublisherUrl(rawUrl: string, publisherKeys?: readonly string[]): MatchedPublisherUrl | null {
  let url: URL;
  try {
    url = validatePublicHttpsUrl(rawUrl);
  } catch {
    return null;
  }
  if (['tools.ietf.org', 'datatracker.ietf.org'].includes(url.hostname) && !url.search && !url.hash) {
    const rfc = /^\/(?:html\/|doc\/html\/)?rfc(\d{1,5})(?:\.html)?\/?$/u.exec(url.pathname);
    if (rfc) url = new URL(`https://www.rfc-editor.org/rfc/rfc${rfc[1]}.html`);
  }
  const host = url.hostname.toLowerCase();
  const scope = publisherKeys ?? LEGACY_APPROVED_PUBLISHER_KEYS;
  const publisher = APPROVED_PUBLISHERS.find((entry) => entry.host === host && scope.includes(entry.publisherKey));
  if (!publisher) return null;

  const pathMatch = publisher.allowedPathPrefixes.some((prefix) => url.pathname === prefix
    || url.pathname.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`));
  if (!pathMatch) return null;

  for (const key of url.searchParams.keys()) {
    const lower = key.toLowerCase();
    if (SIGNED_QUERY_KEYS.has(lower) || !publisher.allowedQueryKeys.includes(key)) {
      return null;
    }
  }

  if (publisher.markdownRoutes && !publisher.indexUrls.some(index => new URL(index).pathname === url.pathname)) {
    const route = /^\/((?:[a-z0-9-]+\/)*[a-z0-9-]+)(?:\.md|\/)?$/u.exec(url.pathname);
    if (!route) return null;
    url.pathname = `/${route[1]}.md`;
  }
  if (publisher.publisherKey === 'duckdb-docs' && url.pathname.startsWith('/docs/') && url.pathname.endsWith('.html')) {
    url.pathname = url.pathname.slice(0, -5);
  }
  url.hash = '';
  return {
    publisherKey: publisher.publisherKey,
    normalizedUrl: url.href,
    rightsRef: publisher.rightsRef,
    allowProviderExport: publisher.allowProviderExport,
    freshnessTtlMs: publisher.defaultFreshnessTtlMs,
  };
}

export type ResearchEvidenceProviderExportFields = Pick<
  ResearchEvidenceV1,
  'sourceKind' | 'publisherKey' | 'normalizedUrl' | 'entityId' | 'rightsRef' | 'rightsExpiry'
> & Partial<Pick<ResearchEvidenceV1, 'githubRights' | 'contentHash' | 'attribution' | 'licenseUrl'>>;

/**
 * Rechecks the current manifest and evidence rights before research evidence is sent to a provider.
 * `stale` is freshness metadata and is intentionally not treated as a rights/export denial here.
 */
export function isResearchEvidenceProviderExportable(
  evidence: ResearchEvidenceProviderExportFields,
  now = Date.now(),
  publisherKeys?: readonly string[],
): boolean {
  if (evidence.rightsExpiry) {
    const expiry = Date.parse(evidence.rightsExpiry);
    if (!Number.isFinite(expiry) || expiry <= now) return false;
  }

  if (evidence.sourceKind === 'EXTERNAL') {
    if (!evidence.normalizedUrl) return false;
    if (evidence.publisherKey === 'github-oss') {
      const proof = evidence.githubRights;
      return Boolean(proof && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/u.test(proof.repository)
        && /^[a-f0-9]{40}$/u.test(proof.commit) && /^[a-f0-9]{64}$/u.test(proof.licenseContentHash)
        && ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'CC0-1.0'].includes(proof.license)
        && /^(?:LICENSE|COPYING)(?:[.-](?:md|txt))?$/iu.test(proof.licensePath)
        && proof.readmeContentHash === evidence.contentHash
        && evidence.rightsRef === `GITHUB_OSS_${proof.license.replace(/[^a-zA-Z0-9]/gu, '_')}`
        && evidence.normalizedUrl === `https://raw.githubusercontent.com/${proof.repository}/${proof.commit}/README.md`
        && evidence.licenseUrl === `https://github.com/${proof.repository}/blob/${proof.commit}/${proof.licensePath}`
        && evidence.attribution?.includes(proof.repository));
    }
    const matched = matchApprovedPublisherUrl(evidence.normalizedUrl, publisherKeys ?? APPROVED_PUBLISHER_SCOPE_V2);
    return Boolean(
      matched?.allowProviderExport &&
      matched.publisherKey === evidence.publisherKey &&
      matched.rightsRef === evidence.rightsRef &&
      matched.normalizedUrl === evidence.normalizedUrl,
    );
  }

  return (
    evidence.sourceKind === 'NEXEDU_PUBLIC' &&
    evidence.publisherKey === 'nexedu-public-catalog' &&
    evidence.rightsRef === 'NEXEDU_PUBLIC_CATALOG' &&
    Boolean(evidence.entityId?.trim()) &&
    typeof evidence.normalizedUrl === 'string' &&
    /^\/roadmaps\/[a-z0-9]+(?:-[a-z0-9]+)*$/iu.test(evidence.normalizedUrl)
  );
}

export function getApprovedPublishersForFamilies(
  families: readonly string[],
  publisherKeys: readonly string[] = LEGACY_APPROVED_PUBLISHER_KEYS,
): ApprovedPublisher[] {
  const scope = APPROVED_PUBLISHERS.filter((entry) => publisherKeys.includes(entry.publisherKey));
  if (!families.length) return scope;
  const matched = [...new Set(families)].flatMap(key => {
    const publisher = scope.find(entry => entry.replacesDiscoveryFor === key) ?? scope.find(entry => entry.publisherKey === key);
    return publisher ? [publisher] : [];
  });
  return matched.length ? [...new Set(matched)] : scope;
}

export type StagedPublisher = {
  publisherKey: string;
  label: string;
  host: string;
  allowedPathPrefixes: readonly string[];
  rightsRef: string;
  approved: false;
  approvalStatus: 'HOLD_SOURCE_RIGHTS';
  allowProviderExport: false;
};

/**
 * Staged P1/P2 candidate publishers for non-Node/React and hosting/pricing comparisons.
 * Strictly unapproved and NEVER fetched unless separate PO source-rights approval moves
 * a vetted entry into APPROVED_PUBLISHERS.
 */
export const STAGED_P1_PUBLISHERS: readonly StagedPublisher[] = [
  {
    publisherKey: 'fastapi-docs',
    label: 'FastAPI Official Documentation',
    host: 'fastapi.tiangolo.com',
    allowedPathPrefixes: ['/tutorial/', '/advanced/', '/reference/'],
    rightsRef: 'PENDING_PO_APPROVAL_FASTAPI_MIT',
    approved: false,
    approvalStatus: 'HOLD_SOURCE_RIGHTS',
    allowProviderExport: false,
  },
  {
    publisherKey: 'cloudflare-workers-docs',
    label: 'Cloudflare Workers Platform & Pricing Docs',
    host: 'developers.cloudflare.com',
    allowedPathPrefixes: ['/workers/', '/pages/', '/d1/'],
    rightsRef: 'PENDING_PO_APPROVAL_CLOUDFLARE_DOCS',
    approved: false,
    approvalStatus: 'HOLD_SOURCE_RIGHTS',
    allowProviderExport: false,
  },
  {
    publisherKey: 'sqlite-docs',
    label: 'SQLite Official Documentation',
    host: 'sqlite.org',
    allowedPathPrefixes: ['/whentouse.html', '/wal.html', '/docs.html'],
    rightsRef: 'PENDING_PO_APPROVAL_SQLITE_PUBLIC_DOMAIN',
    approved: false,
    approvalStatus: 'HOLD_SOURCE_RIGHTS',
    allowProviderExport: false,
  },
  {
    publisherKey: 'nestjs-docs',
    label: 'NestJS Official Documentation',
    host: 'docs.nestjs.com',
    allowedPathPrefixes: ['/'],
    rightsRef: 'PENDING_PO_APPROVAL_NESTJS_MIT',
    approved: false,
    approvalStatus: 'HOLD_SOURCE_RIGHTS',
    allowProviderExport: false,
  },
] as const;

export function isExtendedPublishersEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NEXEDU_RESEARCH_EXTENDED_PUBLISHERS_ENABLED === 'true';
}

export function getCandidatePublisherInventory() {
  return [
    ...APPROVED_PUBLISHERS.map((p) => ({
      publisherKey: p.publisherKey,
      label: p.label,
      host: p.host,
      rightsRef: p.rightsRef,
      approved: true as const,
      allowProviderExport: p.allowProviderExport,
    })),
    ...STAGED_P1_PUBLISHERS.filter((entry) => !APPROVED_PUBLISHERS.some((approved) => approved.publisherKey === entry.publisherKey)).map((s) => ({
      publisherKey: s.publisherKey,
      label: s.label,
      host: s.host,
      rightsRef: s.rightsRef,
      approved: false as const,
      approvalStatus: s.approvalStatus,
      allowProviderExport: s.allowProviderExport,
    })),
  ];
}
