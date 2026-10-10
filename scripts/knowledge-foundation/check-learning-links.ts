import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { KNOWLEDGE_FOUNDATION_DATASET } from './dataset.js';
import type { KnowledgeSource } from '../../packages/types/src/knowledge-foundation.js';

const concurrency = 3;
const timeoutMs = 15_000;
const maxBodyBytes = 512_000;
const outputPath = resolve('tasks/audits/knowledge-first/learning-references/link-check.json');

type LinkResult = {
  url: string;
  sourceIds: string[];
  status: number | null;
  finalUrl: string | null;
  contentType: string | null;
  bodyBytesRead: number;
  title: string | null;
  result: string;
  indicators: string[];
  youtube?: { playabilityStatus: string | null; oembedStatus: number | null; publicMetadata: boolean; title: string | null; author: string | null; note: string };
  error?: string;
};

function titleFromBody(body: string): string | null {
  const match = body.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  return match?.[1]?.replace(/\s+/g, ' ').trim().replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').slice(0, 240) ?? null;
}

function bodyIndicators(body: string, contentType: string, title: string | null): string[] {
  const indicators: string[] = [];
  const lower = body.toLowerCase();
  if (!body.trim()) indicators.push('EMPTY_BODY');
  if (/text\/html|application\/xhtml/i.test(contentType)) {
    if (!titleFromBody(body)) indicators.push('HTML_TITLE_MISSING');
    if (/<h1\b[^>]*>\s*(?:sign in|log in|login required|authentication required)\b/i.test(body)
      || /<title\b[^>]*>\s*(?:sign in|log in|login required|authentication required)\b/i.test(lower)) indicators.push('LOGIN_OR_AUTH_GATE_TEXT');
    if (/^(?:404(?:\s|:|-)|page not found|not found|this page isn.t available)\b/i.test((title ?? '').trim())
      || /<h1\b[^>]*>\s*(?:404(?:\s|:|-)|page not found|not found|this page isn.t available)\b/i.test(body)) indicators.push('NOT_FOUND_TEXT');
    if (/verify you are human|unusual traffic from your computer network|cf-chl-|g-recaptcha/i.test(lower)
      || /<title[^>]*>\s*just a moment/i.test(lower)) indicators.push('BOT_OR_CAPTCHA_GATE');
    if (/consent\.youtube\.com|before you continue to youtube/i.test(lower)) indicators.push('CONSENT_GATE');
  }
  return indicators;
}

async function readLimited(response: Response): Promise<{ body: string; bytesRead: number }> {
  if (!response.body) return { body: '', bytesRead: 0 };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBodyBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = maxBodyBytes - total;
      const chunk = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      chunks.push(chunk);
      total += chunk.byteLength;
      if (chunk.byteLength < value.byteLength) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return { body: new TextDecoder().decode(Buffer.concat(chunks.map(chunk => Buffer.from(chunk)))), bytesRead: total };
}

async function inspectYoutubeMetadata(url: string): Promise<NonNullable<LinkResult['youtube']>> {
  const oembedUrl = new URL('https://www.youtube.com/oembed');
  oembedUrl.searchParams.set('url', url);
  oembedUrl.searchParams.set('format', 'json');
  try {
    const response = await fetch(oembedUrl, {
      headers: { 'User-Agent': 'NexEduKnowledgeLinkAudit/1.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await response.text();
    let metadata: Record<string, unknown> = {};
    try { metadata = JSON.parse(body) as Record<string, unknown>; } catch { /* status still recorded */ }
    const title = typeof metadata.title === 'string' ? metadata.title : null;
    const author = typeof metadata.author_name === 'string' ? metadata.author_name : null;
    return {
      playabilityStatus: null,
      oembedStatus: response.status,
      publicMetadata: response.ok && Boolean(title && author),
      title,
      author,
      note: 'YouTube oEmbed title/author confirms public embed metadata only; it does not verify actual playback or instructional content.',
    };
  } catch {
    return {
      playabilityStatus: null,
      oembedStatus: null,
      publicMetadata: false,
      title: null,
      author: null,
      note: 'YouTube oEmbed metadata unavailable; watch page status alone does not verify public playback or instructional content.',
    };
  }
}

function collectUnitSources(): Map<string, KnowledgeSource[]> {
  const registry = new Map(KNOWLEDGE_FOUNDATION_DATASET.sources.map(source => [source.id, source]));
  const byUrl = new Map<string, Map<string, KnowledgeSource>>();
  const units = KNOWLEDGE_FOUNDATION_DATASET.nodes.filter(node => node.kind === 'UNIT');
  for (const node of units) {
    const ids = new Set([
      ...(node.sourceIds ?? []),
      ...(node.content?.sourceIds ?? []),
      ...(node.content?.coreIdeas.flatMap(idea => idea.sourceIds) ?? []),
      ...(node.content?.learningReferences?.map(reference => reference.sourceId) ?? []),
    ]);
    for (const id of ids) {
      const source = registry.get(id);
      if (!source) continue;
      const key = new URL(source.url).toString();
      const sources = byUrl.get(key) ?? new Map<string, KnowledgeSource>();
      sources.set(source.id, source);
      byUrl.set(key, sources);
    }
  }
  return new Map([...byUrl].map(([url, sources]) => [url, [...sources.values()]]));
}

async function inspect(url: string, sources: KnowledgeSource[]): Promise<LinkResult> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'NexEduKnowledgeLinkAudit/1.0 (+public link reachability check; no content reproduction)',
        Accept: 'text/html,application/xhtml+xml,application/json,text/plain,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const contentType = response.headers.get('content-type');
    const { body, bytesRead } = await readLimited(response);
    const title = titleFromBody(body);
    const indicators = bodyIndicators(body, contentType ?? '', title);
    const result = response.status >= 400
      ? response.status === 404 ? 'HTTP_404' : response.status === 401 || response.status === 403 ? 'GATED_OR_FORBIDDEN' : 'HTTP_ERROR'
      : indicators.includes('BOT_OR_CAPTCHA_GATE') || indicators.includes('CONSENT_GATE') || indicators.includes('LOGIN_OR_AUTH_GATE_TEXT')
        ? 'REACHABLE_BUT_GATED'
        : indicators.includes('NOT_FOUND_TEXT') ? 'REACHABLE_FALSE_404' : 'REACHABLE';
    const videoId = new URL(url).hostname === 'youtu.be'
      ? new URL(url).pathname.split('/').filter(Boolean)[0]
      : new URL(url).searchParams.get('v');
    const isYoutube = /(?:^|\.)youtube\.com$/.test(new URL(url).hostname) || new URL(url).hostname === 'youtu.be';
    const youtube = isYoutube ? await inspectYoutubeMetadata(url) : undefined;
    const resolvedTitle = title ?? youtube?.title ?? null;
    if (youtube && !videoId) indicators.push('YOUTUBE_VIDEO_ID_MISSING');
    const finalResult = youtube && result === 'REACHABLE' && !youtube.publicMetadata ? 'REACHABLE_METADATA_UNAVAILABLE' : result;
    return {
      url,
      sourceIds: sources.map(source => source.id).sort(),
      status: response.status,
      finalUrl: response.url,
      contentType,
      bodyBytesRead: bytesRead,
      title: resolvedTitle,
      result: finalResult,
      indicators,
      ...(youtube ? { youtube } : {}),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const result = /timeout|abort/i.test(message) ? 'TIMEOUT' : 'NETWORK_ERROR';
    return {
      url,
      sourceIds: sources.map(source => source.id).sort(),
      status: null,
      finalUrl: null,
      contentType: null,
      bodyBytesRead: 0,
      title: null,
      result,
      indicators: [],
      error: message.slice(0, 240),
    };
  }
}

async function main() {
  const entries = [...collectUnitSources()];
  const results: LinkResult[] = new Array(entries.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, entries.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= entries.length) return;
      results[index] = await inspect(entries[index][0], entries[index][1]);
    }
  });
  await Promise.all(workers);
  const counts = results.reduce<Record<string, number>>((acc, item) => {
    acc[item.result] = (acc[item.result] ?? 0) + 1;
    return acc;
  }, {});
  const report = {
    generatedAt: new Date().toISOString(),
    datasetHash: createHash('sha256').update(JSON.stringify(KNOWLEDGE_FOUNDATION_DATASET)).digest('hex'),
    scope: 'Unique source URLs referenced by Unit sourceIds, core idea sourceIds, or learningReferences. Parent-only framework/catalog sources excluded.',
    method: { concurrency, timeoutMs, maxBodyBytes, redirects: 'follow', contentRead: 'bounded HTML/text metadata scan; no full body stored' },
    limits: [
      'Reachability and HTTP metadata do not verify factual accuracy, instructional quality, licensing, learner usefulness, or canonical content correctness.',
      'YouTube status/title/author metadata checks do not mean a video or transcript was watched or reviewed.',
      'A reachable page can still be a false 404, consent/login/bot gate, or contain stale/changed content; inspect indicators and final URL.',
    ],
    totals: { uniqueUrls: entries.length, results: counts },
    results,
  };
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ outputPath, ...report.totals }));
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
