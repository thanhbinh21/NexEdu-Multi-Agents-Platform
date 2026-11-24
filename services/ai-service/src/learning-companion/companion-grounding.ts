import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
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
const ROADMAP_PUBLIC_STATUSES = new Set(['PREVIEW', 'SUPPORTED']);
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

function approvedUseBases(raw = process.env[SOURCE_POLICY_ENV]): Set<string> {
  try {
    const values: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(values) && values.every((value) => typeof value === 'string' && value.trim().length > 0)
      ? new Set(values.map((value) => value.trim())) : new Set();
  } catch {
    return new Set();
  }
}

export function isCompanionSourcePolicyConfigured(raw = process.env[SOURCE_POLICY_ENV]): boolean {
  return approvedUseBases(raw).size > 0;
}

function normalize(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLocaleLowerCase('vi-VN')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function tokens(value: string): string[] {
  const words = normalize(value)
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
    let score = 0;
    if (roadmap.kind === 'ROLE_BASED' || roadmap.kind === 'SKILL_BASED') {
      score = scoreValues(query, roadmapSearchText(roadmap));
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
    for (const placement of roadmap.placements) {
      visibleItemIds.add(placement.itemId);
      if (isWebRoadmap) webRoadmapItemIds.add(placement.itemId);
      if (score > 0) roadmapScores.set(placement.itemId, Math.max(roadmapScores.get(placement.itemId) ?? 0, score));
    }
  }

  const visibleItems = dataset.items.filter((item) => visibleItemIds.has(item.id));
  const titleTokensByItem = new Map(visibleItems.map((item) => [item.id, new Set(tokens([item.title, ...(item.aliases ?? [])].join(' ')))]));
  const titleTokenFrequencies = new Map<string, number>();
  for (const itemTokens of titleTokensByItem.values()) {
    for (const token of itemTokens) titleTokenFrequencies.set(token, (titleTokenFrequencies.get(token) ?? 0) + 1);
  }
  const catalogTitleTokens = new Set(titleTokenFrequencies.keys());
  const queryAnchors = [...new Set(tokens(query).filter((token) => catalogTitleTokens.has(token)))];

  return dataset.items.flatMap((item) => {
    if (!visibleItemIds.has(item.id)) return [];
    if (isNetworkingProtocolItem(item) && !queryRequestsNetworking(query)) return [];

    const titleTokens = titleTokensByItem.get(item.id) ?? new Set<string>();
    const matchedAnchors = queryAnchors.filter((token) => titleTokens.has(token));
    const titleAnchorCount = matchedAnchors.length;
    const bodyScore = Math.max(scoreValues(query, itemSearchText(item)), Math.min(65, roadmapScores.get(item.id) ?? 0));
    const exactTitleAnchor = titleTokens.size === 1 && titleAnchorCount === 1;
    const broadComparisonBonus = queryAnchors.length > 1 && titleTokens.has('foundation') ? 250 : 0;
    const webPriorityBonus = isWebQuery && webRoadmapItemIds.has(item.id) ? 2_000 : 0;
    const semanticTitleBonus = semanticAliases.some((a) => titleTokens.has(a)) ? 500 : 0;

    const hasSolidAnchor = queryAnchors.length > 0 && titleAnchorCount > 0;
    const hasRoadmapAffinity = (roadmapScores.get(item.id) ?? 0) > 0;
    const hasSemanticAffinity = webPriorityBonus > 0 || semanticTitleBonus > 0;

    if (!hasSolidAnchor && !hasRoadmapAffinity && !hasSemanticAffinity && bodyScore < 40) return [];

    const anchorScore = exactTitleAnchor ? 100_000 : titleAnchorCount * 1_000
      + matchedAnchors.reduce((total, token) => total + Math.floor(1_000 / (titleTokenFrequencies.get(token) ?? 1)), 0)
      + broadComparisonBonus;
    const score = queryAnchors.length
      ? anchorScore + bodyScore + webPriorityBonus + semanticTitleBonus
      : bodyScore + webPriorityBonus + semanticTitleBonus;
    if (!score) return [];
    if (queryAnchors.length && !titleAnchorCount && !roadmapScores.get(item.id) && !hasSemanticAffinity) return [];
    const parts: Array<{ locator: string; text: string; sourceIds: string[]; priority: number }> = [
      { locator: 'item.summary', text: `${item.title}. ${item.summary}`, sourceIds: item.content.sourceIds, priority: 1 },
      { locator: 'item.scope', text: [item.content.scope, ...item.content.inScope, ...item.content.outOfScope, ...item.content.outcomes.map((outcome) => outcome.description)].join('\n'), sourceIds: item.content.sourceIds, priority: 2 },
      ...item.content.coreIdeas.map((idea) => ({ locator: `coreIdea:${idea.id}`, text: `${idea.title}. ${idea.explanation}`, sourceIds: idea.sourceIds, priority: 4 })),
      ...(item.content.examples ?? []).map((example, index) => ({
        locator: `example:${index}`, text: [example.title, example.explanation, example.code, example.expectedResult].filter(Boolean).join('\n'),
        sourceIds: item.content.sourceIds, priority: 3,
      })),
    ];
    const passages = parts.flatMap((part) => {
      const partScore = scoreValues(query, [part.text]) || score;
      return part.text.trim() && part.sourceIds.length
        ? [{ locator: part.locator, text: part.text, sourceIds: part.sourceIds, score: partScore + part.priority / 100 }]
        : [];
    });
    return [{ item, score, passages }];
  }).sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title, 'vi') || a.item.id.localeCompare(b.item.id));
}

export function rankCompanionItemIds(dataset: RoadmapDataset, query: string): string[] {
  return candidateItems(dataset, query).map(({ item }) => item.id);
}

function hashItem(item: RoadmapItem): string {
  return createHash('sha256').update(JSON.stringify(item)).digest('hex');
}

function sourceLineageApproved(sourceIds: string[], view: RoadmapItemView, allowedUseBases: Set<string>): boolean {
  if (!sourceIds.length) return false;
  const sources = new Map(view.sources.filter((source) => source && typeof source.id === 'string' && typeof source.useBasis === 'string').map((source) => [source.id, source]));
  return sourceIds.every((id) => {
    const source = sources.get(id);
    return !!source && allowedUseBases.has(source.useBasis.trim());
  });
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

function relatedLearningFromCatalog(dataset: RoadmapDataset, query: string): CompanionRelatedLearningCard[] {
  const roadmaps = new Map(dataset.roadmaps
    .filter((roadmap) => roadmap.status === 'SUPPORTED' && (roadmap.kind === 'ROLE_BASED' || roadmap.kind === 'SKILL_BASED'))
    .map((roadmap) => [roadmap.id, roadmap]));
  const topicQueries = catalogTopicQueries(query);
  if (!roadmaps.size || !topicQueries.length) return [];

  const matches = new Map<string, CompanionRelatedLearningCard>();
  for (const topic of topicQueries) {
    const results = searchCareerCatalog(dataset, topic, Math.max(1, dataset.roadmaps.length), {
      roadmapIds: [...roadmaps.keys()], roadmapKinds: ['ROLE_BASED', 'SKILL_BASED'], includeItems: false,
    });
    for (const result of results) {
      const roadmap = roadmaps.get(result.id);
      if (!roadmap || matches.has(roadmap.id)) continue;
      const metadata = [roadmap.title, roadmap.slug.replace(/[-_]/g, ' '), roadmap.scope.audience,
        ...roadmap.scope.inScope, ...roadmap.scope.entryAssumptions,
        ...roadmap.scope.outcomes.map((outcome) => outcome.description)];
      if (scoreValues(topic, metadata) < 40) continue;
      const card = companionRelatedLearningCardSchema.safeParse({
        kind: roadmap.kind === 'ROLE_BASED' ? 'ROADMAP' : 'SKILL', roadmapId: roadmap.id, slug: roadmap.slug,
        title: safeLabel(roadmap.title, 200), href: `/roadmaps/${encodeURIComponent(roadmap.slug)}`,
        reason: 'Phù hợp với chủ đề bạn đang hỏi.',
      });
      if (card.success) matches.set(roadmap.id, card.data);
    }
    if (matches.size >= COMPANION_BOUNDS.relatedCards) break;
  }
  return [...matches.values()].slice(0, COMPANION_BOUNDS.relatedCards);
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

export async function retrieveCompanionKnowledge(
  query: string,
  signal: AbortSignal,
  options: { relatedQuery?: string } = {},
): Promise<CompanionKnowledgeBundle> {
  const relatedQuery = options.relatedQuery?.trim();
  if (Array.from(query).length > COMPANION_BOUNDS.textChars || !query.trim()
    || (relatedQuery && Array.from(relatedQuery).length > COMPANION_BOUNDS.textChars)) throw new Error('Invalid Companion retrieval query');
  if (isGreetingOrIdentityQuery(query)) return emptyBundle(query, 'NO_MATCH');
  let dataset: RoadmapDataset;
  try {
    const snapshot = await waitForAbort(() => getPublicRoadmapCatalog(signal), signal);
    dataset = snapshot.dataset;
  } catch (error) {
    if (signal.aborted) throw error;
    return emptyBundle(query, 'SOURCE_UNAVAILABLE');
  }

  const relatedLearning = relatedLearningFromCatalog(dataset, relatedQuery || query);
  const matches = candidateItems(dataset, query).filter(candidate => candidate.score >= 40).slice(0, COMPANION_BOUNDS.supportingCards);
  const relatedTopic = relatedQuery || query;
  const sqlTopic = /\bsql\b/.test(normalize(relatedTopic));
  const relatedMatches = candidateItems(dataset, relatedTopic).filter(candidate => candidate.score >= 40
    && (!sqlTopic || /\b(?:sql|postgresql|mysql)\b/.test(normalize([candidate.item.title, ...(candidate.item.aliases ?? []), ...(candidate.item.tags ?? [])].join(' ')))))
    .slice(0, COMPANION_BOUNDS.supportingCards);
  if (!matches.length && !relatedMatches.length) {
    return { ...emptyBundle(query, 'NO_MATCH'), ...(relatedLearning.length ? { relatedLearning } : {}) };
  }
  const allowedUseBases = approvedUseBases();
  const passages: CompanionKnowledgePassage[] = [];
  const relatedResources: CompanionRelatedResourceCard[] = [];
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

  for (const candidate of matches) {
    const view = currentViews.get(candidate.item.id);
    if (!view) {
      unavailable = true;
      continue;
    }
    if (hashItem(view.item) !== hashItem(candidate.item)) {
      unavailable = true;
      continue;
    }
    const eligible = candidate.passages.filter((passage) => sourceLineageApproved(passage.sourceIds, view, allowedUseBases));
    const ranked = eligible.map((passage) => ({ ...passage, score: scoreValues(query, [passage.text]) || candidate.score + passage.score / 100 }))
      .sort((a, b) => b.score - a.score || a.locator.localeCompare(b.locator));
    for (const passage of ranked.slice(0, 2)) {
      passages.push({
        refId: randomUUID(), target: { kind: 'ITEM', itemId: candidate.item.id }, locator: passage.locator,
        text: passage.text, contentHash: hashItem(view.item), retrievedAt: new Date().toISOString(),
        sourceIds: passage.sourceIds, access: 'PUBLIC', providerUseEligible: true,
      });
    }
  }

  const uniqueRelated = dedupeRelatedResources(relatedResources);
  const uniquePassages = passages.slice(0, COMPANION_BOUNDS.passages);
  const retrievalReason = uniquePassages.length ? 'MATCH' : unavailable ? 'SOURCE_UNAVAILABLE' : 'NO_MATCH';
  return companionKnowledgeBundleSchema.parse({ query, ...(relatedTopic !== query ? { relatedResourceQuery: relatedTopic } : {}),
    passages: uniquePassages, relatedResources: uniqueRelated,
    ...(relatedLearning.length ? { relatedLearning } : {}), retrievalReason });
}

export async function lookupCompanionRoadmaps(query: string, signal: AbortSignal): Promise<CompanionRelatedLearningCard[]> {
  if (Array.from(query).length > COMPANION_BOUNDS.textChars || !query.trim()) throw new Error('Invalid Companion catalog query');
  if (isGreetingOrIdentityQuery(query)) return [];
  const snapshot = await waitForAbort(() => getPublicRoadmapCatalog(signal), signal);
  return relatedLearningFromCatalog(snapshot.dataset, query);
}

const STALE_CITATION_TEXT = 'Không thể xác minh nguồn NexEdu vì nội dung đã thay đổi trong khi tạo câu trả lời.';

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
        && sourceLineageApproved(passage.sourceIds ?? [], view, allowedUseBases)) validRefs.add(passage.refId);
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
export class CompanionGrounding {
  lookupCompanionRoadmaps(query: string, signal: AbortSignal) {
    return lookupCompanionRoadmaps(query, signal);
  }

  retrieveCompanionKnowledge(query: string, signal: AbortSignal, options?: { relatedQuery?: string }) {
    return retrieveCompanionKnowledge(query, signal, options);
  }

  projectCompanionAnswer(draft: CompanionDraftAnswer, bundle: CompanionKnowledgeBundle, signal: AbortSignal,
    contextCitations?: CompanionContextCitation[]) {
    return projectCompanionAnswer(draft, bundle, signal, contextCitations);
  }
}
