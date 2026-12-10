import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import {
  PinnedHttpError,
  fetchPinnedHttps,
  readBoundedResponseBody,
} from '@lms/nestjs-common';
import { RESEARCH_BOUNDS, type ResearchEvidenceV1, type ResearchPlanV1 } from '@lms/types';
import { load } from 'cheerio';
import {
  APPROVED_PUBLISHERS, getApprovedPublishersForFamilies, PUBLISHER_INDEX_POLICY_VERSION, PUBLISHER_INDEX_POLICY_VERSION_V2,
  matchApprovedPublisherUrl,
  type MatchedPublisherUrl,
} from './publisher-manifest.js';
import { githubRepositoryQueryHint } from './research-github.js';

export type ResearchCandidateRef = {
  evidenceId: string;
  sourceKind: 'EXTERNAL';
  publisherKey: string;
  normalizedUrl: string;
  title: string;
  rightsRef: string;
  score: number;
};

export type ResearchSearchPolicy = {
  policyVersion: string;
  publisherKeys?: readonly string[];
  maxIndexGets: number;
  onIndexGet?: () => void;
  versionConstraint?: string;
  seeds?: readonly string[];
  excludeUrls?: ReadonlySet<string>;
};

export type ResearchReadPolicy = {
  policyVersion: string;
  publisherKeys?: readonly string[];
  maxWireBytes: number;
  maxDecodedBytes: number;
  maxChars: number;
  maxExcerptChars?: number;
  hashCompleteSnapshot?: boolean;
  maxSourceGets?: number;
  queryTokens?: readonly string[];
  versionConstraint?: string;
  timeoutMs?: number;
  excludeUrls?: ReadonlySet<string>;
  preserveCandidateOrder?: boolean;
};

export type ResearchReaderDeps = {
  fetchUrl?: (url: URL, signal: AbortSignal) => Promise<IncomingMessage>;
};

const DEFAULT_WIRE_BYTES = 512 * 1024;
const DEFAULT_DECODED_BYTES = 2 * 1024 * 1024;
const DEFAULT_GET_TIMEOUT_MS = 6_000;
const DEFAULT_EXCERPT_CHARS = 2_400;
const discoveryCache = new Map<string, { body: string; mime: string; expiresAt: number }>();

async function defaultFetchUrl(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  return fetchPinnedHttps(url, {
    signal,
    headers: {
      accept: 'text/html, text/plain;q=0.9, application/xhtml+xml;q=0.8',
      'accept-encoding': 'gzip, deflate, br',
      'user-agent': 'NexEdu-ResearchAgent/1.0',
    },
    maxHeaderSize: 16 * 1024,
  });
}

const RESEARCH_STOPWORDS = new Set([
  'postgresql', 'postgres', 'w3c', 'wcag', 'census', 'bureau', 'compare', 'between',
  'using', 'official', 'documentation', 'manuals', 'manual', 'notes', 'check',
  'explain', 'summarize', 'what', 'does', 'with', 'from', 'that', 'this', 'the',
  'and', 'for', 'how', 'can', 'into', 'about', 'based', 'features', 'feature',
  'behavior', 'criteria', 'scope', 'public', 'all', 'in', 'or', 'of', 'by', 'are',
  'is', 'be', 'to', 'on', 'at', 'an', 'as', 'it', 'vs', 'theo', 'tai', 'lieu', 'chinh',
  'thuc', 'kiem', 'tra', 'xem', 'co', 'khong', 'hay', 've', 'giua', 'nhu',
  'nao', 'quy', 'dinh', 'gi', 'bang', 'cac', 'cua',
]);
const RESEARCH_STOPWORDS_V2 = new Set([...RESEARCH_STOPWORDS, 'version', 'versions', 'latest', 'current', 'phien', 'ban']);

const VI_EN_QUERY_EXPANSIONS: ReadonlyArray<[RegExp, readonly string[]]> = [
  [/co\s*so\s*du\s*lieu|csdl/gu, ['database', 'sql', 'postgresql']],
  [/sap\s*xep|thu\s*tu/gu, ['order', 'sort', 'limit']],
  [/gop|ket\s*hop|truy\s*van/gu, ['union', 'join', 'queries', 'combining']],
  [/xac\s*thuc|dang\s*nhap/gu, ['auth', 'authentication', 'oauth', 'jwt', 'session']],
  [/phan\s*quyen|uy\s*quyen/gu, ['authorization', 'rbac', 'access']],
  [/bao\s*mat|an\s*toan/gu, ['security', 'owasp', 'csrf', 'xss', 'ssrf']],
  [/tro\s*nang|tiep\s*can|khuyet\s*tat/gu, ['accessibility', 'wcag', 'focus', 'aria']],
  [/hieu\s*nang|toc\s*do/gu, ['performance', 'index', 'latency']],
  [/ban\s*sao|nhan\s*ban|du\s*phong/gu, ['replication', 'standby', 'failover']],
  [/chi\s*tiet\s*loi|bao\s*loi|xu\s*ly\s*loi/gu, ['error', 'problem', 'rfc9457']],
  [/sao\s*luu|khoi\s*phuc/gu, ['backup', 'recovery', 'restore']],
  [/kien\s*truc/gu, ['architecture', 'design', 'pattern']],
  [/\bwal\b|\bnas\b|\bnfs\b|chia\s*se|he\s*thong\s*tap\s*tin|o\s*mang/gu, ['network', 'filesystem', 'shared', 'memory', 'locking']],
  [/tuong\s*thich|trinh\s*duyet|du\s*phong\s*trinh\s*duyet/gu, ['fallback', 'compatibility', 'positioning']],
  [/bo\s*nho|tran\s*bo\s*nho|gioi\s*han|out-of-core|spill/gu, ['spill', 'memory', 'limit', 'tuning', 'temp_directory', 'memory_limit']],
  [/cuon|overflow|clipping/gu, ['scroll', 'clipping', 'overflow', 'shift', 'flip']],
  [/(?:phat|doc|tua)\s*lai\s*(?:cac\s*)?su\s*kien|event\s*replay|\breplay\b|luu\s*tru\s*(?:su\s*kien|du\s*lieu)|\bretention\b/gu, ['replay', 'stream', 'retention', 'offset', 'log', 'design']],
  [/luong\s*su\s*kien|luong\s*du\s*lieu|event\s*stream|\bstreams?\b/gu, ['stream', 'design', 'architecture', 'log']],
  [/nhieu\s*nhom\s*consumer|nhom\s*consumer|consumer\s*groups?|doc\s*doc\s*lap|tieu\s*thu\s*doc\s*lap/gu, ['consumer', 'group', 'offset', 'stream', 'design']],
  [/hang\s*doi|message\s*broker/gu, ['queue', 'quorum', 'broker', 'stream', 'consumer']],
  [/tai\s*tep|tai\s*file|upload|multipart/gu, ['upload', 'file', 'multipart', 'adapter', 'performance']],
];

function foldVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{Diacritic}+/gu, '')
    .replace(/đ/gu, 'd')
    .replace(/Đ/gu, 'D')
    .toLowerCase();
}

function tokenizeResearchTermsForScope(text: string, expanded: boolean, applySynExpansions = true): string[] {
  const folded = foldVietnamese(text);
  const lower = expanded ? folded : text.toLowerCase();
  const stopwords = expanded ? RESEARCH_STOPWORDS_V2 : RESEARCH_STOPWORDS;
  const rawTokens = lower.split(/[^a-z0-9_]+/u).filter((t) => t.length >= 2 && !stopwords.has(t)
    && (!expanded || !isVersionOnlyTerm(t)));
  const out = new Set<string>();
  for (const token of rawTokens) {
    out.add(token);
    if (token.includes('_')) {
      for (const part of token.split('_')) {
        if (part.length >= 2 && !stopwords.has(part)) out.add(part);
      }
    }
  }
  if (applySynExpansions) {
    for (const [pattern, expansions] of VI_EN_QUERY_EXPANSIONS) {
      pattern.lastIndex = 0;
      if (pattern.test(folded)) {
        for (const kw of expansions) out.add(kw);
      }
    }
  }
  return [...out];
}

export function tokenizeResearchTerms(text: string): string[] {
  return tokenizeResearchTermsForScope(text, false);
}

export function tokenizeResearchTermsV2(text: string): string[] {
  return tokenizeResearchTermsForScope(text, true);
}

function isVersionOnlyTerm(token: string): boolean {
  return /^v\d+(?:[._-]\d+)*$/iu.test(token);
}

function researchTermForms(value: string): Set<string> {
  const term = foldVietnamese(value);
  const forms = new Set([term]);
  if (term.length > 4 && term.endsWith('ies')) forms.add(`${term.slice(0, -3)}y`);
  if (term.length > 4 && term.endsWith('s') && !term.endsWith('ss')) forms.add(term.slice(0, -1));
  if (term.length > 5 && term.endsWith('ing')) {
    let stem = term.slice(0, -3);
    if (/(.)\1$/u.test(stem)) stem = stem.slice(0, -1);
    forms.add(stem);
    if (!stem.endsWith('e')) forms.add(`${stem}e`);
  }
  if (term.length > 4 && term.endsWith('ed')) {
    let stem = term.slice(0, -2);
    if (/(.)\1$/u.test(stem)) stem = stem.slice(0, -1);
    forms.add(stem);
    if (!stem.endsWith('e')) forms.add(`${stem}e`);
  }
  return forms;
}

export function matchingResearchTerms(text: string, queryTokens: readonly string[]): Set<string> {
  // Tokenize candidate URLs/titles literally so query-synonym expansions never fabricate false path hits.
  const sourceTerms = tokenizeResearchTermsForScope(text, true, false).flatMap((term) => [...researchTermForms(term)]);
  const source = new Set(sourceTerms);
  return new Set(queryTokens.filter((token) => !isVersionOnlyTerm(token)
    && !/^\d{1,2}$/u.test(token)
    && !RESEARCH_STOPWORDS_V2.has(token)
    && [...researchTermForms(token)].some((form) => source.has(form))));
}

export function inferVersionConstraint(
  explicit: string | undefined,
  goal: string,
  queries: readonly string[] = [],
): string | undefined {
  const trimmed = explicit?.trim();
  if (trimmed) return trimmed;
  const corpus = `${goal} ${queries.join(' ')}`;
  const pg = /\b(?:postgresql|postgres|pg)\s*(?:v)?(1[4-9]|2\d)\b/iu.exec(corpus);
  if (pg) return pg[1];
  const node = /\bnode(?:\.js)?\s*(?:v)?(18|20|22|24)\b/iu.exec(corpus);
  if (node) return node[1];
  const wcag = /\bwcag\s*(2\.[0-2])\b/iu.exec(corpus);
  if (wcag) return wcag[1];
  return undefined;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function hasBoundaryToken(text: string, token: string): boolean {
  const escaped = escapeRegExp(token.toLowerCase());
  return new RegExp(`(?:^|[^a-z0-9.])${escaped}(?:[^a-z0-9]|$)`, 'u').test(text);
}

function hasVersionPathSegment(path: string): boolean {
  return path.split('/').some((segment) => /^(?:v\d+(?:\.\d+)*|\d{2}|\d+\.\d+(?:\.\d+)?)$/iu.test(segment));
}

const HOST_NOISE_LABELS = new Set(['www', 'docs', 'api', 'developer', 'cheatsheetseries', 'raw', 'githubusercontent', 'com', 'org', 'io', 'dev', 'net', 'edu', 'gov']);

function scoreCandidate(
  url: string,
  title: string,
  queryTokens: Set<string>,
  versionConstraint?: string,
  improvedRanking = false,
): number {
  const lowerUrl = url.toLowerCase();
  let urlPath = lowerUrl;
  let urlHost = '';
  try {
    const parsedUrl = new URL(url);
    urlPath = parsedUrl.pathname.toLowerCase();
    urlHost = parsedUrl.hostname.toLowerCase();
  } catch {
    urlPath = lowerUrl;
  }
  const hostStemText = urlHost
    .split('.')
    .filter((label) => label && !HOST_NOISE_LABELS.has(label))
    .join(' ');
  const lowerTitle = title.toLowerCase();
  const haystack = `${lowerTitle} ${urlPath}`;
  const pathMatches = improvedRanking ? matchingResearchTerms(urlPath, [...queryTokens]) : undefined;
  const hostMatches = improvedRanking && hostStemText ? matchingResearchTerms(hostStemText, [...queryTokens]) : undefined;
  const titleMatches = improvedRanking ? matchingResearchTerms(lowerTitle, [...queryTokens]) : undefined;
  let score = 0;
  let tokenMatches = 0;

  for (const token of queryTokens) {
    if (improvedRanking && (isVersionOnlyTerm(token) || /^\d{1,2}$/u.test(token) || RESEARCH_STOPWORDS_V2.has(token))) continue;
    const pathMatch = improvedRanking ? pathMatches!.has(token)
      : hasBoundaryToken(urlPath, token) || (token.length >= 5 && urlPath.includes(token));
    const hostMatch = improvedRanking
      ? Boolean(hostMatches?.has(token))
      : Boolean(hostStemText && hasBoundaryToken(hostStemText, token));
    const titleMatch = improvedRanking ? titleMatches!.has(token)
      : hasBoundaryToken(lowerTitle, token) || (token.length >= 5 && lowerTitle.includes(token));
    if (pathMatch) {
      score += 14;
      tokenMatches++;
    } else if (hostMatch) {
      score += 12;
      tokenMatches++;
    } else if (titleMatch) {
      score += 10;
      tokenMatches++;
    }
  }

  const lastSegment = urlPath.replace(/\/+$/u, '').split('/').pop()?.replace(/\.(?:html|md)$/u, '') ?? '';
  if (lastSegment) {
    const lastSegmentForms = researchTermForms(foldVietnamese(lastSegment));
    if ([...queryTokens].some((t) => t.length >= 4 && !RESEARCH_STOPWORDS_V2.has(t)
      && [...researchTermForms(t)].some((form) => lastSegmentForms.has(form)))) {
      score += 8;
    }
  }

  if (improvedRanking && !versionConstraint?.trim() && (hasVersionPathSegment(urlPath) || urlPath.includes('/next/'))) score -= 8;
  if (urlPath.includes('/docs/next/')) score -= 6;
  if (urlPath.includes('/blog/')) score -= 6;
  const wantsCli = [...queryTokens].some((t) => ['cli', 'sh', 'script', 'command', 'man'].includes(t));
  if (!wantsCli && (urlPath.includes('-sh/') || urlPath.includes('/man/'))) score -= 18;
  const archTopics = ['replay', 'retention', 'offset', 'log', 'design', 'architecture', 'consumer', 'group', 'stream', 'streams'];
  if ((urlPath.endsWith('/design/') || urlPath.endsWith('/design/design/')) && archTopics.some((t) => queryTokens.has(t))) {
    score += 12;
    tokenMatches++;
  }

  // Domain hub affinity so table-of-contents entries for Functions/Queries/SQL rank cleanly above minor chapters.
  if (urlPath.endsWith('/functions.html') && (queryTokens.has('json') || queryTokens.has('sql') || queryTokens.has('table'))) {
    score += 28;
    tokenMatches++;
  }
  const pgQueryTopics = ['union', 'intersect', 'except', 'order', 'sort', 'limit', 'offset', 'select', 'join', 'group', 'having', 'distinct', 'queries', 'combining', 'subquery', 'cte', 'window'];
  if (urlPath.endsWith('/queries.html') && pgQueryTopics.some((t) => queryTokens.has(t))) {
    score += 52;
    tokenMatches++;
  }
  const pgSqlTopics = ['select', 'union', 'order', 'insert', 'update', 'delete', 'create', 'index', 'sql'];
  if ((urlPath.endsWith('/sql-commands.html') || urlPath.endsWith('/sql.html') || urlPath.endsWith('/sql-syntax.html'))
    && pgSqlTopics.some((t) => queryTokens.has(t))) {
    score += 12;
    tokenMatches++;
  }
  const ddlTokens = ['create', 'alter', 'drop', 'grant', 'revoke', 'savepoint', 'transaction', 'ddl'];
  if (
    !ddlTokens.some((t) => queryTokens.has(t)) &&
    /\/sql-(?:create|alter|drop|grant|revoke|comment|security|import|reassign|refresh|reset|set|show|start|end|abort|begin|commit|rollback|savepoint|release)/u.test(urlPath)
  ) {
    score -= 28;
  }
  const pgDdlTopics = ['ddl', 'generated', 'virtual', 'stored', 'column', 'columns', 'identity', 'constraint', 'constraints', 'partition', 'partitioning', 'table', 'schema'];
  if ((urlPath.endsWith('/ddl.html') || urlPath.includes('/ddl-')) && pgDdlTopics.some((t) => queryTokens.has(t))) {
    score += 18;
    tokenMatches++;
  }
  const wantsReleaseNotes = ['release', 'changelog', 'changes', 'migration', 'upgrade', 'notes'].some((t) => queryTokens.has(t));
  if ((lowerUrl.endsWith('/release.html') || /\/release-\d+\.html$/u.test(lowerUrl)) && wantsReleaseNotes) {
    score += 8;
  }
  if (
    lowerUrl.includes('/intro-') ||
    lowerUrl.includes('/glossary') ||
    lowerUrl.includes('release-prior') ||
    /\/release-\d+-\d+\.html$/u.test(lowerUrl)
  ) {
    score -= 20;
  }
  const installTokens = ['install', 'installation', 'binaries', 'meson', 'make', 'compile', 'build', 'windows', 'source'];
  const wantsInstall = installTokens.some((t) => queryTokens.has(t));
  if (
    !wantsInstall &&
    (urlPath.includes('/install') ||
      urlPath.includes('/bookindex') ||
      urlPath.includes('/bug-reporting') ||
      urlPath.includes('/history') ||
      urlPath.endsWith('/source.html'))
  ) {
    score -= 22;
  }
  // Deprioritize obscure PostgreSQL internals/wire-protocol chapters unless explicitly queried.
  if (
    (lowerUrl.includes('/bki.html') ||
      lowerUrl.includes('/protocol.html') ||
      lowerUrl.includes('/protocol-') ||
      lowerUrl.includes('system-catalog-initial') ||
      lowerUrl.includes('/regress') ||
      lowerUrl.includes('/nls')) &&
    !queryTokens.has('bki') &&
    !queryTokens.has('wire') &&
    !queryTokens.has('catalog')
  ) {
    score -= 25;
  }

  if (versionConstraint) {
    const trimmed = versionConstraint.trim().toLowerCase();
    const majorMatch = /^\d{1,2}$/u.exec(trimmed);
    const pgReleaseMatch = /\/docs\/release\/(\d+)\.(\d+)/u.exec(lowerUrl);
    const pgDocsMatch = /\/docs\/(\d{1,2})\//u.exec(urlPath);

    if (majorMatch && pgReleaseMatch && pgReleaseMatch[1] !== trimmed) {
      // Penalize minor patch releases such as 10.16 or 14.16 when user asked for major version 16.
      score -= 35;
    } else if (majorMatch && pgDocsMatch && pgDocsMatch[1] !== trimmed) {
      score -= 40;
    } else if (majorMatch && pgReleaseMatch && pgReleaseMatch[1] === trimmed) {
      // Exact major release-notes path ranks positively when explicitly matching requested versionConstraint.
      score += tokenMatches > 0 ? 38 : 20;
    } else if (tokenMatches > 0 && (
      lowerUrl.includes(`/docs/${trimmed}/`) ||
      hasBoundaryToken(haystack, trimmed)
    )) {
      score += 35;
    } else if (tokenMatches > 0 && trimmed.length >= 3 && haystack.includes(trimmed.replace(/\s+/gu, ''))) {
      score += 25;
    }
  }

  if (tokenMatches > 0 && (/\/docs\/1[6-8]\//u.test(lowerUrl) || lowerUrl.includes('/wai/wcag22/'))) {
    score += 12;
  } else if (tokenMatches > 0 && (lowerUrl.includes('/tr/') || lowerUrl.includes('/release/'))) {
    score += 3;
  }
  if (tokenMatches > 0 && !versionConstraint) {
    const minorVerMatch = /\/docs\/(\d+)\.(\d+)\//u.exec(lowerUrl);
    if (minorVerMatch) {
      const major = Number(minorVerMatch[1]);
      const minor = Number(minorVerMatch[2]);
      if (Number.isFinite(major) && Number.isFinite(minor)) {
        score += Math.min(3, major * 0.5 + minor * 0.05);
      }
    }
  }
  return score;
}

function selectIndexUrlsForQuery(
  publisherKey: string,
  indexUrls: readonly string[],
  queryTokens: Set<string>,
  versionConstraint?: string,
  improvedRanking = false,
): string[] {
  const ver = versionConstraint?.trim().toLowerCase();
  if (publisherKey === 'postgresql-docs') {
    const requestedVersions = ['16', '17', '18'].filter(
      (v) => ver === v || queryTokens.has(v),
    );
    const chosen: string[] = [];
    for (const v of requestedVersions) {
      const match = indexUrls.find((u) => u.includes(`/docs/${v}/index.html`));
      if (match) chosen.push(match);
    }
    if (chosen.length === 0 && improvedRanking) {
      const current = indexUrls.find((url) => new URL(url).pathname.endsWith('/docs/current/index.html'));
      if (current) return [current];
    }
    if (chosen.length === 0) {
      const manuals = indexUrls.find((u) => u.endsWith('/docs/manuals/'));
      if (manuals) chosen.push(manuals);
    }
    const release = indexUrls.find((u) => u.endsWith('/docs/release/'));
    if (release) chosen.push(release);
    return chosen.length > 0 ? chosen : [...indexUrls];
  }

  if (publisherKey === 'w3c-standards') {
    const isWcag = [...queryTokens].some((t) => t.includes('wcag') || t.includes('focus') || t.includes('accessib'));
    const sorted = [...indexUrls].sort((a, b) => {
      const aW = a.includes('WCAG22') ? 1 : 0;
      const bW = b.includes('WCAG22') ? 1 : 0;
      return isWcag ? bW - aW : aW - bW;
    });
    return isWcag ? sorted : sorted.filter((u) => !u.includes('WCAG22'));
  }

  if (publisherKey === 'nodejs-docs') {
    const preferV22 = versionConstraint?.trim() === '22' || queryTokens.has('22');
    const preferLearn = [...queryTokens].some((t) => t.includes('getting') || t.includes('started') || t.includes('learn') || t.includes('architecture'));
    return [...indexUrls].sort((a, b) => {
      if (preferV22) {
        const a22 = a.includes('latest-v22.x') ? 1 : 0;
        const b22 = b.includes('latest-v22.x') ? 1 : 0;
        if (a22 !== b22) return b22 - a22;
      }
      const aL = a.endsWith('/learn') ? 1 : 0;
      const bL = b.endsWith('/learn') ? 1 : 0;
      return preferLearn ? bL - aL : aL - bL;
    });
  }

  if (publisherKey === 'react-docs') {
    const preferRef = [...queryTokens].some((t) =>
      t.includes('hook') || t.includes('component') || t.includes('server') || t.includes('reference')
      || /^use(?:state|reducer|ref|effect|memo|callback|context|id|transition)$/u.test(t));
    return [...indexUrls].sort((a, b) => {
      const aR = a.includes('/reference/') ? 1 : 0;
      const bR = b.includes('/reference/') ? 1 : 0;
      return preferRef ? bR - aR : aR - bR;
    });
  }

  if (publisherKey === 'ietf-rfc') {
    const wantJwt = queryTokens.has('jwt') || queryTokens.has('token') || queryTokens.has('stateless');
    const wantOAuth = queryTokens.has('oauth') || queryTokens.has('auth') || queryTokens.has('authentication')
      || queryTokens.has('9700') || queryTokens.has('pkce') || queryTokens.has('implicit');
    const wantIntrospection = queryTokens.has('7662') || queryTokens.has('introspection') || queryTokens.has('opaque');
    const wantError = queryTokens.has('error') || queryTokens.has('problem') || queryTokens.has('api');
    const scoreRfc = (u: string) =>
      (wantOAuth && u.includes('rfc9700') ? 4 : 0) +
      (wantIntrospection && u.includes('rfc7662') ? 4 : 0) +
      (wantJwt && (u.includes('rfc8725') || u.includes('rfc7519')) ? 3 : 0) +
      (wantOAuth && u.includes('rfc6749') ? 2 : 0) +
      (wantError && u.includes('rfc9457') ? 2 : 0) +
      (u.includes('rfc9110') ? 1 : 0);
    return [...indexUrls].sort((a, b) => scoreRfc(b) - scoreRfc(a));
  }

  if (publisherKey === 'mdn-docs') {
    const preferCss = [...queryTokens].some((t) =>
      t.includes('css') || t.includes('anchor') || t.includes('popover')
      || t.includes('overflow') || t.includes('clipping') || t.includes('scroll') || t.includes('layout'),
    );
    return [...indexUrls].sort((a, b) => {
      const aCss = a.endsWith('/Web/CSS') ? 1 : 0;
      const bCss = b.endsWith('/Web/CSS') ? 1 : 0;
      return preferCss ? bCss - aCss : aCss - bCss;
    });
  }

  return [...indexUrls];
}

function extractVersionFromUrlOrHtml(url: string, title: string): string | undefined {
  const pgMatch = /\/docs\/(\d{2}(?:\.\d+)?)\//u.exec(url) ?? /\/docs\/release\/(\d{2}(?:\.\d+)?)/u.exec(url);
  if (pgMatch) return pgMatch[1];
  const wcagMatch = /WCAG(\d{2})/iu.exec(url) ?? /WCAG\s+(\d\.\d)/iu.exec(title);
  if (wcagMatch) return wcagMatch[1];
  const rfcMatch = /\/rfc\/(rfc\d{4})\.html/iu.exec(url);
  if (rfcMatch) return rfcMatch[1].toUpperCase();
  const nodeDistMatch = /\/dist\/latest-v(\d+)\.x\//iu.exec(url);
  if (nodeDistMatch) return nodeDistMatch[1];
  const nodeVer = /Node\.js v(\d+(?:\.\d+\.\d+)?)/iu.exec(title);
  if (nodeVer) return `v${nodeVer[1]}`;
  return undefined;
}

type ExtractedSection = {
  heading: string;
  body: string;
  score: number;
  hasCodeOrTable?: boolean;
};

function scoreTextOverlap(text: string, queryTokens: readonly string[], hasCodeOrTable = false, improvedRanking = false): number {
  if (!queryTokens.length) return 0;
  if (!improvedRanking) {
    const lower = text.toLowerCase();
    let score = 0;
    let hits = 0;
    for (const token of queryTokens) {
      if (token.length < 2 || !lower.includes(token.toLowerCase())) continue;
      hits++;
      score += token.includes('_') ? 25 : 10;
    }
    return score + (hasCodeOrTable && hits > 0 ? 15 : 0);
  }
  const matches = matchingResearchTerms(text, queryTokens);
  const hits = matches.size;
  let score = [...matches].reduce((sum, token) => sum + (token.includes('_') ? 25 : 10), 0);
  if (hasCodeOrTable && hits > 0) {
    score += 15;
  }
  return score;
}

function selectRelevantSections(
  sections: ExtractedSection[],
  maxExcerptChars: number,
  fallbackText: string,
  queryTokens: readonly string[],
  improvedRanking = false,
): { excerpt: string; bestLocator?: string } {
  const scored = sections.filter((s) => s.score > 0 && s.body.length > 0);
  if (scored.length === 0) {
    return { excerpt: fallbackText.slice(0, maxExcerptChars) };
  }

  let ordered: ExtractedSection[];
  const coverageSections = new Set<ExtractedSection>();
  if (!improvedRanking) {
    ordered = [...scored].sort((a, b) => b.score - a.score);
  } else {
    const remaining = scored.map((section) => ({ section,
      headingTerms: matchingResearchTerms(section.heading, queryTokens),
      bodyTerms: matchingResearchTerms(section.body, queryTokens) }));
    const uncovered = new Set(queryTokens.filter((token) => !isVersionOnlyTerm(token) && !RESEARCH_STOPWORDS_V2.has(token)));
    ordered = [];
    while (remaining.length > 0) {
      const ranked = remaining.map((entry) => ({ entry,
        score: [...entry.headingTerms].filter((token) => uncovered.has(token)).length * 30
          + [...entry.bodyTerms].filter((token) => uncovered.has(token)).length * 10
          + (entry.section.hasCodeOrTable && [...entry.bodyTerms].some((token) => uncovered.has(token)) ? 15 : 0) }))
        .sort((a, b) => b.score - a.score);
      const next = ranked[0];
      if (!next || next.score <= 0) break;
      ordered.push(next.entry.section);
      coverageSections.add(next.entry.section);
      remaining.splice(remaining.indexOf(next.entry), 1);
      for (const token of next.entry.headingTerms) uncovered.delete(token);
      for (const token of next.entry.bodyTerms) uncovered.delete(token);
    }
    ordered.push(...remaining.map(({ section }) => section).sort((a, b) => b.score - a.score));
  }
  const parts: string[] = [];
  let used = 0;

  const lead = fallbackText.slice(0, Math.min(120, Math.floor(maxExcerptChars * 0.08))).trim();
  if (lead) {
    parts.push(lead);
    used += lead.length;
  }

  let coverageRemaining = coverageSections.size;
  for (const sec of ordered) {
    const remaining = maxExcerptChars - used - 2;
    if (remaining < 80) break;
    const heading = sec.heading ? `## ${sec.heading}\n` : '';
    // Reserve room for sections covering other requirements before filling with background.
    const sectionBudget = coverageSections.has(sec) ? Math.floor(remaining / coverageRemaining--) : remaining;
    const bodyBudget = Math.max(40, sectionBudget - heading.length - 1);
    const body = improvedRanking ? selectRelevantBodyWindow(sec.body, queryTokens, bodyBudget) : sec.body;
    const slice = `${heading}${body}`.slice(0, remaining).trim();
    if (!slice) continue;
    parts.push(slice);
    used += slice.length + 2;
  }

  const topHeading = ordered[0]?.heading;
  return {
    excerpt: parts.join('\n\n').slice(0, maxExcerptChars),
    ...(topHeading ? { bestLocator: `heading:${topHeading.slice(0, 120)}` } : {}),
  };
}

function selectRelevantBodyWindow(text: string, queryTokens: readonly string[], maxChars: number): string {
  if (text.length <= maxChars) return text;
  const queryForms = queryTokens.filter((token) => !isVersionOnlyTerm(token) && !RESEARCH_STOPWORDS_V2.has(token))
    .map((token) => researchTermForms(token));
  const starts = new Set([0]);
  const headroom = Math.min(48, Math.floor(maxChars * 0.12));
  for (const word of text.matchAll(/[\p{L}\p{N}_]+/gu)) {
    if (queryForms.some((forms) => [...researchTermForms(word[0]!)].some((form) => forms.has(form)))) {
      starts.add(Math.max(0, word.index! - headroom));
      if (starts.size >= 64) break;
    }
  }
  let bestStart = 0;
  let bestScore = -1;
  for (const start of starts) {
    const score = scoreTextOverlap(text.slice(start, start + maxChars), queryTokens, false, true);
    if (score > bestScore) { bestStart = start; bestScore = score; }
  }
  const end = Math.min(text.length, bestStart + maxChars);
  return `${bestStart > 0 ? '…' : ''}${text.slice(bestStart, end).trim()}${end < text.length ? '…' : ''}`.slice(0, maxChars);
}

export function selectResearchTextExcerpt(
  text: string,
  queryTokens: readonly string[],
  maxExcerptChars: number,
  policyVersion = PUBLISHER_INDEX_POLICY_VERSION,
): string {
  const improvedRanking = policyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2;
  const trimmed = text.trim();
  if (trimmed.length <= maxExcerptChars || queryTokens.length === 0) return trimmed.slice(0, maxExcerptChars);
  const blocks = trimmed.split(/\n(?=#{1,6}\s)/u);
  if (blocks.length < 2) return trimmed.slice(0, maxExcerptChars);
  const sections = blocks.map(section => {
    const heading = /^#{1,6}\s+([^\n]+)/u.exec(section)?.[1] ?? '';
    const body = heading ? section.slice(section.indexOf('\n') + 1) : section;
    const sectionBody = improvedRanking ? body : body.slice(0, Math.floor(maxExcerptChars / 3));
    return { heading, body: sectionBody,
      score: scoreTextOverlap(heading, queryTokens, false, improvedRanking) * 3
        + scoreTextOverlap(sectionBody, queryTokens, false, improvedRanking) };
  });
  return selectRelevantSections(sections, maxExcerptChars, trimmed, queryTokens, improvedRanking).excerpt;
}

function extractInertTextAndTitle(
  html: string,
  maxChars: number,
  maxExcerptChars: number,
  queryTokens: readonly string[] = [],
  baseUrl?: string,
  versionConstraint?: string,
  policyVersion = PUBLISHER_INDEX_POLICY_VERSION,
): { title: string; text: string; excerpt: string; locator: string; childCandidates: ResearchCandidateRef[] } {
  const improvedRanking = policyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2;
  const $ = load(html);
  const rawTitle = $('head > title').first().text().trim() || $('h1').first().text().trim() || 'Untitled Source';
  $('script,style,noscript,iframe,form,nav,header,footer,svg,canvas,template,[hidden],[aria-hidden="true"]').remove();
  $('br').replaceWith('\n');

  const rootEl = $('main,article,[role="main"]').first();
  const hasRootEl = rootEl.length > 0;
  const queryDom = (selector: string) => (hasRootEl ? rootEl.find(selector) : $(selector));

  const childCandidates: ResearchCandidateRef[] = [];
  if (baseUrl && queryTokens.length > 0) {
    const tokenSet = new Set(queryTokens);
    const seenChild = new Set<string>();
    const basePgVersion = /\/docs\/(\d{1,2})\//u.exec(baseUrl)?.[1];
    queryDom('a[href]').each((_i, el) => {
      const href = $(el).attr('href');
      if (!href) return;
      let resolved: string;
      try {
        resolved = new URL(href, baseUrl).href;
      } catch {
        return;
      }
      const matched = matchApprovedPublisherUrl(resolved);
      if (!matched || matched.normalizedUrl === baseUrl || seenChild.has(matched.normalizedUrl)) return;
      if (basePgVersion) {
        const childPgVersion = /\/docs\/(\d{1,2})\//u.exec(matched.normalizedUrl)?.[1];
        if (childPgVersion && childPgVersion !== basePgVersion) return;
      }
      seenChild.add(matched.normalizedUrl);
      const linkText = $(el).text().replace(/\s+/g, ' ').trim() || matched.normalizedUrl;
      const score = scoreCandidate(matched.normalizedUrl, linkText, tokenSet, versionConstraint, improvedRanking);
      if (score >= 14) {
        childCandidates.push({
          evidenceId: `ev-${createHash('sha256').update(matched.normalizedUrl).digest('hex').slice(0, 12)}`,
          sourceKind: 'EXTERNAL',
          publisherKey: matched.publisherKey,
          normalizedUrl: matched.normalizedUrl,
          title: linkText.slice(0, 280),
          rightsRef: matched.rightsRef,
          score,
        });
      }
    });
    childCandidates.sort((a, b) => b.score - a.score);
  }

  const sections: ExtractedSection[] = [];
  let currentHeading = '';
  let currentParts: string[] = [];
  let currentHasCodeOrTable = false;
  const flushSection = () => {
    const body = currentParts.join(' ').replace(/\s+/g, ' ').trim();
    if (body.length > 0) {
      const headingBonus = scoreTextOverlap(currentHeading, queryTokens, false, improvedRanking) * 2;
      const bodyScore = scoreTextOverlap(body, queryTokens, currentHasCodeOrTable, improvedRanking);
      sections.push({ heading: currentHeading, body, score: headingBonus + bodyScore, hasCodeOrTable: currentHasCodeOrTable });
    }
    currentParts = [];
    currentHasCodeOrTable = false;
  };

  queryDom('h1,h2,h3,h4,p,li,tr,pre,blockquote').each((_i, el) => {
    const tag = ('tagName' in el ? String(el.tagName) : '').toLowerCase();
    const block = $(el).clone();
    // Descendant blocks are visited separately; retain only this block's own inline text.
    block.find('p,li,tr,pre,blockquote').remove();
    const clean = block.text().replace(/\s+/g, ' ').trim();
    if (!clean) return;
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      flushSection();
      currentHeading = clean.slice(0, 180);
    } else {
      if (tag === 'pre' || tag === 'tr') currentHasCodeOrTable = true;
      currentParts.push(clean);
    }
  });
  flushSection();

  $('p,li,h1,h2,h3,h4,section,div,tr').append('\n');
  const firstHeading = queryDom('h1,h2').first().text().trim() || $('h1,h2').first().text().trim();
  let locator = firstHeading ? `heading:${firstHeading.slice(0, 120)}` : 'document:main';
  const fullText = (hasRootEl ? rootEl.text() : $.root().text())
    .replace(/[\t \r]+/g, ' ')
    .replace(/\n\s*\n/g, '\n')
    .trim();

  const text = fullText.slice(0, maxChars);
  let excerpt = text.slice(0, maxExcerptChars);
  if (queryTokens.length > 0 && fullText.length > maxExcerptChars) {
    const selected = selectRelevantSections(sections, maxExcerptChars, fullText, queryTokens, improvedRanking);
    excerpt = selected.excerpt;
    if (selected.bestLocator) locator = selected.bestLocator;
  }

  return { title: rawTitle.slice(0, 280), text, excerpt, locator, childCandidates };
}

/**
 * Validates and deduplicates user-supplied seed URLs against the approved publisher manifest.
 * Counts rejected entries without exposing raw rejected URLs or internal addresses.
 */
export function partitionResearchSeeds(seeds: readonly string[], publisherKeys?: readonly string[]): {
  approvedSeeds: MatchedPublisherUrl[];
  rejectedSeedCount: number;
  rejectedSeedIndexes: number[];
} {
  const seen = new Set<string>();
  const approvedSeeds: MatchedPublisherUrl[] = [];
  let rejectedSeedCount = 0;
  const rejectedSeedIndexes: number[] = [];

  for (const [index, seed] of seeds.entries()) {
    const matched = matchApprovedPublisherUrl(seed, publisherKeys);
    if (!matched) {
      if (githubRepositoryQueryHint(seed)) continue;
      rejectedSeedCount++;
      rejectedSeedIndexes.push(index);
      continue;
    }
    if (!seen.has(matched.normalizedUrl)) {
      seen.add(matched.normalizedUrl);
      approvedSeeds.push(matched);
    }
  }

  return { approvedSeeds, rejectedSeedCount, rejectedSeedIndexes };
}

/**
 * Discovers, filters, deduplicates, and ranks approved publisher links from index pages and user seeds.
 */
export async function searchPublisherIndex(
  plan: ResearchPlanV1,
  policy: ResearchSearchPolicy,
  signal: AbortSignal,
  deps: ResearchReaderDeps = {},
): Promise<ResearchCandidateRef[]> {
  const fetchFn = deps.fetchUrl ?? defaultFetchUrl;
  const publishers = getApprovedPublishersForFamilies(plan.publisherFamilies, policy.publisherKeys);
  const improvedRanking = policy.policyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2;
  const tokenize = improvedRanking ? tokenizeResearchTermsV2 : tokenizeResearchTerms;
  const queryTokens = new Set<string>([
    ...plan.queries.flatMap(tokenize),
    ...plan.subQuestions.flatMap((q) => tokenize(q.question)),
  ]);

  const seenUrls = new Map<string, ResearchCandidateRef>();
  let indexGets = 0;

  // Include explicit user-provided seeds (up to maxSeeds) if they pass the deny-by-default manifest.
  const { approvedSeeds } = partitionResearchSeeds((policy.seeds ?? []).slice(0, RESEARCH_BOUNDS.maxSeeds), policy.publisherKeys);
  for (const matched of approvedSeeds) {
    if (!seenUrls.has(matched.normalizedUrl)) {
      seenUrls.set(matched.normalizedUrl, {
        evidenceId: `ev-${createHash('sha256').update(matched.normalizedUrl).digest('hex').slice(0, 12)}`,
        sourceKind: 'EXTERNAL',
        publisherKey: matched.publisherKey,
        normalizedUrl: matched.normalizedUrl,
        title: matched.normalizedUrl,
        rightsRef: matched.rightsRef,
        score: policy.policyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2
          ? Math.max(100, scoreCandidate(matched.normalizedUrl, '', queryTokens, policy.versionConstraint, improvedRanking)) : 120,
      });
    }
  }

  const proposed = plan.queries.join(' ');
  const directUrls = [...proposed.matchAll(/https:\/\/[^\s<>"']+/gu)].map((match) => match[0]);
  for (const match of proposed.matchAll(/\brfc\s*(\d{1,5})\b/giu)) directUrls.push(`https://www.rfc-editor.org/rfc/rfc${match[1]}.html`);
  for (const raw of directUrls.slice(0, 12)) {
    const matched = matchApprovedPublisherUrl(raw, policy.publisherKeys);
    if (!matched || !publishers.some((publisher) => publisher.publisherKey === matched.publisherKey)) continue;
    if (seenUrls.has(matched.normalizedUrl)) continue;
    seenUrls.set(matched.normalizedUrl, { evidenceId: `ev-${createHash('sha256').update(matched.normalizedUrl).digest('hex').slice(0, 12)}`,
      sourceKind: 'EXTERNAL', publisherKey: matched.publisherKey, normalizedUrl: matched.normalizedUrl, title: matched.normalizedUrl,
      rightsRef: matched.rightsRef, score: 90 });
  }

  // Round-robin 1 index URL per publisher first so multi-publisher blueprints discover every family before budget runs out.
  const perPublisherIndexes = publishers.map((publisher) => ({
    publisher,
    urls: selectIndexUrlsForQuery(publisher.publisherKey, publisher.indexUrls, queryTokens, policy.versionConstraint, improvedRanking),
  }));
  const indexFetchQueue: Array<{ publisher: (typeof publishers)[number]; indexUrl: string }> = [];
  let depthIdx = 0;
  while (true) {
    let pushedAny = false;
    for (const entry of perPublisherIndexes) {
      const nextUrl = entry.urls[depthIdx];
      if (nextUrl) {
        indexFetchQueue.push({ publisher: entry.publisher, indexUrl: nextUrl });
        pushedAny = true;
      }
    }
    if (!pushedAny) break;
    depthIdx++;
  }

  for (const { publisher, indexUrl } of indexFetchQueue) {
    if (indexGets >= policy.maxIndexGets || signal.aborted) break;
    const matchedIndex = matchApprovedPublisherUrl(indexUrl, policy.publisherKeys);
    if (!matchedIndex) continue;

    try {
      const reqSignal = AbortSignal.any([signal, AbortSignal.timeout(DEFAULT_GET_TIMEOUT_MS)]);
      const structured = publisher.discoveryKind;
      const cached = !deps.fetchUrl ? discoveryCache.get(matchedIndex.normalizedUrl) : undefined;
      let body: string;
      let mime = cached?.mime ?? '';
      if (cached && cached.expiresAt > Date.now()) body = cached.body;
      else {
        indexGets++;
        policy.onIndexGet?.();
        const response = await fetchFn(new URL(matchedIndex.normalizedUrl), reqSignal);
        const status = response.statusCode ?? 0;
        mime = response.headers['content-type']?.split(';')[0]?.trim().toLowerCase() ?? '';
        if (status !== 200 || !['text/html', 'application/xhtml+xml', 'text/plain', ...(structured ? ['text/markdown', 'application/xml', 'text/xml', 'application/json'] : [])].includes(mime)) {
          response.destroy();
          continue;
        }
        body = await readBoundedResponseBody(response, { signal: reqSignal, maxWireBytes: DEFAULT_WIRE_BYTES, maxDecodedBytes: DEFAULT_DECODED_BYTES });
        if (!deps.fetchUrl) {
          if (discoveryCache.size >= 32) discoveryCache.delete(discoveryCache.keys().next().value!);
          discoveryCache.set(matchedIndex.normalizedUrl, { body, mime, expiresAt: Date.now() + 900_000 });
        }
      }
      if (structured && !(structured === 'LLMS_TXT' && ['text/html', 'application/xhtml+xml'].includes(mime))) {
        if (/<!DOCTYPE|<!ENTITY/iu.test(body)) continue;
        const refs: Array<{ url: string; title: string }> = [];
        if (structured === 'SITEMAP_XML') {
          const xml = load(body, { xmlMode: true });
          xml('url > loc').each((_index, element) => { const url = xml(element).text().trim(); refs.push({ url, title: url }); });
        } else if (structured === 'SEARCH_INDEX_JSON') {
          const parsed: unknown = JSON.parse(body);
          if (Array.isArray(parsed)) for (const item of parsed.slice(0, 2000)) {
            if (item && typeof item === 'object' && typeof item.url === 'string') refs.push({ url: item.url, title: typeof item.title === 'string' ? item.title : item.url });
          }
        } else {
          if (new URL(matchedIndex.normalizedUrl).pathname.endsWith('.md')) {
            const frontmatter = body.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u)?.[1];
            const title = frontmatter?.match(/^title:\s*["']?([^"'\r\n]+)["']?\s*$/mu)?.[1]
              ?? body.match(/^#{1,6}\s+(.+)$/mu)?.[1] ?? publisher.label;
            refs.push({ url: matchedIndex.normalizedUrl, title });
          }
          for (const match of body.matchAll(/\[([^\]\n]{1,300})\]\(([^\s)]+)\)/gu)) refs.push({ title: match[1]!, url: match[2]! });
        }
        for (const ref of refs.slice(0, 6000)) {
          let url: string;
          try { url = new URL(ref.url, matchedIndex.normalizedUrl).href; } catch { continue; }
          const matched = matchApprovedPublisherUrl(url, policy.publisherKeys);
          if (!matched || matched.publisherKey !== publisher.publisherKey) continue;
          seenUrls.set(matched.normalizedUrl, { evidenceId: `ev-${createHash('sha256').update(matched.normalizedUrl).digest('hex').slice(0, 12)}`,
            sourceKind: 'EXTERNAL', publisherKey: matched.publisherKey, normalizedUrl: matched.normalizedUrl,
            title: ref.title.slice(0, 280), rightsRef: matched.rightsRef,
            score: scoreCandidate(matched.normalizedUrl, structured === 'SITEMAP_XML' ? '' : ref.title, queryTokens, policy.versionConstraint, improvedRanking) });
        }
        continue;
      }
      const $ = load(body);
      if (/\/rfc\/rfc\d+\.html$/u.test(matchedIndex.normalizedUrl)) {
        const docTitle = $('head > title').first().text().trim() || matchedIndex.normalizedUrl;
        const docScore = scoreCandidate(matchedIndex.normalizedUrl, docTitle, queryTokens, policy.versionConstraint, improvedRanking) + 12;
        if (!seenUrls.has(matchedIndex.normalizedUrl)) {
          seenUrls.set(matchedIndex.normalizedUrl, {
            evidenceId: `ev-${createHash('sha256').update(matchedIndex.normalizedUrl).digest('hex').slice(0, 12)}`,
            sourceKind: 'EXTERNAL',
            publisherKey: publisher.publisherKey,
            normalizedUrl: matchedIndex.normalizedUrl,
            title: docTitle.slice(0, 280),
            rightsRef: matchedIndex.rightsRef,
            score: docScore,
          });
        }
      }
      $('a[href]').each((_i, el) => {
        const href = $(el).attr('href');
        if (!href) return;
        let resolved: string;
        try {
          resolved = new URL(href, matchedIndex.normalizedUrl).href;
        } catch {
          return;
        }
        const matched = matchApprovedPublisherUrl(resolved, policy.publisherKeys);
        if (!matched) return;
        const linkText = $(el).text().replace(/\s+/g, ' ').trim() || matched.normalizedUrl;
        const score = scoreCandidate(matched.normalizedUrl, linkText, queryTokens, policy.versionConstraint, improvedRanking);
        const existing = seenUrls.get(matched.normalizedUrl);
        if (!existing || score > existing.score) {
          seenUrls.set(matched.normalizedUrl, {
            evidenceId: `ev-${createHash('sha256').update(matched.normalizedUrl).digest('hex').slice(0, 12)}`,
            sourceKind: 'EXTERNAL',
            publisherKey: matched.publisherKey,
            normalizedUrl: matched.normalizedUrl,
            title: linkText.slice(0, 280),
            rightsRef: matched.rightsRef,
            score,
          });
        }
      });
    } catch {
      // Bounded index read failure does not crash discovery across remaining publishers.
      continue;
    }
  }

  const all = [...seenUrls.values()].filter((c) => !policy.excludeUrls?.has(c.normalizedUrl));
  const positive = all.filter((c) => c.score > 0);
  const filtered = positive.length > 0 ? positive : all;

  const sorted = filtered.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.normalizedUrl.localeCompare(b.normalizedUrl);
  });
  return interleaveCandidatesByPublisher(sorted);
}

async function readResearchSourceInternal(
  observedRef: Pick<ResearchCandidateRef, 'evidenceId' | 'sourceKind' | 'publisherKey' | 'normalizedUrl' | 'title' | 'rightsRef'>,
  policy: ResearchReadPolicy,
  signal: AbortSignal,
  deps: ResearchReaderDeps = {},
): Promise<{ evidence: ResearchEvidenceV1; childCandidates: ResearchCandidateRef[] }> {
  const matched = matchApprovedPublisherUrl(observedRef.normalizedUrl, policy.publisherKeys);
  if (!matched || matched.publisherKey !== observedRef.publisherKey) {
    throw new PinnedHttpError('INVALID_URL', 'Nguồn không nằm trong danh sách được phép.');
  }

  const fetchFn = deps.fetchUrl ?? defaultFetchUrl;
  const reqSignal = AbortSignal.any([signal, AbortSignal.timeout(policy.timeoutMs ?? DEFAULT_GET_TIMEOUT_MS)]);
  const response = await fetchFn(new URL(matched.normalizedUrl), reqSignal);
  const status = response.statusCode ?? 0;
  if (status >= 300 && status < 400) {
    response.destroy();
    throw new PinnedHttpError('INVALID_URL', 'Không cho phép chuyển hướng tự động khi đọc nguồn.');
  }
  const mime = response.headers['content-type']?.split(';')[0]?.trim().toLowerCase() ?? '';
  if (status !== 200 || !['text/html', 'application/xhtml+xml', 'text/plain', 'text/markdown'].includes(mime)) {
    response.destroy();
    throw new PinnedHttpError('UNSUPPORTED_MIME', 'Nguồn không trả về nội dung văn bản hợp lệ.');
  }

  const body = await readBoundedResponseBody(response, {
    signal: reqSignal,
    maxWireBytes: policy.maxWireBytes,
    maxDecodedBytes: policy.maxDecodedBytes,
  });

  const maxExcerptChars = Math.min(4_000, policy.maxExcerptChars ?? DEFAULT_EXCERPT_CHARS);
  const queryTokens = policy.queryTokens ?? [];

  const extracted =
    mime === 'text/plain' || mime === 'text/markdown'
      ? {
          title: observedRef.title,
          text: body.trim().slice(0, policy.maxChars),
          excerpt: selectResearchTextExcerpt(body, queryTokens, maxExcerptChars, policy.policyVersion),
          locator: 'document:text',
          childCandidates: [] as ResearchCandidateRef[],
        }
      : extractInertTextAndTitle(
          body,
          policy.maxChars,
          maxExcerptChars,
          queryTokens,
          matched.normalizedUrl,
          policy.versionConstraint,
          policy.policyVersion,
        );

  if (extracted.text.length < 20) {
    throw new PinnedHttpError('UNSUPPORTED_MIME', 'Nguồn không có nội dung văn bản đủ để trích xuất.');
  }

  const publisher = APPROVED_PUBLISHERS.find((entry) => entry.publisherKey === matched.publisherKey);
  const contentHash = createHash('sha256').update(policy.hashCompleteSnapshot ? body : extracted.text, 'utf8').digest('hex');
  const publishedAtOrVersion = extractVersionFromUrlOrHtml(matched.normalizedUrl, extracted.title);

  return {
    evidence: {
      evidenceId: observedRef.evidenceId,
      sourceKind: 'EXTERNAL',
      publisherKey: matched.publisherKey,
      normalizedUrl: matched.normalizedUrl,
      title: extracted.title || observedRef.title,
      locator: extracted.locator,
      retrievedAt: new Date().toISOString(),
      ...(publishedAtOrVersion ? { publishedAtOrVersion } : {}),
      contentHash,
      rightsRef: matched.rightsRef,
      ...(publisher?.attribution ? { attribution: publisher.attribution, licenseUrl: publisher.licenseUrl } : {}),
      ...(matched.allowProviderExport ? { excerpt: extracted.excerpt } : {}),
      stale: false,
    },
    childCandidates: extracted.childCandidates,
  };
}

/**
 * Fetches and normalizes a single vetted external source with strict SSRF, redirect, MIME, and byte bounds.
 */
export async function readResearchSource(
  observedRef: Pick<ResearchCandidateRef, 'evidenceId' | 'sourceKind' | 'publisherKey' | 'normalizedUrl' | 'title' | 'rightsRef'>,
  policy: ResearchReadPolicy,
  signal: AbortSignal,
  deps: ResearchReaderDeps = {},
): Promise<ResearchEvidenceV1> {
  const { evidence } = await readResearchSourceInternal(observedRef, policy, signal, deps);
  return evidence;
}

function interleaveCandidatesByPublisher<T extends ResearchCandidateRef>(candidates: readonly T[]): T[] {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const byPublisher = new Map<string, T[]>();
  for (const candidate of sorted) {
    const bucket = byPublisher.get(candidate.publisherKey) ?? [];
    bucket.push(candidate);
    byPublisher.set(candidate.publisherKey, bucket);
  }
  if (byPublisher.size <= 1) return sorted;

  // Give each matched publisher fair top slots (round-robin up to 2 each) before filling by pure score.
  const ordered: T[] = [];
  const used = new Set<string>();
  const publisherQueues = [...byPublisher.values()];
  for (let round = 0; round < 2; round++) {
    for (const queue of publisherQueues) {
      const item = queue.shift();
      if (item && !used.has(item.normalizedUrl)) {
        ordered.push(item);
        used.add(item.normalizedUrl);
      }
    }
  }
  for (const item of sorted) {
    if (!used.has(item.normalizedUrl)) {
      ordered.push(item);
      used.add(item.normalizedUrl);
    }
  }
  return ordered;
}

export function selectBalancedCandidatesForQuestions(
  candidates: readonly ResearchCandidateRef[],
  subQuestions: readonly { questionId: string; question: string }[],
  limit: number,
  excludeUrls?: ReadonlySet<string>,
  policyVersion = PUBLISHER_INDEX_POLICY_VERSION,
): ResearchCandidateRef[] {
  const eligible = candidates.filter((c) => !excludeUrls?.has(c.normalizedUrl));
  if (eligible.length <= 1 || subQuestions.length <= 1) {
    return eligible.slice(0, limit);
  }
  const perQuestionRanked = subQuestions.map((q) => {
    const improvedRanking = policyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2;
    const qTokens = new Set((improvedRanking ? tokenizeResearchTermsV2 : tokenizeResearchTerms)(q.question));
    return [...eligible].sort((a, b) => {
      const aScore = scoreCandidate(a.normalizedUrl, a.title, qTokens, undefined, improvedRanking) + (a.score >= 100 ? 50 : 0);
      const bScore = scoreCandidate(b.normalizedUrl, b.title, qTokens, undefined, improvedRanking) + (b.score >= 100 ? 50 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return b.score - a.score;
    });
  });
  const selected: ResearchCandidateRef[] = [];
  const seen = new Set<string>();
  while (selected.length < limit) {
    let added = false;
    for (const ranked of perQuestionRanked) {
      if (selected.length >= limit) break;
      const next = ranked.find((c) => !seen.has(c.normalizedUrl));
      if (next) {
        seen.add(next.normalizedUrl);
        selected.push(next);
        added = true;
      }
    }
    if (!added) break;
  }
  return selected;
}

/**
 * Reads up to maxSourceGets candidates (plus at most 1 bounded hop of high-scoring child links within the same budget)
 * with max 2 concurrent GETs, cross-publisher diversity balancing, and content-hash deduplication.
 */
export async function collectResearchEvidence(
  candidates: readonly ResearchCandidateRef[],
  readPolicy: ResearchReadPolicy,
  signal: AbortSignal,
  deps: ResearchReaderDeps = {},
): Promise<{ evidence: ResearchEvidenceV1[]; failedUrls: string[]; sourceGets: number; attemptedUrls?: string[] }> {
  const maxGets = Math.min(RESEARCH_BOUNDS.maxSourceGets, readPolicy.maxSourceGets ?? RESEARCH_BOUNDS.maxSourceGets);
  const maxConcurrent = RESEARCH_BOUNDS.maxConcurrentReads;
  type QueuedCandidate = ResearchCandidateRef & { depth: number; orderBoost?: number };
  const filteredCandidates = readPolicy.excludeUrls
    ? candidates.filter((c) => !readPolicy.excludeUrls!.has(c.normalizedUrl))
    : candidates;
  // Callers balancing distinct evidence needs have already established their priority.
  const diversified = readPolicy.preserveCandidateOrder ? filteredCandidates : interleaveCandidatesByPublisher(filteredCandidates);
  const pending: QueuedCandidate[] = diversified.map((c, idx) => ({
    ...c,
    depth: 0,
    orderBoost: diversified.length - idx + (c.score >= 100 ? 10_000 : 0),
  }));
  const seenUrls = new Set([...(readPolicy.excludeUrls ?? []), ...pending.map((c) => c.normalizedUrl)]);
  const evidence: ResearchEvidenceV1[] = [];
  const seenHashes = new Set<string>();
  const failedUrls: string[] = [];
  const attemptedUrls: string[] = [];
  let sourceGets = 0;

  async function worker(): Promise<void> {
    while (!signal.aborted) {
      if (sourceGets >= maxGets || pending.length === 0) return;
      const candidate = pending.shift()!;
      sourceGets++;
      attemptedUrls.push(candidate.normalizedUrl);
      try {
        const { evidence: ev, childCandidates } = await readResearchSourceInternal(candidate, readPolicy, signal, deps);
        if (!seenHashes.has(ev.contentHash)) {
          seenHashes.add(ev.contentHash);
          evidence.push(ev);
        }
        // Bounded 1-hop child discovery: high-scoring child links preempt lower-scoring discovered candidates,
        // while never preempting explicit user-provided depth-0 seeds (score >= 100).
        if (candidate.depth === 0 && childCandidates.length > 0) {
          let added = false;
          for (const child of childCandidates.slice(0, 6)) {
            if (!seenUrls.has(child.normalizedUrl)) {
              seenUrls.add(child.normalizedUrl);
              pending.push({ ...child, depth: 1 });
              added = true;
            }
          }
          if (added) {
            pending.sort((a, b) => {
              if (readPolicy.preserveCandidateOrder && a.depth !== b.depth) return a.depth - b.depth;
              const aPri = a.depth === 1 ? a.score : (a.orderBoost ?? a.score);
              const bPri = b.depth === 1 ? b.score : (b.orderBoost ?? b.score);
              return bPri - aPri;
            });
          }
        }
      } catch {
        failedUrls.push(candidate.normalizedUrl);
      }
    }
  }

  await Promise.all(Array.from({ length: maxConcurrent }, () => worker()));
  return { evidence, failedUrls, sourceGets, attemptedUrls };
}
