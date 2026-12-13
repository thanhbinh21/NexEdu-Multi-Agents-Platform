import { Injectable, type OnModuleInit } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { serviceBodyHash } from '@lms/nestjs-common';
import { z } from 'zod';
import {
  COMPANION_BOUNDS,
  companionAnswerSchema,
  companionDraftAnswerSchema,
  companionKnowledgeBundleSchema,
  companionRelatedResourceCardSchema,
  companionRelatedLearningCardSchema,
  companionSourceCardSchema,
  hasValidCompanionAnswerReferences,
  searchCareerCatalog,
} from '@lms/types';
import type {
  CompanionAnswer,
  CompanionContextRef,
  CompanionDraftAnswer,
  CompanionKnowledgeBundle,
  CompanionKnowledgePassage,
  CompanionRelatedLearningCard,
  CompanionRelatedResourceCard,
  CompanionSourceCard,
  RoadmapDataset,
  RoadmapItem,
  RoadmapItemView,
} from '@lms/types';
import { getPublicRoadmapCatalog, getPublicRoadmapItem } from './course-roadmap.source.js';

const SOURCE_POLICY_ENV = 'COMPANION_APPROVED_SOURCE_USE_BASES';
const KNOWLEDGE_EXPORT_POLICY_ENV = 'NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON';
const ROADMAP_PUBLIC_STATUSES = new Set(['PREVIEW', 'SUPPORTED']);

const exportFieldSchema = z.enum(['summary', 'scope', 'coreIdeas', 'examples']);
const approvedKnowledgeExportEntrySchema = z.object({
  sourceId: z.string().trim().min(1).max(160),
  metadataHash: z.string().regex(/^[a-f0-9]{64}$/u),
  allowedFields: z.array(exportFieldSchema).min(1).max(4).refine((values) => new Set(values).size === values.length),
}).strict();
export const approvedKnowledgeExportPolicySchema = z.object({
  version: z.literal(1),
  approvalId: z.string().trim().min(1).max(120),
  approvalRef: z.string().trim().min(1).max(160),
  purposes: z.array(z.enum(['MAIN', 'STUDY', 'ANALYSIS'])).min(1).max(3).refine((values) => new Set(values).size === values.length),
  profileIds: z.array(z.string().trim().min(1).max(120)).min(1).max(16).refine((values) => new Set(values).size === values.length),
  validFrom: z.string().datetime({ offset: true }),
  validUntil: z.string().datetime({ offset: true }),
  sources: z.array(approvedKnowledgeExportEntrySchema).max(2000),
}).strict().refine((policy) => !policy.sources.some((s) => s.sourceId === '*') && !policy.profileIds.includes('*'));
export type ApprovedKnowledgeExportPolicy = z.infer<typeof approvedKnowledgeExportPolicySchema>;

let cachedDefaultExportPolicy: ApprovedKnowledgeExportPolicy | null | undefined;
function loadApprovedKnowledgeExportPolicy(rawEnv = process.env[KNOWLEDGE_EXPORT_POLICY_ENV]): ApprovedKnowledgeExportPolicy | null {
  if (rawEnv !== undefined) {
    try {
      const parsed = approvedKnowledgeExportPolicySchema.safeParse(JSON.parse(rawEnv));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
  if (cachedDefaultExportPolicy !== undefined) return cachedDefaultExportPolicy;
  try {
    const file = new URL('../../config/approved-knowledge-export.v1.json', import.meta.url);
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.size > 2_097_152) {
      cachedDefaultExportPolicy = null;
      return null;
    }
    const parsed = approvedKnowledgeExportPolicySchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    cachedDefaultExportPolicy = parsed.success ? parsed.data : null;
    return cachedDefaultExportPolicy;
  } catch {
    cachedDefaultExportPolicy = null;
    return null;
  }
}

export function resetApprovedKnowledgeExportCacheForTests(): void {
  cachedDefaultExportPolicy = undefined;
}

export function sourceMetadataHash(source: Record<string, unknown>): string {
  return serviceBodyHash({
    id: source.id ?? null,
    title: source.title ?? null,
    publisher: source.publisher ?? null,
    url: source.url ?? null,
    version: source.version ?? null,
    accessedAt: source.accessedAt ?? null,
    useBasis: source.useBasis ?? null,
    language: source.language ?? null,
  });
}

function locatorToExportField(locator: string): z.infer<typeof exportFieldSchema> | null {
  if (locator === 'item.summary') return 'summary';
  if (locator === 'item.scope') return 'scope';
  if (locator.startsWith('coreIdea:')) return 'coreIdeas';
  if (locator.startsWith('example:')) return 'examples';
  return null;
}
const QUERY_STOPWORDS = new Set([
  'a', 'an', 'the', 'what', 'is', 'are', 'was', 'were', 'do', 'does', 'did', 'how', 'why', 'when', 'where', 'which', 'who',
  'please', 'explain', 'briefly', 'short', 'answer', 'compare', 'comparison', 'difference', 'differences', 'between', 'vs', 'versus',
  'and', 'or', 'of', 'for', 'to', 'about', 'with', 'me', 'my', 'tell', 'show', 'give', 'example', 'examples', 'use', 'using', 'used', 'case', 'cases',
  'la', 'gi', 'giai', 'thich', 'ngan', 'cho', 'so', 'sanh', 'va', 'he', 'kieu', 'cach', 'chay', 'truong', 'hop', 'su', 'dung',
  'tra', 'loi', 'gon', 'khac', 'nhau', 'nhu', 'the', 'nao', 'vi', 'du',
]);
const CATALOG_INTENT_WORDS = new Set([
  'can', 'could', 'find', 'search', 'show', 'list', 'look', 'browse', 'recommend', 'please', 'nexedu', 'catalog', 'catalogue',
  'roadmap', 'roadmaps', 'lo', 'trinh', 'skill', 'skills', 'ky', 'nang', 'tim', 'xem', 'co', 'khong', 'cho', 'toi', 'ban',
  'have', 'has', 'exist', 'available', 'study', 'learn', 'learning', 'related', 'more',
]);
const TOKEN_ALIASES: Record<string, string> = {
  app: 'application', apps: 'application', applications: 'application',
  builds: 'build', building: 'build', built: 'build',
  tested: 'test', testing: 'test', tests: 'test',
  basic: 'foundation', basics: 'foundation', beginner: 'foundation', beginners: 'foundation', fundamental: 'foundation', fundamentals: 'foundation', introduction: 'foundation', intro: 'foundation',
  fe: 'frontend', 'front-end': 'frontend',
  be: 'backend', 'back-end': 'backend',
  fullstack: 'full-stack',
  dev: 'developer',
  js: 'javascript', ts: 'typescript',
  node: 'nodejs',
};

const GREETING_IDENTITY_PATTERNS = [
  /^(?:xin\s+)?chao(?:\s+(?:ban|em|anh|chi|ad|admin|bot|nexedu))?$/,
  /^(?:hello|hi|hey)(?:\s+(?:there|all|ban|bot|nexedu))?$/,
  /^al+o+$/,
  /^(?:good\s+)?(?:morning|afternoon|evening)$/,
  /^(?:ban|cau|may|em)\s+la\s+ai$/,
  /^ai\s+la\s+ai$/,
  /^who\s+(?:are|r)\s+(?:you|u)$/,
  /^what\s+are\s+you$/,
  /^(?:ban|cau|em)\s+ten\s+(?:la\s+)?gi$/,
  /^(?:nexedu|nexedu\s+ai|ai\s+nexedu)$/,
];

function isGreetingOrIdentityQuery(query: string): boolean {
  const norm = normalize(query);
  if (!norm) return false;
  if (GREETING_IDENTITY_PATTERNS.some((pattern) => pattern.test(norm))) return true;
  const stripped = norm
    .replace(/^(?:xin\s+)?chao(?:\s+(?:ban|em|anh|chi|ad|admin|bot))?\s*/, '')
    .replace(/^(?:hello|hi|hey)(?:\s+(?:there|all|ban|bot))?\s*/, '')
    .replace(/^al+o+\s*/, '')
    .trim();
  return Boolean(stripped && GREETING_IDENTITY_PATTERNS.some((pattern) => pattern.test(stripped)));
}

const SEMANTIC_DOMAIN_ALIASES: Array<{ pattern: RegExp; aliases: string[] }> = [
  {
    pattern: /\b(?:web developer|web dev|lap trinh web|phat trien web)\b/,
    aliases: ['frontend', 'backend', 'full-stack', 'javascript', 'html', 'css', 'react', 'nodejs'],
  },
  {
    pattern: /\b(?:frontend|front end|fe|lap trinh frontend)\b/,
    aliases: ['frontend', 'javascript', 'html', 'css', 'react'],
  },
  {
    pattern: /\b(?:backend|back end|be|lap trinh backend)\b/,
    aliases: ['backend', 'api', 'database', 'sql', 'nodejs', 'java'],
  },
  {
    pattern: /\b(?:fullstack|full stack)\b/,
    aliases: ['full-stack', 'frontend', 'backend', 'javascript', 'nodejs'],
  },
];

function getSemanticAliases(query: string): string[] {
  const norm = normalize(query);
  const matched = new Set<string>();
  for (const { pattern, aliases } of SEMANTIC_DOMAIN_ALIASES) {
    if (pattern.test(norm)) {
      for (const alias of aliases) matched.add(alias);
    }
  }
  return [...matched];
}

const WEB_ROADMAP_SLUGS = new Set([
  'frontend', 'backend', 'full-stack', 'javascript', 'react', 'nodejs', 'html', 'css',
]);

function isWebDeveloperQuery(query: string): boolean {
  const norm = normalize(query);
  return /\b(?:web developer|web dev|lap trinh web|phat trien web)\b/.test(norm);
}

const NETWORKING_SPECIFIC_TERMS = new Set([
  'network', 'networking', 'protocol', 'protocols', 'tcp', 'tls', 'ssl', 'dns', 'handshake',
  'mang', 'giao thuc', 'udp', 'rfc',
]);

function queryRequestsNetworking(query: string): boolean {
  const norm = normalize(query);
  const qTokens = tokens(query);
  if (/\b(?:giao thuc|phan giai ten mien|bat tay|3 way handshake|tls 1 3)\b/.test(norm)) return true;
  return qTokens.some((t) => NETWORKING_SPECIFIC_TERMS.has(t));
}

function isNetworkingProtocolItem(item: RoadmapItem): boolean {
  if (item.id === 'network-protocols-core') return true;
  const normTitle = normalize(item.title);
  return /\b(?:dns|tcp|tls|giao thuc mang)\b/.test(normTitle) && !/\b(?:web|frontend|backend|full stack)\b/.test(normTitle);
}

interface PassageCandidate {
  locator: string;
  text: string;
  sourceIds: string[];
  score: number;
}

interface ItemCandidate {
  item: RoadmapItem;
  score: number;
  passages: PassageCandidate[];
}

function itemPassages(item: RoadmapItem, score: number, query: string): PassageCandidate[] {
  const parts = [
    { locator: 'item.summary', text: `${item.title}. ${item.summary}`, sourceIds: item.content.sourceIds, priority: 1 },
    { locator: 'item.scope', text: [item.content.scope, ...item.content.inScope, ...item.content.outOfScope,
      ...item.content.outcomes.map(outcome => outcome.description)].join('\n'), sourceIds: item.content.sourceIds, priority: 2 },
    ...item.content.coreIdeas.map(idea => ({ locator: `coreIdea:${idea.id}`, text: `${idea.title}. ${idea.explanation}`, sourceIds: idea.sourceIds, priority: 4 })),
    ...(item.content.examples ?? []).map((example, index) => ({ locator: `example:${index}`,
      text: [example.title, example.explanation, example.code, example.expectedResult].filter(Boolean).join('\n'),
      sourceIds: item.content.sourceIds, priority: 3 })),
  ];
  return parts.flatMap(part => part.text.trim() && part.sourceIds.length
    ? [{ locator: part.locator, text: part.text, sourceIds: part.sourceIds, score: (scoreValues(query, [part.text]) || score) + part.priority / 100 }]
    : []);
}

function approvedUseBases(raw = process.env[SOURCE_POLICY_ENV]): Set<string> | null {
  if (raw === undefined) return null;
  try {
    const values: unknown = JSON.parse(raw);
    return Array.isArray(values) && values.every((value) => typeof value === 'string' && value.trim().length > 0)
      ? new Set(values.map((value) => value.trim())) : new Set();
  } catch {
    return new Set();
  }
}

export function isCompanionSourcePolicyConfigured(raw = process.env[SOURCE_POLICY_ENV]): boolean {
  const legacyBases = approvedUseBases(raw);
  if (legacyBases !== null) return legacyBases.size > 0;
  const policy = loadApprovedKnowledgeExportPolicy();
  if (!policy || !policy.sources.length) return false;
  const now = Date.now();
  return Date.parse(policy.validFrom) <= now && now < Date.parse(policy.validUntil);
}

function normalize(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLocaleLowerCase('vi-VN')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function tokens(value: string): string[] {
  const words = normalize(value)
    .replace(/\bquan ly trang thai\b/g, ' state ')
    .replace(/\bhoat dong ra sao\b/g, ' ')
    .replace(/\btrong\b/g, ' ')
    .replace(/\bkiem thu\b/g, ' test ')
    .replace(/\bung dung\b/g, ' application ')
    .replace(/\b(?:nen tang|nguoi moi hoc|new learner|new learners|getting started)\b/g, ' foundation ')
    .replace(/\b(?:lap trinh web|phat trien web|web dev)\b/g, ' web developer ')
    .replace(/\b(?:lap trinh frontend|front end)\b/g, ' frontend ')
    .replace(/\b(?:lap trinh backend|back end)\b/g, ' backend ')
    .replace(/\bfull stack\b/g, ' full-stack ')
    .match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.map((word) => TOKEN_ALIASES[word] ?? word).filter((word) => !QUERY_STOPWORDS.has(word));
}

function containsPhrase(values: string[], query: string[]): boolean {
  if (query.length > values.length) return false;
  return values.some((_, start) => query.every((token, offset) => values[start + offset] === token));
}

function scoreValues(query: string, values: string[]): number {
  const queryTokens = tokens(query);
  if (!queryTokens.length) return values.some((value) => normalize(value) === normalize(query)) ? 120 : 0;
  let best = 0;
  for (const value of values) {
    const normalized = normalize(value);
    const valueTokens = tokens(value);
    if (normalized === normalize(query)) best = Math.max(best, 120);
    else if (containsPhrase(valueTokens, queryTokens)) best = Math.max(best, 100);
    else {
      const matched = new Set(queryTokens.filter((token) => valueTokens.includes(token)).map((token) => token)).size;
      if (matched) best = Math.max(best, Math.round(60 * matched / new Set(queryTokens).size));
    }
  }
  return best;
}

function itemSearchText(item: RoadmapItem): string[] {
  return [
    item.title, item.summary, ...(item.aliases ?? []), ...(item.tags ?? []), item.content.scope,
    ...item.content.inScope, ...item.content.outOfScope,
    ...item.content.outcomes.map((outcome) => outcome.description),
    ...item.content.coreIdeas.flatMap((idea) => [idea.title, idea.explanation]),
    ...(item.content.examples ?? []).flatMap((example) => [example.title, example.explanation, example.code ?? '', example.language ?? '']),
  ];
}

function roadmapSearchText(roadmap: RoadmapDataset['roadmaps'][number]): string[] {
  return [roadmap.title, roadmap.slug.replace(/[-_]/g, ' '), roadmap.description, roadmap.scope.audience,
    ...roadmap.scope.inScope, ...roadmap.scope.outOfScope, ...roadmap.scope.entryAssumptions,
    ...roadmap.scope.outcomes.map((outcome) => outcome.description)];
}

function primaryCatalogTopicQuery(query: string, items: readonly RoadmapItem[]): string {
  const explicitTopic = explicitTopicSwitchQuery(query);
  const topic = explicitTopic ?? query;
  const frequencies = new Map<string, number>();
  for (const item of items) {
    for (const token of new Set(tokens([item.title, ...(item.aliases ?? [])].join(' ')))) {
      frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
    }
  }
  const queryTokens = [...new Set(tokens(topic).filter((token) => !CATALOG_INTENT_WORDS.has(token)))];
  const titleAnchors = queryTokens.filter((token) => frequencies.has(token));
  if (!titleAnchors.length) return topic;

  // Preserve named technologies as primary anchors; otherwise favor the rarest
  // title/alias anchors so common words such as "state" do not outrank a topic.
  const capitalizedTokens = new Set((topic.match(/[A-Z][A-Za-z0-9+#.-]*(?![\p{L}\p{N}])/gu) ?? []).flatMap(tokens));
  const namedAnchors = titleAnchors.filter((token) => capitalizedTokens.has(token));
  if (namedAnchors.length) return queryTokens.length <= 4 ? queryTokens.join(' ') : namedAnchors.join(' ');
  const minFrequency = Math.min(...titleAnchors.map((token) => frequencies.get(token)!));
  return titleAnchors.filter((token) => frequencies.get(token) === minFrequency).join(' ');
}

function candidateItems(dataset: RoadmapDataset, query: string): ItemCandidate[] {
  if (isGreetingOrIdentityQuery(query)) return [];
  const visibleRoadmaps = dataset.roadmaps.filter((roadmap) => ROADMAP_PUBLIC_STATUSES.has(roadmap.status));
  const visibleItemIds = new Set<string>();
  const roadmapScores = new Map<string, number>();
  const semanticAliases = getSemanticAliases(query);
  const isWebQuery = isWebDeveloperQuery(query);
  const webRoadmapItemIds = new Set<string>();

  for (const roadmap of visibleRoadmaps) {
    const slugNorm = roadmap.slug.toLowerCase();
    const isWebRoadmap = WEB_ROADMAP_SLUGS.has(slugNorm) || Array.from(WEB_ROADMAP_SLUGS).some((s) => slugNorm.includes(s));
    for (const placement of roadmap.placements) {
      visibleItemIds.add(placement.itemId);
      if (isWebRoadmap) webRoadmapItemIds.add(placement.itemId);
    }
  }

  const visibleItems = dataset.items.filter((item) => visibleItemIds.has(item.id));
  const rawTopic = explicitTopicSwitchQuery(query) ?? query;
  const topicQuery = primaryCatalogTopicQuery(query, visibleItems);
  const topicTokens = new Set(tokens(topicQuery));
  const titleMatchedNamedTokens = [...new Set((rawTopic.match(/[A-Z][A-Za-z0-9+#.-]*(?![\p{L}\p{N}])/gu) ?? [])
    .flatMap(tokens).filter(token => topicTokens.has(token)))];
  const explicitTechTokens = [...new Set((rawTopic.match(/(?:^|[\s(])([A-Z][A-Za-z0-9+#.-]{1,}|[a-z]+(?:[A-Z][a-z0-9]*)+)(?=$|[\s),.:;!?])/gu) ?? [])
    .map(m => m.replace(/^[\s(]+/u, ''))
    .filter(raw => /^[A-Za-z0-9+#.-]+$/u.test(raw))
    .flatMap(tokens)
    .filter(token => token.length >= 2 && !QUERY_STOPWORDS.has(token) && !CATALOG_INTENT_WORDS.has(token)))];
  const namedTopicTokens = [...new Set([...titleMatchedNamedTokens, ...explicitTechTokens])];
  const titleTokensByItem = new Map(visibleItems.map((item) => [item.id, new Set(tokens(item.title))]));
  const titleTokenFrequencies = new Map<string, number>();
  for (const item of visibleItems) {
    const itemTokens = new Set(tokens([item.title, ...(item.aliases ?? [])].join(' ')));
    for (const token of itemTokens) titleTokenFrequencies.set(token, (titleTokenFrequencies.get(token) ?? 0) + 1);
  }
  const catalogTitleTokens = new Set(titleTokenFrequencies.keys());
  const queryAnchors = [...new Set(tokens(topicQuery).filter((token) => catalogTitleTokens.has(token)))];

  for (const roadmap of visibleRoadmaps) {
    let score = 0;
    if (roadmap.kind === 'ROLE_BASED' || roadmap.kind === 'SKILL_BASED') {
      score = scoreValues(topicQuery, roadmapSearchText(roadmap));
      if (semanticAliases.length > 0) {
        const slugText = normalize(roadmap.slug).replace(/[-_]/g, ' ');
        const titleText = normalize(roadmap.title);
        const matchesAlias = semanticAliases.some((alias) => {
          const aliasNorm = normalize(alias).replace(/[-_]/g, ' ');
          return slugText.includes(aliasNorm) || titleText.includes(aliasNorm);
        });
        if (matchesAlias) score = Math.max(score, 80);
      }
    }
    if (score > 0) for (const placement of roadmap.placements) {
      roadmapScores.set(placement.itemId, Math.max(roadmapScores.get(placement.itemId) ?? 0, score));
    }
  }

  return dataset.items.flatMap((item) => {
    if (!visibleItemIds.has(item.id)) return [];
    if (namedTopicTokens.length && !namedTopicTokens.some(token => tokens(itemSearchText(item).join(' ')).includes(token))) return [];
    if (isNetworkingProtocolItem(item) && !queryRequestsNetworking(query)) return [];

    const titleTokens = titleTokensByItem.get(item.id) ?? new Set<string>();
    const matchedAnchors = queryAnchors.filter((token) => titleTokens.has(token));
    const titleAnchorCount = matchedAnchors.length;
    const exactAliasMatch = (item.aliases ?? []).some((alias) => normalize(alias) === normalize(topicQuery));
    const semanticTitleBonus = semanticAliases.some((a) => titleTokens.has(a)) ? 500 : 0;
    const webPriorityBonus = isWebQuery && webRoadmapItemIds.has(item.id) ? 2_000 : 0;
    const hasSemanticAffinity = webPriorityBonus > 0 || semanticTitleBonus > 0;
    if (queryAnchors.length && titleAnchorCount === 0 && !exactAliasMatch && !hasSemanticAffinity) return [];
    const directBodyScore = scoreValues(topicQuery, itemSearchText(item));
    // Roadmap membership and incidental mentions inside another Item are broad.
    // Once a topic anchor exists, require the Item title or an exact alias to match.
    const bodyScore = queryAnchors.length ? directBodyScore
      : Math.max(directBodyScore, Math.min(65, roadmapScores.get(item.id) ?? 0));
    const exactTitleAnchor = titleTokens.size === 1 && titleAnchorCount === 1;
    const broadComparisonBonus = queryAnchors.length > 1 && titleTokens.has('foundation') ? 250 : 0;

    const hasSolidAnchor = queryAnchors.length > 0 && titleAnchorCount > 0;
    const hasRoadmapAffinity = queryAnchors.length === 0 && (roadmapScores.get(item.id) ?? 0) > 0;

    if (!hasSolidAnchor && !hasRoadmapAffinity && !hasSemanticAffinity && bodyScore < 40) return [];

    const anchorScore = exactTitleAnchor ? 100_000 : titleAnchorCount * 1_000
      + matchedAnchors.reduce((total, token) => total + Math.floor(1_000 / (titleTokenFrequencies.get(token) ?? 1)), 0)
      + broadComparisonBonus;
    const score = queryAnchors.length
      ? anchorScore + bodyScore + webPriorityBonus + semanticTitleBonus
      : bodyScore + webPriorityBonus + semanticTitleBonus;
    if (!score) return [];
    if (queryAnchors.length && !titleAnchorCount && !exactAliasMatch && !hasSemanticAffinity) return [];
    const passages = itemPassages(item, score, topicQuery);
    return [{ item, score, passages }];
  }).sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title, 'vi') || a.item.id.localeCompare(b.item.id));
}

function rankSelectedRoadmapItems(
  roadmapIds: Set<string>, roadmaps: RoadmapDataset['roadmaps'], items: RoadmapDataset['items'],
  query: string, ranked: ItemCandidate[], limit: number, excluded = new Set<string>(),
): ItemCandidate[] {
  let candidatesByRoadmap = [...roadmapIds].map(id => {
    const roadmap = roadmaps.find(candidate => candidate.id === id);
    const itemIds = new Set(roadmap?.placements.map(placement => placement.itemId) ?? []);
    return ranked.filter(candidate => itemIds.has(candidate.item.id) && candidate.score >= 40);
  });
  const comparesSelectedSources = /\b(?:compare|comparison|so sanh)\b/u.test(normalize(query));
  if (comparesSelectedSources || !candidatesByRoadmap.some(candidates => candidates.length)) {
    candidatesByRoadmap = [...roadmapIds].map((id, index) => {
      if (candidatesByRoadmap[index]!.length) return candidatesByRoadmap[index]!;
      const itemId = roadmaps.find(candidate => candidate.id === id)?.placements[0]?.itemId;
      const item = itemId ? items.find(candidate => candidate.id === itemId) : undefined;
      return item ? [{ item, score: 0, passages: itemPassages(item, 0, query) }] : [];
    });
  }
  const matches: ItemCandidate[] = [];
  const seen = new Set(excluded);
  while (matches.length < limit) {
    let added = false;
    for (const candidates of candidatesByRoadmap) {
      const next = candidates.find(candidate => !seen.has(candidate.item.id));
      if (!next) continue;
      matches.push(next);
      seen.add(next.item.id);
      added = true;
      if (matches.length >= limit) break;
    }
    if (!added) break;
  }
  return matches;
}

export function rankCompanionItemIds(dataset: RoadmapDataset, query: string): string[] {
  return candidateItems(dataset, query).map(({ item }) => item.id);
}

function hashItem(item: RoadmapItem): string {
  return createHash('sha256').update(JSON.stringify(item)).digest('hex');
}

export type SourceRightsOutcome = 'APPROVED' | 'RIGHTS_REQUIRED' | 'STALE';

export function evaluateSourceLineageRights(
  sourceIds: string[],
  view: RoadmapItemView,
  locator: string,
  options: {
    allowedUseBases?: Set<string> | null;
    exportPolicy?: ApprovedKnowledgeExportPolicy | null;
    purpose?: 'MAIN' | 'STUDY' | 'ANALYSIS';
    profileId?: string;
    now?: number;
  } = {},
): SourceRightsOutcome {
  if (!sourceIds.length) return 'RIGHTS_REQUIRED';
  const sources = new Map(
    view.sources
      .filter((source) => source && typeof source.id === 'string' && typeof source.useBasis === 'string')
      .map((source) => [source.id, source]),
  );
  const legacyBases = options.allowedUseBases !== undefined ? options.allowedUseBases : approvedUseBases();
  if (legacyBases !== null) {
    return sourceIds.every((id) => {
      const source = sources.get(id);
      return !!source && legacyBases.has(source.useBasis.trim());
    }) ? 'APPROVED' : 'RIGHTS_REQUIRED';
  }
  const policy = options.exportPolicy !== undefined ? options.exportPolicy : loadApprovedKnowledgeExportPolicy();
  if (!policy) return 'RIGHTS_REQUIRED';
  const now = options.now ?? Date.now();
  if (now < Date.parse(policy.validFrom) || now >= Date.parse(policy.validUntil)) return 'STALE';
  if (options.purpose && !policy.purposes.includes(options.purpose)) return 'RIGHTS_REQUIRED';
  if (options.profileId && !policy.profileIds.includes(options.profileId)) return 'RIGHTS_REQUIRED';
  const field = locatorToExportField(locator);
  if (!field) return 'RIGHTS_REQUIRED';
  const entries = new Map(policy.sources.map((entry) => [entry.sourceId, entry]));
  let sawStale = false;
  for (const id of sourceIds) {
    const source = sources.get(id);
    const entry = entries.get(id);
    if (!source || !entry || !entry.allowedFields.includes(field)) return 'RIGHTS_REQUIRED';
    if (sourceMetadataHash(source as unknown as Record<string, unknown>) !== entry.metadataHash) sawStale = true;
  }
  return sawStale ? 'STALE' : 'APPROVED';
}

function sourceLineageApproved(sourceIds: string[], view: RoadmapItemView, allowedUseBases: Set<string> | null, locator = 'item.summary'): boolean {
  return evaluateSourceLineageRights(sourceIds, view, locator, { allowedUseBases }) === 'APPROVED';
}

function safeLabel(value: string, max: number): string {
  return value.trim().slice(0, max).trim();
}

function projectRelatedResources(itemId: string, view: RoadmapItemView, query?: string): CompanionRelatedResourceCard[] {
  const mappings = new Map(view.resourceMappings.filter((mapping) => mapping && mapping.itemId === itemId && mapping.status === 'REVIEWED').map((mapping) => [mapping.resourceId, mapping]));
  return view.resources.flatMap((resource) => {
    if (!resource) return [];
    const mapping = mappings.get(resource.id);
    const source = view.sources.find((candidate) => candidate.id === resource.sourceId);
    if (!mapping || resource.reviewStatus !== 'REVIEWED' || !source) return [];
    // Item-level relevance does not establish relevance for every attached resource.
    if (query && !tokens(query).some(token => tokens(resource.title).includes(token))) return [];
    const href = resource.access === 'PREMIUM' && resource.courseSlug
      ? `/courses/${encodeURIComponent(resource.courseSlug)}`
      : source.url;
    const parsed = companionRelatedResourceCardSchema.safeParse({
      itemId, resourceId: resource.id, title: safeLabel(resource.title, 200), href,
      kind: resource.kind, language: safeLabel(resource.language, 80), level: safeLabel(resource.level, 80),
      access: resource.access, reason: safeLabel(mapping.supports, 500),
    });
    return parsed.success ? [parsed.data] : [];
  });
}

function dedupeRelatedResources(cards: CompanionRelatedResourceCard[]): CompanionRelatedResourceCard[] {
  const ids = new Set<string>();
  const hrefs = new Set<string>();
  return cards.filter((card) => {
    if (ids.has(card.resourceId) || hrefs.has(card.href)) return false;
    ids.add(card.resourceId);
    hrefs.add(card.href);
    return true;
  }).slice(0, COMPANION_BOUNDS.relatedCards);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPublicItemView(value: unknown, itemId: string): value is RoadmapItemView {
  if (!isRecord(value) || !isRecord(value.item) || value.item.id !== itemId || typeof value.item.title !== 'string' || !value.item.title.trim() || !isRecord(value.item.content)
    || !Array.isArray(value.item.content.sourceIds) || !Array.isArray(value.item.content.coreIdeas)
    || !Array.isArray(value.sources) || !Array.isArray(value.resources) || !Array.isArray(value.resourceMappings)) return false;
  if (!value.sources.every((source) => isRecord(source) && typeof source.id === 'string' && typeof source.useBasis === 'string')) return false;
  if (!value.resources.every((resource) => isRecord(resource)
    && ['id', 'sourceId', 'title', 'language', 'level'].every((key) => typeof resource[key] === 'string')
    && ['ARTICLE', 'VIDEO', 'TUTORIAL', 'DOCUMENTATION', 'COURSE'].includes(String(resource.kind))
    && ['FREE', 'PREMIUM'].includes(String(resource.access))
    && ['PENDING', 'REVIEWED', 'REJECTED'].includes(String(resource.reviewStatus)))) return false;
  return value.resourceMappings.every((mapping) => isRecord(mapping)
    && typeof mapping.itemId === 'string' && typeof mapping.resourceId === 'string' && typeof mapping.supports === 'string'
    && Array.isArray(mapping.outcomeIds) && ['PENDING', 'REVIEWED', 'REJECTED'].includes(String(mapping.status)));
}

function emptyBundle(query: string, retrievalReason: CompanionKnowledgeBundle['retrievalReason']): CompanionKnowledgeBundle {
  return { query, passages: [], relatedResources: [], retrievalReason };
}

function catalogTopicQueries(query: string): string[] {
  const topicTokens = tokens(query).filter((token) => !CATALOG_INTENT_WORDS.has(token));
  return [...new Set([topicTokens.join(' '), ...topicTokens])].filter(Boolean);
}

function explicitTopicSwitchQuery(query: string): string | undefined {
  const normalized = query.normalize('NFC');
  const vietnamese = normalized.match(/(?:^|[.!?]\s*)(?:đổi|chuyển)\s+chủ\s+đề\s+sang\s+([^.!?;\n]+)/iu);
  const english = normalized.match(/(?:^|[.!?]\s*)(?:switch|change)\s+(?:to\s+)?(?:a\s+)?(?:new\s+|different\s+)?topic\s+to\s+([^.!?;\n]+)/iu);
  const topic = (vietnamese?.[1] ?? english?.[1])?.trim();
  return topic && tokens(topic).some((token) => !CATALOG_INTENT_WORDS.has(token)) ? topic : undefined;
}

export function inferPreferredRoadmapKind(query: string): 'ROLE_BASED' | 'SKILL_BASED' | undefined {
  const norm = normalize(query);
  if (/\b(?:nghe nghiep|vai tro|role roadmap|career roadmap|career path|tro thanh|lam viec nhu)\b/.test(norm)) {
    return 'ROLE_BASED';
  }
  if (/\b(?:ky nang|skill roadmap|skill based|cong nghe cu the)\b/.test(norm)) {
    return 'SKILL_BASED';
  }
  return undefined;
}

export function extractQueryConceptTokens(query: string): string[] {
  const explicit = explicitTopicSwitchQuery(query) ?? query;
  return [...new Set(tokens(explicit).filter((token) => !CATALOG_INTENT_WORDS.has(token) && token.length >= 2))];
}

function passageSupportsQuery(
  query: string,
  passageText: string,
  hasExplicitSelection: boolean,
): { supported: boolean; overlapCount: number; score: number } {
  const score = scoreValues(query, [passageText]);
  if (hasExplicitSelection) {
    return { supported: true, overlapCount: score > 0 ? 1 : 0, score };
  }
  const conceptTokens = extractQueryConceptTokens(query);
  if (!conceptTokens.length) return { supported: score > 0, overlapCount: score > 0 ? 1 : 0, score };
  const passageTokenSet = new Set(tokens(passageText));
  const overlapCount = conceptTokens.filter((token) => passageTokenSet.has(token)).length;
  // Conservative passage-level relevance gate: zero overlap or zero direct score is never supporting evidence.
  const minRequired = conceptTokens.length >= 4 ? 2 : 1;
  return { supported: score > 0 && overlapCount >= minRequired, overlapCount, score };
}

function relatedLearningFromCatalog(
  dataset: RoadmapDataset,
  query: string,
  preferredKind?: 'ROLE_BASED' | 'SKILL_BASED',
): CompanionRelatedLearningCard[] {
  const roadmaps = new Map(dataset.roadmaps
    .filter((roadmap) => roadmap.status === 'SUPPORTED' && (roadmap.kind === 'ROLE_BASED' || roadmap.kind === 'SKILL_BASED'))
    .map((roadmap) => [roadmap.id, roadmap]));
  // An explicit topic switch is a hard retrieval boundary: follow-up details and
  // negated references to the old topic must not become independent card queries.
  const explicitTopic = explicitTopicSwitchQuery(query);
  const relatedItemIds = new Set([...roadmaps.values()].flatMap((roadmap) => roadmap.placements.map((placement) => placement.itemId)));
  const topicQuery = primaryCatalogTopicQuery(query, dataset.items.filter((item) => relatedItemIds.has(item.id)));
  const topicQueries = explicitTopic ? [explicitTopic] : catalogTopicQueries(topicQuery);
  if (!roadmaps.size || !topicQueries.length) return [];

  const effectiveKind = preferredKind ?? inferPreferredRoadmapKind(query);
  const relevance = new Map<string, number>();
  for (const topic of topicQueries) {
    const results = searchCareerCatalog(dataset, topic, Math.max(1, dataset.roadmaps.length), {
      roadmapIds: [...roadmaps.keys()],
      roadmapKinds: effectiveKind ? [effectiveKind] : ['ROLE_BASED', 'SKILL_BASED'],
      includeItems: false,
    });
    for (const result of results) {
      const roadmap = roadmaps.get(result.id);
      if (!roadmap) continue;
      const metadata = [roadmap.title, roadmap.slug.replace(/[-_]/g, ' '), roadmap.description, roadmap.scope.audience,
        ...roadmap.scope.inScope, ...roadmap.scope.entryAssumptions,
        ...roadmap.scope.outcomes.map((outcome) => outcome.description)];
      const score = scoreValues(topic, metadata) + (effectiveKind && roadmap.kind === effectiveKind ? 25 : 0);
      if (score >= 40) relevance.set(roadmap.id, Math.max(relevance.get(roadmap.id) ?? 0, score));
    }
  }
  return [...relevance.entries()]
    .sort(([leftId, leftScore], [rightId, rightScore]) => rightScore - leftScore
      || leftId.localeCompare(rightId))
    .slice(0, COMPANION_BOUNDS.relatedCards)
    .flatMap(([roadmapId]) => {
      const roadmap = roadmaps.get(roadmapId);
      if (!roadmap) return [];
      const card = companionRelatedLearningCardSchema.safeParse({
        kind: roadmap.kind === 'ROLE_BASED' ? 'ROADMAP' : 'SKILL', roadmapId: roadmap.id, slug: roadmap.slug,
        title: safeLabel(roadmap.title, 200), href: `/roadmaps/${encodeURIComponent(roadmap.slug)}`,
        reason: 'Phù hợp với chủ đề bạn đang hỏi.',
      });
      return card.success ? [card.data] : [];
    });
}

function waitForAbort<T>(operation: () => Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason ?? new Error('Aborted'));
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason ?? new Error('Aborted'));
    signal.addEventListener('abort', abort, { once: true });
    // shortcut: CourseRoadmapClient cannot cancel in-flight fetches, add signal support there when timeout must stop network work.
    Promise.resolve().then(() => {
      if (signal.aborted) throw signal.reason ?? new Error('Aborted');
      return operation();
    }).then(resolve, reject).then(
      () => signal.removeEventListener('abort', abort),
      () => signal.removeEventListener('abort', abort),
    );
  });
}

export type RetrievalFunnelDiagnostics = {
  candidateCount: number;
  hydratedCount: number;
  rightsEligibleCount: number;
  directlyRelevantCount: number;
  packedCount: number;
  currentlyValidCount: number;
  missingConcepts: string[];
  omissions: Array<{ itemId: string; locator: string; reason: 'RIGHTS_REQUIRED' | 'STALE' | 'UNAVAILABLE' }>;
  durationMs: number;
};

export type RetrieveCompanionOptions = {
  relatedQuery?: string;
  selectedItemIds?: string[];
  selectedRoadmapIds?: string[];
  purpose?: 'MAIN' | 'STUDY' | 'ANALYSIS';
  preferredRoadmapKind?: 'ROLE_BASED' | 'SKILL_BASED';
  skipRetrieval?: boolean;
  profileId?: string;
};

export async function retrieveCompanionKnowledgeWithDiagnostics(
  query: string,
  signal: AbortSignal,
  options: RetrieveCompanionOptions = {},
): Promise<{ bundle: CompanionKnowledgeBundle; diagnostics: RetrievalFunnelDiagnostics }> {
  const startedAt = Date.now();
  const relatedQuery = options.relatedQuery?.trim();
  if (Array.from(query).length > COMPANION_BOUNDS.textChars || !query.trim()
    || (relatedQuery && Array.from(relatedQuery).length > COMPANION_BOUNDS.textChars)
    || options.selectedItemIds !== undefined && (!options.selectedItemIds.length || options.selectedItemIds.length > COMPANION_BOUNDS.contextRefs
      || new Set(options.selectedItemIds).size !== options.selectedItemIds.length
      || options.selectedItemIds.some(id => typeof id !== 'string' || !id.trim() || id.length > 160))) throw new Error('Invalid Companion retrieval query');
  if (options.skipRetrieval || (isGreetingOrIdentityQuery(query) && !options.selectedItemIds?.length && !options.selectedRoadmapIds?.length)) {
    return {
      bundle: emptyBundle(query, 'NO_MATCH'),
      diagnostics: { candidateCount: 0, hydratedCount: 0, rightsEligibleCount: 0, directlyRelevantCount: 0, packedCount: 0, currentlyValidCount: 0, missingConcepts: [], omissions: [], durationMs: Date.now() - startedAt },
    };
  }
  let dataset: RoadmapDataset;
  try {
    const snapshot = await waitForAbort(() => getPublicRoadmapCatalog(signal), signal);
    dataset = snapshot.dataset;
  } catch (error) {
    if (signal.aborted) throw error;
    return {
      bundle: emptyBundle(query, 'SOURCE_UNAVAILABLE'),
      diagnostics: { candidateCount: 0, hydratedCount: 0, rightsEligibleCount: 0, directlyRelevantCount: 0, packedCount: 0, currentlyValidCount: 0, missingConcepts: [], omissions: [], durationMs: Date.now() - startedAt },
    };
  }

  const relatedQueryText = relatedQuery || query;
  const visibleRoadmaps = dataset.roadmaps.filter(roadmap => ROADMAP_PUBLIC_STATUSES.has(roadmap.status));
  const visibleItemIds = new Set(visibleRoadmaps.flatMap(roadmap => roadmap.placements.map(placement => placement.itemId)));
  const relatedTopic = primaryCatalogTopicQuery(relatedQueryText, dataset.items.filter((item) => visibleItemIds.has(item.id)));
  const relatedLearning = relatedLearningFromCatalog(dataset, relatedQueryText, options.preferredRoadmapKind);
  const selected = options.selectedItemIds;
  if (selected?.some(id => !visibleItemIds.has(id) || !dataset.items.some(item => item.id === id))) {
    return {
      bundle: emptyBundle(query, 'SOURCE_UNAVAILABLE'),
      diagnostics: { candidateCount: 0, hydratedCount: 0, rightsEligibleCount: 0, directlyRelevantCount: 0, packedCount: 0, currentlyValidCount: 0, missingConcepts: [], omissions: [], durationMs: Date.now() - startedAt },
    };
  }

  const selectedRoadmapSet = new Set(options.selectedRoadmapIds ?? []);
  const roadmapScopeItemIds = selectedRoadmapSet.size
    ? new Set(visibleRoadmaps.filter(r => selectedRoadmapSet.has(r.id)).flatMap(r => r.placements.map(p => p.itemId)))
    : null;

  let matches: ItemCandidate[];
  if (selected?.length) {
    const explicitCandidates = selected
      .map(id => dataset.items.find(item => item.id === id)!)
      .map(item => ({ item, score: 100_000, passages: itemPassages(item, 100_000, query) }));
    if (roadmapScopeItemIds?.size) {
      const maxMatches = Math.min(12, Math.max(COMPANION_BOUNDS.supportingCards, explicitCandidates.length + selectedRoadmapSet.size));
      const roadmapRanked = rankSelectedRoadmapItems(selectedRoadmapSet, visibleRoadmaps, dataset.items,
        query, candidateItems(dataset, query), maxMatches - explicitCandidates.length, new Set(selected));
      matches = [...explicitCandidates, ...roadmapRanked];
    } else {
      matches = explicitCandidates;
    }
  } else if (roadmapScopeItemIds?.size) {
    const maxMatches = Math.min(12, Math.max(COMPANION_BOUNDS.supportingCards, selectedRoadmapSet.size));
    const rankedInScope = rankSelectedRoadmapItems(selectedRoadmapSet, visibleRoadmaps, dataset.items,
      query, candidateItems(dataset, query), maxMatches);
    if (rankedInScope.length) {
      matches = rankedInScope;
    } else {
      matches = [];
    }
  } else {
    matches = candidateItems(dataset, query).filter(candidate => candidate.score >= 40).slice(0, COMPANION_BOUNDS.supportingCards);
  }

  // Generic concept-based related learning matching (replaces hardcoded SQL topic filter)
  const relatedConceptTokens = extractQueryConceptTokens(relatedTopic);
  const relatedMatches = candidateItems(dataset, relatedTopic).filter(candidate => {
    if (candidate.score < 40) return false;
    if (!relatedConceptTokens.length) return true;
    const labelTokens = new Set(tokens([candidate.item.title, ...(candidate.item.aliases ?? []), ...(candidate.item.tags ?? [])].join(' ')));
    return relatedConceptTokens.some(token => labelTokens.has(token));
  }).slice(0, COMPANION_BOUNDS.supportingCards);
  if (!matches.length && !relatedMatches.length) {
    return {
      bundle: { ...emptyBundle(query, 'NO_MATCH'), ...(relatedLearning.length ? { relatedLearning } : {}) },
      diagnostics: { candidateCount: 0, hydratedCount: 0, rightsEligibleCount: 0, directlyRelevantCount: 0, packedCount: 0, currentlyValidCount: 0, missingConcepts: extractQueryConceptTokens(query), omissions: [], durationMs: Date.now() - startedAt },
    };
  }
  const allowedUseBases = approvedUseBases();
  const exportPolicy = allowedUseBases === null ? loadApprovedKnowledgeExportPolicy() : null;
  const passages: CompanionKnowledgePassage[] = [];
  const relatedResources: CompanionRelatedResourceCard[] = [];
  const diagnosticOmissions: RetrievalFunnelDiagnostics['omissions'] = [];
  let unavailable = false;
  const allMatches = [...new Map([...matches, ...relatedMatches].map((candidate) => [candidate.item.id, candidate])).values()];
  const currentViews = new Map<string, RoadmapItemView>();
  await Promise.all(allMatches.map(async (candidate) => {
    try {
      const view = await waitForAbort(() => getPublicRoadmapItem(candidate.item.id, signal), signal);
      if (!isPublicItemView(view, candidate.item.id)) {
        unavailable = true;
        return;
      }
      currentViews.set(candidate.item.id, view);
    } catch (error) {
      if (signal.aborted) throw error;
      unavailable = true;
    }
  }));

  for (const candidate of relatedMatches) {
    const view = currentViews.get(candidate.item.id);
    if (view) relatedResources.push(...projectRelatedResources(candidate.item.id, view, relatedTopic));
  }

  let hydratedCount = 0;
  let rightsEligibleCount = 0;
  let directlyRelevantCount = 0;
  const hasExplicitSelection = Boolean(selected?.length || selectedRoadmapSet.size);
  const primaryPassagesByCandidate: CompanionKnowledgePassage[][] = [];
  const secondaryPassages: CompanionKnowledgePassage[] = [];
  const queryConcepts = extractQueryConceptTokens(query);
  const matchedConcepts = new Set<string>();

  for (const candidate of matches) {
    const view = currentViews.get(candidate.item.id);
    if (!view) {
      unavailable = true;
      diagnosticOmissions.push({ itemId: candidate.item.id, locator: 'item.summary', reason: 'UNAVAILABLE' });
      continue;
    }
    if (hashItem(view.item) !== hashItem(candidate.item)) {
      unavailable = true;
      diagnosticOmissions.push({ itemId: candidate.item.id, locator: 'item.summary', reason: 'STALE' });
      continue;
    }
    hydratedCount += 1;
    const eligible: PassageCandidate[] = [];
    for (const passage of candidate.passages) {
      const rightsOutcome = evaluateSourceLineageRights(passage.sourceIds, view, passage.locator, {
        allowedUseBases, exportPolicy, purpose: options.purpose, profileId: options.profileId,
      });
      if (rightsOutcome === 'APPROVED') {
        eligible.push(passage);
      } else {
        diagnosticOmissions.push({ itemId: candidate.item.id, locator: passage.locator, reason: rightsOutcome });
      }
    }
    rightsEligibleCount += eligible.length;
    const ranked = eligible
      .map((passage) => ({ passage, gate: passageSupportsQuery(query, passage.text, hasExplicitSelection) }))
      .filter((entry) => entry.gate.supported)
      .sort((a, b) => b.gate.overlapCount - a.gate.overlapCount || b.gate.score - a.gate.score || a.passage.locator.localeCompare(b.passage.locator));
    directlyRelevantCount += ranked.length;

    const maxPassagesPerItem = hasExplicitSelection ? (matches.length <= 2 ? 6 : matches.length <= 4 ? 4 : 2) : 2;
    const itemSlots: CompanionKnowledgePassage[] = [];
    for (const entry of ranked.slice(0, maxPassagesPerItem)) {
      const passageTokens = new Set(tokens(entry.passage.text));
      for (const c of queryConcepts) {
        if (passageTokens.has(c)) matchedConcepts.add(c);
      }
      const built: CompanionKnowledgePassage = {
        refId: randomUUID(), target: { kind: 'ITEM', itemId: candidate.item.id }, locator: entry.passage.locator,
        text: entry.passage.text, contentHash: hashItem(view.item), retrievedAt: new Date().toISOString(),
        sourceIds: entry.passage.sourceIds, access: 'PUBLIC', providerUseEligible: true,
      };
      if (itemSlots.length === 0) itemSlots.push(built);
      else secondaryPassages.push(built);
    }
    if (itemSlots.length) primaryPassagesByCandidate.push(itemSlots);
  }

  // Reserve 1 evidence slot per matched/selected Item before appending second passages
  for (const slots of primaryPassagesByCandidate) passages.push(...slots);
  for (const extra of secondaryPassages) passages.push(extra);

  const missingConcepts = queryConcepts.filter(c => !matchedConcepts.has(c));
  const uniqueRelated = dedupeRelatedResources(relatedResources);
  const uniquePassages = passages.slice(0, hasExplicitSelection ? 12 : COMPANION_BOUNDS.passages);
  const retrievalReason = uniquePassages.length ? 'MATCH' : unavailable || diagnosticOmissions.length ? 'SOURCE_UNAVAILABLE' : 'NO_MATCH';
  const bundle = companionKnowledgeBundleSchema.parse({ query, ...(relatedTopic !== query ? { relatedResourceQuery: relatedTopic } : {}),
    passages: uniquePassages, relatedResources: uniqueRelated,
    ...(relatedLearning.length ? { relatedLearning } : {}), retrievalReason });
  return {
    bundle,
    diagnostics: {
      candidateCount: matches.length,
      hydratedCount,
      rightsEligibleCount,
      directlyRelevantCount,
      packedCount: uniquePassages.length,
      currentlyValidCount: uniquePassages.length,
      missingConcepts,
      omissions: diagnosticOmissions.slice(0, 24),
      durationMs: Date.now() - startedAt,
    },
  };
}

export async function retrieveCompanionKnowledge(
  query: string,
  signal: AbortSignal,
  options: RetrieveCompanionOptions = {},
): Promise<CompanionKnowledgeBundle> {
  const { bundle } = await retrieveCompanionKnowledgeWithDiagnostics(query, signal, options);
  return bundle;
}

export async function verifyCatalogItemPassagesCurrent(
  passagesToVerify: ReadonlyArray<{ itemId: string; locator: string; contentFingerprint: string; text?: string }>,
  signal: AbortSignal,
  options: { purpose?: 'MAIN' | 'STUDY' | 'ANALYSIS'; profileId?: string } = {},
): Promise<boolean> {
  if (!passagesToVerify.length) return true;
  if (signal.aborted) throw signal.reason ?? new Error('Aborted');
  const snapshot = await waitForAbort(() => getPublicRoadmapCatalog(signal, { fresh: true }), signal);
  const { dataset } = snapshot;
  const visibleRoadmaps = dataset.roadmaps.filter(roadmap => ROADMAP_PUBLIC_STATUSES.has(roadmap.status));
  const visibleItemIds = new Set(visibleRoadmaps.flatMap(roadmap => roadmap.placements.map(placement => placement.itemId)));
  const uniqueIds = [...new Set(passagesToVerify.map(p => p.itemId))];
  const itemsById = new Map<string, RoadmapItem>();
  for (const id of uniqueIds) {
    const item = dataset.items.find(entry => entry.id === id);
    if (!item || !visibleItemIds.has(id)) return false;
    itemsById.set(id, item);
  }
  const viewsById = new Map<string, RoadmapItemView>();
  await Promise.all(uniqueIds.map(async (id) => {
    const view = await waitForAbort(() => getPublicRoadmapItem(id, signal), signal);
    if (isPublicItemView(view, id)) viewsById.set(id, view);
  }));
  const allowedUseBases = approvedUseBases();
  const exportPolicy = allowedUseBases === null ? loadApprovedKnowledgeExportPolicy() : null;
  const candidatePassagesByItem = new Map<string, PassageCandidate[]>();
  for (const [id, item] of itemsById) {
    const view = viewsById.get(id);
    if (!view || hashItem(view.item) !== hashItem(item)) return false;
    candidatePassagesByItem.set(id, itemPassages(item, 100_000, ''));
  }
  for (const entry of passagesToVerify) {
    const view = viewsById.get(entry.itemId);
    const candidates = candidatePassagesByItem.get(entry.itemId);
    if (!view || !candidates || hashItem(view.item) !== entry.contentFingerprint) return false;
    const match = candidates.find(candidate => candidate.locator === entry.locator && candidate.text === entry.text);
    if (!match) return false;
    const rightsOutcome = evaluateSourceLineageRights(match.sourceIds, view, match.locator, {
      allowedUseBases, exportPolicy, purpose: options.purpose, profileId: options.profileId,
    });
    if (rightsOutcome !== 'APPROVED') return false;
  }
  return true;
}

export async function lookupCompanionRoadmaps(query: string, signal: AbortSignal): Promise<CompanionRelatedLearningCard[]> {
  if (Array.from(query).length > COMPANION_BOUNDS.textChars || !query.trim()) throw new Error('Invalid Companion catalog query');
  if (isGreetingOrIdentityQuery(query)) return [];
  const snapshot = await waitForAbort(() => getPublicRoadmapCatalog(signal), signal);
  return relatedLearningFromCatalog(snapshot.dataset, query);
}

const STALE_CITATION_TEXT = 'Chưa thể xác minh nguồn NexEdu lúc này. Vui lòng tải lại hoặc chọn lại nguồn.';

function publicItemSlug(dataset: RoadmapDataset | null, itemId: string): string | null {
  return dataset?.roadmaps.find((roadmap) => ROADMAP_PUBLIC_STATUSES.has(roadmap.status)
    && roadmap.placements.some((placement) => placement.itemId === itemId))?.slug ?? null;
}

export function contextRefKey(ref: CompanionContextRef): string {
  if (ref.kind === 'LESSON') return `LESSON:${ref.courseId}:${ref.lessonId}`;
  return `${ref.kind}:${ref.id}`;
}

export type CompanionContextCitation = {
  ref: CompanionContextRef;
  fingerprint: string;
  source: { kind: 'ITEM' | 'ROADMAP' | 'SKILL' | 'MY_ROADMAP' | 'LESSON'; sourceId: string; title: string; href: string };
};

export async function projectCompanionAnswer(
  draft: CompanionDraftAnswer,
  bundle: CompanionKnowledgeBundle,
  signal: AbortSignal,
  contextCitations: CompanionContextCitation[] = [],
): Promise<CompanionAnswer> {
  const parsedDraft = companionDraftAnswerSchema.safeParse(draft);
  if (!parsedDraft.success || !hasValidCompanionAnswerReferences(parsedDraft.data, bundle)) {
    throw new Error('Companion answer contains invalid citation references');
  }

  const usedRefs = new Set(parsedDraft.data.blocks.flatMap((block) => block.citationRefs));
  const usedPassages = bundle.passages.filter((passage) => usedRefs.has(passage.refId));
  const itemIds = [...new Set([...usedPassages.flatMap((passage) => passage.target.kind === 'ITEM' ? [passage.target.itemId] : []),
    ...bundle.relatedResources.map((resource) => resource.itemId)])];
  let catalog: RoadmapDataset | null = null;
  let catalogUnavailable = false;
  if (itemIds.length || bundle.relatedLearning?.length) {
    try {
      catalog = (await waitForAbort(() => getPublicRoadmapCatalog(signal, { fresh: true }), signal)).dataset;
    } catch (error) {
      if (signal.aborted) throw error;
      catalogUnavailable = true;
    }
  }

  const currentViews = new Map<string, RoadmapItemView>();
  if (catalog) await Promise.all(itemIds.map(async (itemId) => {
    try {
      const view = await waitForAbort(() => getPublicRoadmapItem(itemId, signal), signal);
      if (isPublicItemView(view, itemId)) currentViews.set(itemId, view);
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }));

  const allowedUseBases = approvedUseBases();
  const exportPolicy = allowedUseBases === null ? loadApprovedKnowledgeExportPolicy() : null;
  const validRefs = new Set<string>();
  const currentContexts = new Map(contextCitations.map((citation) => [`${contextRefKey(citation.ref)}:${citation.fingerprint}`, citation]));
  for (const passage of usedPassages) {
    if (passage.target.kind === 'CONTEXT') {
      if (currentContexts.has(`${contextRefKey(passage.target.ref)}:${passage.target.fingerprint}`)) validRefs.add(passage.refId);
    } else {
      const itemId = passage.target.itemId;
      const view = currentViews.get(itemId);
      if (view && catalog?.items.some((item) => item.id === itemId)
        && publicItemSlug(catalog, itemId) && hashItem(view.item) === passage.contentHash
        && evaluateSourceLineageRights(passage.sourceIds ?? [], view, passage.locator, { allowedUseBases, exportPolicy }) === 'APPROVED') {
        validRefs.add(passage.refId);
      }
    }
  }

  let staleCitation = catalogUnavailable || usedPassages.some((passage) => !validRefs.has(passage.refId));
  const blocks = parsedDraft.data.blocks.map((block) => {
    if (block.evidence !== 'GROUNDED') return block;
    if (block.citationRefs.every((ref) => validRefs.has(ref))) return block;
    staleCitation = true;
    return { text: STALE_CITATION_TEXT, evidence: 'GENERAL' as const, citationRefs: [] };
  });
  const groundedRefs = [...new Set(blocks.flatMap((block) => block.evidence === 'GROUNDED' ? block.citationRefs : []))];
  const sourceGroups = new Map<string, { source: CompanionContextCitation['source'] | null; itemId?: string; refs: string[] }>();
  for (const ref of groundedRefs) {
    const target = bundle.passages.find((passage) => passage.refId === ref)?.target;
    if (!target) continue;
    const source = target.kind === 'CONTEXT'
      ? currentContexts.get(`${contextRefKey(target.ref)}:${target.fingerprint}`)?.source ?? null
      : null;
    const itemId = target.kind === 'ITEM' ? target.itemId : undefined;
    const key = source ? `${source.kind}:${source.sourceId}` : `ITEM:${itemId}`;
    const group = sourceGroups.get(key) ?? { source, ...(itemId ? { itemId } : {}), refs: [] };
    if (source) group.source = source;
    if (itemId) group.itemId = itemId;
    group.refs.push(ref);
    sourceGroups.set(key, group);
  }

  const supportingSources: CompanionSourceCard[] = [];
  for (const group of sourceGroups.values()) {
    let cardInput: unknown;
    if (group.source) {
      cardInput = { ...group.source, title: safeLabel(group.source.title, 200), citationRefs: group.refs };
    } else if (group.itemId) {
      const itemId = group.itemId;
      const view = currentViews.get(itemId);
      const slug = publicItemSlug(catalog, itemId);
      if (!view || !slug) continue;
      cardInput = { itemId, title: safeLabel(view.item.title, 200),
        href: `/roadmaps/${encodeURIComponent(slug)}/items/${encodeURIComponent(itemId)}`, citationRefs: group.refs };
    }
    const card = companionSourceCardSchema.safeParse(cardInput);
    if (card.success) supportingSources.push(card.data);
  }

  const relatedResources = dedupeRelatedResources(bundle.relatedResources.flatMap((card) => {
    const view = currentViews.get(card.itemId);
    return view ? projectRelatedResources(card.itemId, view, bundle.relatedResourceQuery ?? bundle.query)
      .filter((current) => current.resourceId === card.resourceId) : [];
  }));
  const relatedLearning = bundle.relatedLearning?.flatMap((card) => {
    const current = catalog?.roadmaps.find((roadmap) => roadmap.id === card.roadmapId);
    if (!current || current.status !== 'SUPPORTED' || current.slug !== card.slug
      || (card.kind === 'ROADMAP' ? current.kind !== 'ROLE_BASED' : current.kind !== 'SKILL_BASED')) return [];
    const parsed = companionRelatedLearningCardSchema.safeParse({ ...card, title: safeLabel(current.title, 200),
      href: `/roadmaps/${encodeURIComponent(current.slug)}` });
    return parsed.success ? [parsed.data] : [];
  });

  const groundingStatus = groundedRefs.length
    ? 'GROUNDED'
    : staleCitation ? 'SOURCE_UNAVAILABLE' : parsedDraft.data.groundingStatus;
  return companionAnswerSchema.parse({ blocks, supportingSources, relatedResources,
    ...(bundle.relatedLearning ? { relatedLearning } : {}), groundingStatus });
}

@Injectable()
export class CompanionGrounding implements OnModuleInit {
  onModuleInit(): void {
    if (!isCompanionSourcePolicyConfigured()) {
      console.warn(JSON.stringify({
        service: 'ai-service',
        event: 'COMPANION_GROUNDING_POLICY_UNCONFIGURED',
        groundingPolicyConfigured: false,
      }));
    }
  }
  lookupCompanionRoadmaps(query: string, signal: AbortSignal) {
    return lookupCompanionRoadmaps(query, signal);
  }

  retrieveCompanionKnowledge(query: string, signal: AbortSignal, options?: RetrieveCompanionOptions) {
    return retrieveCompanionKnowledge(query, signal, options);
  }

  retrieveCompanionKnowledgeWithDiagnostics(query: string, signal: AbortSignal, options?: RetrieveCompanionOptions) {
    return retrieveCompanionKnowledgeWithDiagnostics(query, signal, options);
  }

  verifyCatalogItemPassagesCurrent(
    passagesToVerify: ReadonlyArray<{ itemId: string; locator: string; contentFingerprint: string; text?: string }>,
    signal: AbortSignal,
    options?: { purpose?: 'MAIN' | 'STUDY' | 'ANALYSIS'; profileId?: string },
  ) {
    return verifyCatalogItemPassagesCurrent(passagesToVerify, signal, options);
  }

  projectCompanionAnswer(draft: CompanionDraftAnswer, bundle: CompanionKnowledgeBundle, signal: AbortSignal,
    contextCitations?: CompanionContextCitation[]) {
    return projectCompanionAnswer(draft, bundle, signal, contextCitations);
  }
}
