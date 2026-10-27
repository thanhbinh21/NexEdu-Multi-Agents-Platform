import type { Roadmap, RoadmapDataset, RoadmapItem } from './roadmap.js';

export type CareerSourceKind = 'CV' | 'JD' | 'GOAL';
export type CareerPriority = 'MUST' | 'NICE' | 'UNSPECIFIED';
export type CareerStatementType = 'CLAIM' | 'REQUIREMENT' | 'GOAL';
export type CareerIntent = 'LEARN' | 'REVIEW' | 'UNDECIDED';
export type CareerMappingStatus = 'EXACT' | 'PARTIAL' | 'AMBIGUOUS' | 'UNSUPPORTED' | 'NEGATED';
export type CareerEvidenceState = 'ASSERTED' | 'UNKNOWN' | 'NOT_REQUIRED' | 'EXCLUDED';

export interface CareerSourceText {
  kind: CareerSourceKind;
  text: string;
}

/** Evidence offsets are UTF-16 code units into the reviewed source text. */
export interface CareerRequirement {
  id: string;
  label: string;
  sourceKind: CareerSourceKind;
  sourceText: string;
  start: number;
  end: number;
  priority: CareerPriority;
  negated: boolean;
  evidenceState?: CareerEvidenceState;
  /** Short, redacted source context for review; callers must not persist it with a roadmap. */
  evidenceContext?: string;
  alternativeGroup?: string;
  scope?: string;
  statementType: CareerStatementType;
  intent: CareerIntent;
  confirmed: boolean;
  origin?: 'EXTRACTED' | 'USER_ADDED';
  ambiguityReason?: string;
}

export interface CareerMatchInput {
  requirements: CareerRequirement[];
  mappings?: CareerConfirmedMapping[];
  preferredSourceRoadmapId?: string;
}

export interface CareerProviderConsent {
  accepted: true;
  provider: 'gemini';
  model: string;
  termsVersion: string;
  reviewedRedacted: true;
  dataRightsConfirmed: true;
}

export interface CareerAnalysisInput {
  sources: CareerSourceText[];
  useAi?: boolean;
  requestId?: string;
  commandId?: string;
  consent?: CareerProviderConsent | boolean;
}

export interface CareerConfirmedMapping {
  requirementId: string;
  status: Exclude<CareerMappingStatus, 'NEGATED'>;
  itemIds: string[];
}

export interface CareerRequirementMapping {
  requirementId: string;
  status: CareerMappingStatus;
  itemIds: string[];
  reason: string;
}

export interface CareerExpectedMapping {
  /** Supplemental public Item IDs selected outside the base roadmap. */
  itemIds: string[];
  fingerprint: string;
}

export interface CareerRoadmapRecommendation {
  roadmapId: string;
  title: string;
  matchedWeight: number;
  totalWeight: number;
  mustMatchedWeight?: number;
  mappings: CareerRequirementMapping[];
  selectedChoices: Record<string, string>;
  expectedMapping: CareerExpectedMapping;
}

export interface CareerMatchResult {
  requirements: CareerRequirement[];
  mappings: CareerRequirementMapping[];
  recommendations: CareerRoadmapRecommendation[];
}

export type CareerProviderStatus = 'OFF' | 'FALLBACK' | 'USED';
export interface CareerProviderResult {
  requested: boolean;
  used: boolean;
  status: CareerProviderStatus;
  reason?: string;
}

export interface CareerAnalysisResult {
  requirements: CareerRequirement[];
  provider: CareerProviderResult;
}

export interface CareerCapabilities {
  provider: {
    id: 'gemini';
    name: string;
    model: string;
    configured: boolean;
    consentTermsAvailable: boolean;
    consentTermsVersion: string;
    consentDisclosure: string;
  };
}

const COMMON_SKILLS = [
  'JavaScript', 'TypeScript', 'Node.js', 'C++', 'C#', '.NET', 'SQL', 'Redis', 'Kotlin', 'Java', 'Golang', 'Go',
  'Python', 'PostgreSQL', 'MySQL', 'MongoDB', 'Docker', 'Kubernetes', 'K8s', 'React', 'Vue', 'Angular', 'Spring Boot',
  'Spring', 'Kafka', 'Terraform', 'AWS', 'Azure', 'GCP', 'GraphQL', 'HTTP', 'REST API', 'Git', 'GitHub Actions',
  'Linux', 'Bash', 'CI/CD', 'RabbitMQ', 'Next.js', 'NestJS', 'Express', 'Django', 'FastAPI', 'HTML', 'CSS', 'Tailwind CSS',
  'Sass', 'Webpack', 'Vite', 'Ansible', 'Nginx', 'Apache Spark', 'Spark', 'Elasticsearch', 'Microservices', 'System Design',
  'Prompt Engineering', 'LLM', 'LLMs', 'Large Language Model', 'Large Language Models', 'Mô hình ngôn ngữ lớn', 'RAG',
  'Text Embeddings', 'Embeddings', 'Vector Database', 'Vector Databases', 'Cơ sở dữ liệu Vector',
];

const SKILL_SYNONYMS = [
  ['llm', 'llms', 'large language model', 'large language models', 'mô hình ngôn ngữ lớn'],
  ['vector database', 'vector databases', 'cơ sở dữ liệu vector'],
  ['k8s', 'kubernetes'],
  ['golang', 'go'],
  ['postgres', 'postgresql'],
  ['tailwind', 'tailwind css'],
  ['nextjs', 'next.js'],
  ['nestjs', 'nest.js'],
];
const MATCH_STOPWORDS = new Set(['a', 'an', 'and', 'api', 'for', 'in', 'of', 'on', 'or', 'rest', 'the', 'to', 'with']);

/** Existing CV/JD skill registry terms that can identify a canonical Skill-based Roadmap title. */
export function careerSkillRegistryNamesForLabel(label: string): string[] {
  if (typeof label !== 'string' || !label.trim()) return [];
  const normalized = fold(label);
  const synonymGroup = SKILL_SYNONYMS.find((group) => group.some((term) => fold(term) === normalized)) ?? [];
  const registryTerms = COMMON_SKILLS.filter((term) => boundaryPattern(term).test(label));
  return [...new Set([label.trim(), ...registryTerms, ...synonymGroup])];
}

function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en-US').replace(/đ/gu, 'd');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function boundaryPattern(term: string): RegExp {
  const body = escapeRegExp(term.trim()).replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])`, 'giu');
}

function evidenceClauseBounds(text: string, start: number, end: number): { start: number; end: number } {
  const left = Math.max(text.lastIndexOf(';', start), text.lastIndexOf('\n', start), text.lastIndexOf('!', start), text.lastIndexOf('?', start), text.lastIndexOf('.', start)) + 1;
  const candidates = [';', '\n', '!', '?', '.'].map((char) => text.indexOf(char, end)).filter((index) => index >= 0);
  let clauseStart = left;
  let clauseEnd = candidates.length ? Math.min(...candidates) : text.length;
  const sentence = text.slice(left, clauseEnd);
  for (const match of sentence.matchAll(/,\s*(?:and|then|so|but|however|yet|while|whereas|although|though|nevertheless|still|nhưng|tuy nhiên)\s+/giu)) {
    const boundary = left + (match.index ?? 0);
    const afterConnector = boundary + match[0].length;
    if (afterConnector <= start) clauseStart = afterConnector;
    else if (boundary >= end) {
      clauseEnd = boundary;
      break;
    }
  }
  return { start: clauseStart, end: clauseEnd };
}

function redactEvidenceContext(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu, '[redacted]')
    .replace(/(?:\+?\d[\d ().-]{7,}\d)/gu, '[redacted]')
    .replace(/https?:\/\/[^\s<>"']+/giu, '[redacted]')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, 240);
}

function boundedEvidenceContext(text: string, start: number, end: number): string {
  const bounds = evidenceClauseBounds(text, start, end);
  const available = text.slice(bounds.start, bounds.end);
  if (available.length <= 240) return redactEvidenceContext(available);
  const localStart = start - bounds.start;
  let excerptStart = Math.max(0, localStart - 100);
  if (excerptStart + 240 < end - bounds.start) excerptStart = end - bounds.start - 240;
  const excerptEnd = Math.min(available.length, excerptStart + 240);
  return redactEvidenceContext(`${excerptStart ? '…' : ''}${available.slice(excerptStart, excerptEnd)}${excerptEnd < available.length ? '…' : ''}`);
}

function evidenceForSpan(sourceKind: CareerSourceKind, text: string, start: number, end: number): {
  evidenceState: CareerEvidenceState;
  negated: boolean;
  evidenceContext: string;
} {
  const bounds = evidenceClauseBounds(text, start, end);
  const context = boundedEvidenceContext(text, start, end);
  const local = fold(context);
  const before = fold(text.slice(Math.max(bounds.start, start - 100), start));
  const after = fold(text.slice(end, Math.min(bounds.end, end + 100)));
  const knowledgeGap = /(?:\bno\s+(?:(?:prior|previous|hands[ -]?on|practical|professional)\s+)?(?:work\s+)?experience\s+(?:with|in|of|using)?\s*|\bwithout\s+(?:(?:prior|previous|hands[ -]?on|practical|professional)\s+)?experience\s+(?:with|in|of|using)?\s*|\b(?:do\s+not|don['’]?t|cannot|can['’]?t|have\s+not|haven['’]?t)\s+(?:know|have\s+(?:any\s+)?experience\s+(?:with|in|of)?|have\s+knowledge\s+of)\s*|\bnot\s+experienced\s+(?:with|in|at)?\s*|khong\s+biet\s*|khong\s+co\s+(?:kinh\s+nghiem|kien\s+thuc)\s+(?:ve|voi)?\s*|chua\s+co\s+(?:kinh\s+nghiem|kien\s+thuc)\s+(?:ve|voi)?\s*)$/u.test(before)
    || /^\s*(?:experience|knowledge)\s+(?:with|in|of)?\s*(?:is\s+)?(?:not\s+present|absent)\b/u.test(after)
    || /\bno\s+(?:(?:prior|previous|hands[ -]?on|practical|professional)\s+)?(?:work\s+)?experience\s+(?:with|in|of|using)?\s*[^,;.!?]{0,60}\b(?:required|needed|mandatory)\b/u.test(local);
  if (sourceKind === 'CV' && knowledgeGap) {
    return { evidenceState: 'UNKNOWN', negated: false, evidenceContext: context };
  }

  const notRequired = /\bnot\s+(?:required|needed|mandatory|necessary)\b|\bnot\s+a\s+requirement\b|\bno\s+(?:need|requirement)\s+(?:to\s+use\s+|for\s+)?[^,;.!?]{0,60}\b(?:required|needed|mandatory)\b|\bno\s+(?:need|requirement)\s+(?:to\s+use\s+|for\s+)?|\b(?:not\s+mandatory|not\s+needed)\b|khong\s+(?:bat\s+buoc|yeu\s+cau|can)\b|\bno\s+(?:experience|prior\s+experience)\s+(?:with|in)\s*[^,;.!?]{0,60}\b(?:required|needed|mandatory)\b/u.test(local)
    || /\bno\s+[^,;.!?]{0,100}\b(?:required|needed|mandatory)\b/u.test(local);
  if (notRequired || knowledgeGap && sourceKind !== 'CV') {
    return { evidenceState: 'NOT_REQUIRED', negated: false, evidenceContext: context };
  }

  const exclusion = /\b(?:must\s+not|do\s+not|don['’]?t|cannot|can['’]?t|never|prohibited|not\s+allowed|must\s+avoid)\s+(?:be\s+)?(?:use|using|used|require|include|choose|select|install|deploy)\b|\bwithout\s+(?:using\s+)?|\bno\s+(?:use\s+of\s+)?[\p{L}\p{N}+#.]+\b|khong\s+(?:duoc\s+(?:su\s+dung|dung)|dung|su\s+dung|duoc\s+phep)|cam\s+(?:su\s+dung|dung)|tranh\s+(?:su\s+dung|dung)\b/u.test(`${before} ${after}`);
  return {
    evidenceState: exclusion ? 'EXCLUDED' : 'ASSERTED',
    negated: exclusion,
    evidenceContext: context,
  };
}

export function careerEvidenceForSpan(sourceKind: CareerSourceKind, text: string, start: number, end: number) {
  return evidenceForSpan(sourceKind, text, start, end);
}

export function careerScopeForSpan(text: string, start: number, end: number, nextSkillStart?: number): string | undefined {
  return explicitScope(text, start, end, nextSkillStart);
}

function explicitScope(text: string, start: number, end: number, nextSkillStart: number | undefined): string | undefined {
  const bounds = evidenceClauseBounds(text, start, end);
  const before = text.slice(bounds.start, start).trim();
  const afterEnd = nextSkillStart === undefined ? bounds.end : Math.min(bounds.end, nextSkillStart);
  const after = text.slice(end, afterEnd).trim();
  const level = before.match(/(?:^|\s)(advanced|basic|beginner|intermediate|nâng cao|nang cao|cơ bản|co ban|nền tảng|nen tang)\s*$/iu)?.[1];
  const cleaned = after
    .replace(/^(?:(?:is|are)\s+(?:required|needed|mandatory)\s+)?(?:for|to|in|with|on|about|using|including|cho|vì|việc|viec|trong|với|voi|và|va|về|ve|khi)\s+/iu, '')
    .replace(/^(?:use|using|maintain|handle|process|support|work|build|understand|learn|know|dùng|dung|duy trì|duy tri|xử lý|xu ly|hiểu|hieu)\s+/iu, '')
    .replace(/\s+(?:and|or|và|hoặc|va|hoac)\s*$/iu, '')
    .replace(/[.,;:!?]+\s*$/u, '')
    .trim();
  const levelAfter = /^(?:advanced|basic|beginner|intermediate|nâng cao|nang cao|cơ bản|co ban|nền tảng|nen tang)(?=$|\s)/iu.test(cleaned);
  if (cleaned && !/^(?:is|are|was|were|must|should|required|needed|mandatory|not|required|needed)\b/iu.test(cleaned)
    && (scopeTokens(cleaned).size >= 2 || levelAfter && scopeTokens(cleaned).size === 0)) return redactEvidenceContext(cleaned);
  return level;
}

function weight(priority: CareerPriority): number {
  return priority === 'MUST' ? 2 : 1;
}

function publicRoadmap(roadmap: Roadmap): boolean {
  return roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED';
}

function publicBranch(roadmap: Roadmap, branchId: string | undefined): boolean {
  if (!branchId) return true;
  const branch = roadmap.branches.find((value) => value.id === branchId);
  return Boolean(branch && publicRoadmap({ ...roadmap, status: branch.status }));
}

function itemText(item: RoadmapItem): string[] {
  return [
    item.title,
    ...(item.aliases ?? []),
    ...(item.tags ?? []),
    item.content.scope,
    ...item.content.inScope,
    ...item.content.outcomes.map((outcome) => outcome.description),
  ];
}

function titleNames(item: RoadmapItem): string[] {
  return [item.title, ...(item.aliases ?? [])];
}

const SCOPE_STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'in', 'into', 'is', 'it', 'of', 'on', 'or', 'the', 'to', 'under', 'using', 'with',
  'advanced', 'basic', 'basics', 'beginner', 'intermediate', 'fundamental', 'fundamentals', 'required', 'needed', 'mandatory', 'must', 'should',
  'work', 'works', 'use', 'uses', 'used', 'handle', 'handles', 'handling', 'support', 'supports', 'service', 'services', 'traffic',
  'va', 'hoac', 'cho', 'trong', 'voi', 've', 'khi', 'can', 'phai', 'bat', 'buoc', 'co', 'ban', 'nen', 'tang', 'nang', 'cao', 'mot', 'lan', 'dung',
]);

function scopeToken(value: string): string {
  if (value === 'streaming' || value === 'streams') return 'stream';
  if (value === 'tuning' || value === 'tuned' || value === 'tunes') return 'tune';
  if (value === 'optimizer' || value === 'optimization' || value === 'optimizing' || value === 'optimized') return 'optim';
  if (value === 'diagnosis' || value === 'diagnose' || value === 'diagnostic') return 'diagnos';
  if (value === 'processing' || value === 'processed' || value === 'processes') return 'process';
  if (value === 'plans') return 'plan';
  if (value === 'queries') return 'query';
  if (value === 'indexes') return 'index';
  if (value.endsWith('ies') && value.length > 4) return `${value.slice(0, -3)}y`;
  if (value.endsWith('s') && value.length > 4 && !value.endsWith('ss')) return value.slice(0, -1);
  return value;
}

function scopeTokens(value: string): Set<string> {
  return new Set((fold(value).match(/[\p{L}\p{N}]+/gu) ?? [])
    .map(scopeToken)
    .filter((token) => token.length > 2 && !SCOPE_STOPWORDS.has(token)));
}

function scopeEvidence(scope: string, item: RoadmapItem): { complete: boolean; related: boolean; excluded: boolean } {
  const requested = scopeTokens(scope);
  const supportFields = [item.content.scope, ...item.content.inScope, ...item.content.outcomes.map((outcome) => outcome.description)];
  const supported = scopeTokens(supportFields.join(' '));
  const overlap = [...requested].filter((token) => supported.has(token)).length;
  const excluded = scopeExplicitlyExcluded(scope, item);
  return {
    complete: requested.size > 0 && overlap === requested.size && !excluded,
    related: overlap > 0 && !excluded,
    excluded,
  };
}

function scopeExplicitlyExcluded(scope: string, item: RoadmapItem): boolean {
  const requested = scopeTokens(scope);
  const normalizedScope = fold(scope).trim();
  return item.content.outOfScope.some((field) => {
    if (fold(field).trim() === normalizedScope) return true;
    const excluded = scopeTokens(field);
    return excluded.size >= 2 && [...excluded].every((token) => requested.has(token));
  });
}

function tokens(value: string): Set<string> {
  return new Set(fold(value).match(/[\p{L}\p{N}+#.]+/gu)?.filter(Boolean) ?? []);
}

const FOUNDATION_SUFFIXES = new Set(['fundamentals', 'fundamental', 'basics', 'basic', 'nen tang', 'co ban']);

function matchItem(label: string, item: RoadmapItem): 'NAME' | 'TITLE' | 'EQUIVALENT' | 'PARTIAL' | null {
  const normalized = fold(label).trim();
  const names = titleNames(item).map(fold);
  if (names.some((field) => field.trim() === normalized)) return 'NAME';
  const equivalentFields = [item.content.scope, ...item.content.inScope, ...item.content.outcomes.map((outcome) => outcome.description)].map(fold);
  if (equivalentFields.some((field) => field.trim() === normalized)) return 'EQUIVALENT';
  const titlePattern = boundaryPattern(normalized);
  if (names.some((field) => {
    titlePattern.lastIndex = 0;
    if (normalized === 'react') {
      const nonNative = field.replace(/\breact\s+native\b/giu, '');
      titlePattern.lastIndex = 0;
      return titlePattern.test(nonNative);
    }
    return titlePattern.test(field);
  })) return 'TITLE';
  const fields = itemText(item).map(fold);
  const labelPattern = boundaryPattern(normalized);
  if (fields.some((field) => labelPattern.test(field))) return 'PARTIAL';
  if (names.some((name) => {
    const canonicalName = name.trim();
    if (!canonicalName || canonicalName.length >= normalized.length
      || ![...tokens(canonicalName)].some((token) => !MATCH_STOPWORDS.has(token))) return false;
    const occurrence = boundaryPattern(canonicalName).exec(normalized);
    return Boolean(occurrence && occurrence.index + occurrence[0].length === normalized.length);
  })) return 'PARTIAL';
  return SKILL_SYNONYMS.some((group) => group.some((term) => fold(term) === normalized)
    && itemText(item).some((field) => group.some((term) => boundaryPattern(fold(term)).test(fold(field))))) ? 'PARTIAL' : null;
}

function findRouteChoices(roadmap: Roadmap): Array<Record<string, string>> | null {
  const choiceSets = roadmap.choiceSets.filter((choice) => choice.candidates.some((candidate) =>
    candidate.kind === 'ITEM' || publicBranch(roadmap, roadmap.branches.find((branch) => branch.id === candidate.branchId)?.id),
  ));
  if (roadmap.choiceSets.some((choice) => choice.required && !choiceSets.some((available) => available.id === choice.id))) return null;
  let choices: Array<Record<string, string>> = [{}];
  for (const set of choiceSets) {
    const candidates = set.candidates.filter((candidate) => candidate.kind === 'ITEM'
      || publicBranch(roadmap, roadmap.branches.find((branch) => branch.id === candidate.branchId)?.id));
    const next = choices.flatMap((current) => candidates.map((candidate) => ({ ...current, [set.id]: candidate.id })));
    choices = next.slice(0, 256);
  }
  return choices;
}

function activeItemIds(roadmap: Roadmap, choices: Record<string, string>): Set<string> {
  const selectedBranchIds = new Set(roadmap.choiceSets.flatMap((set) => {
    const candidate = set.candidates.find((value) => value.id === choices[set.id]);
    return candidate?.kind === 'BRANCH' && publicBranch(roadmap, candidate.branchId) ? [candidate.branchId] : [];
  }));
  return new Set(roadmap.placements.filter((placement) => {
    if (!publicBranch(roadmap, placement.branchId)) return false;
    if (placement.branchId && !selectedBranchIds.has(placement.branchId)) return false;
    if (placement.choiceMembership && choices[placement.choiceMembership.choiceSetId] !== placement.choiceMembership.candidateId) return false;
    return true;
  }).map((placement) => placement.itemId));
}

function evaluateMapping(requirement: CareerRequirement, items: RoadmapItem[]): CareerRequirementMapping {
  if (requirement.negated) return { requirementId: requirement.id, status: 'NEGATED', itemIds: [], reason: 'Tuyên bố này loại trừ kỹ năng.' };
  const hits = items.flatMap((item) => {
    const status = matchItem(requirement.label, item);
    return status ? [{ item, status }] : [];
  });
  if (requirement.scope) {
    const scopedHits = hits.map((hit) => ({ ...hit, evidence: scopeEvidence(requirement.scope!, hit.item) }));
    const fullySupported = scopedHits.filter((hit) => hit.evidence.complete);
    const partiallySupported = scopedHits.filter((hit) => hit.evidence.related && !hit.evidence.complete);
    const exact = fullySupported.filter((hit) => hit.status === 'NAME' || hit.status === 'EQUIVALENT').map((hit) => hit.item.id).sort();
    const completeTitleMatches = fullySupported.filter((hit) => hit.status !== 'NAME' && hit.status !== 'EQUIVALENT').map((hit) => hit.item.id);
    const scopedTitles = [...new Set([...completeTitleMatches, ...partiallySupported.map((hit) => hit.item.id)])].sort();
    if (requirement.ambiguityReason) return { requirementId: requirement.id, status: 'AMBIGUOUS', itemIds: [...new Set([...exact, ...scopedTitles])], reason: requirement.ambiguityReason };
    if (exact.length) return { requirementId: requirement.id, status: 'EXACT', itemIds: [...new Set(exact)], reason: 'Canonical Item name and explicit content support the requested scope.' };
    if (completeTitleMatches.length) return { requirementId: requirement.id, status: 'PARTIAL', itemIds: [...new Set(completeTitleMatches)].sort(), reason: 'Canonical content supports the full scope, but its title is not an exact match.' };
    if (scopedHits.some((hit) => hit.evidence.excluded)) {
      return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'No public Item covers this scope; canonical content marks related scope out of scope.' };
    }
    if (scopedTitles.length) return { requirementId: requirement.id, status: 'PARTIAL', itemIds: scopedTitles, reason: 'Canonical content supports only part of the requested scope or its title is not an exact match.' };
    return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'Canonical content does not provide enough evidence to map this scope.' };
  }
  const nameHits = hits.filter((hit) => hit.status === 'NAME');
  const titleHits = hits.filter((hit) => hit.status === 'TITLE');
  let exactHits = nameHits.length ? nameHits : hits.filter((hit) => hit.status === 'EQUIVALENT');
  if (!exactHits.length && titleHits.length > 1) {
    const foundationHits = titleHits.filter((hit) => {
      const normalizedTitle = fold(hit.item.title).trim();
      return [...FOUNDATION_SUFFIXES].some((suffix) => normalizedTitle.includes(suffix));
    });
    if (foundationHits.length === 1) {
      exactHits = foundationHits;
    }
  }
  const exact = exactHits.map((hit) => hit.item.id).sort();
  const partialHits = titleHits.length ? titleHits : hits.filter((hit) => hit.status === 'PARTIAL');
  const partial = partialHits.map((hit) => hit.item.id).sort();
  if (requirement.ambiguityReason) return { requirementId: requirement.id, status: 'AMBIGUOUS', itemIds: [...new Set([...exact, ...titleHits.map((hit) => hit.item.id), ...hits.filter((hit) => hit.status === 'PARTIAL').map((hit) => hit.item.id)])], reason: requirement.ambiguityReason };
  if (exact.length) return { requirementId: requirement.id, status: 'EXACT', itemIds: [...new Set(exact)], reason: 'Tên hoặc bí danh của Hạng mục công khai khớp với yêu cầu, hoặc phạm vi hay đầu ra tương đương hoàn toàn.' };
  if (partial.length) return { requirementId: requirement.id, status: 'PARTIAL', itemIds: [...new Set(partial)], reason: 'Hạng mục công khai có nội dung liên quan nhưng chưa bao phủ đầy đủ phạm vi yêu cầu.' };
  return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'Không tìm thấy Hạng mục công khai phù hợp.' };
}

function evaluateRouteMapping(requirement: CareerRequirement, items: RoadmapItem[], selected?: CareerConfirmedMapping): CareerRequirementMapping {
  if (!selected || requirement.negated) return evaluateMapping(requirement, items);
  if (selected.status === 'UNSUPPORTED') return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'Người học xác nhận không có Hạng mục công khai phù hợp với yêu cầu này.' };
  const activeIds = new Set(items.map((item) => item.id));
  const itemIds = [...new Set(selected.itemIds.filter((itemId) => activeIds.has(itemId)))].sort();
  if (!itemIds.length) return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'Các Hạng mục công khai do người học chọn không thuộc lộ trình này.' };
  return { requirementId: requirement.id, status: selected.status, itemIds, reason: 'Người học xác nhận các Hạng mục công khai này là lựa chọn phù hợp.' };
}

function requirementGroupKey(requirement: CareerRequirement): string {
  if (requirement.alternativeGroup) return `alternative:${requirement.alternativeGroup}`;
  const label = fold(requirement.label).replace(/[^\p{L}\p{N}+#.]+/gu, ' ').trim();
  const scope = fold(requirement.scope ?? '').replace(/[^\p{L}\p{N}+#.]+/gu, ' ').trim();
  return `skill:${label}\u0000${scope}`;
}

/** Extracts conservative, reviewable technology mentions; it never assigns canonical IDs. */
export function extractCareerMentions(sources: CareerSourceText[], dataset?: RoadmapDataset): CareerRequirement[] {
  if (!Array.isArray(sources) || sources.length > 3) throw new TypeError('At most three career sources are allowed');
  let totalCodePoints = 0;
  let totalBytes = 0;
  const terms = new Set(COMMON_SKILLS);
  for (const item of dataset?.items ?? []) {
    for (const name of titleNames(item)) {
      terms.add(name);
      for (const match of name.matchAll(/\(([^()]*)\)/gu)) terms.add(match[1]!.trim());
    }
    for (const tag of item.tags ?? []) terms.add(tag);
  }
  const results: CareerRequirement[] = [];
  for (const source of sources) {
    if (!source || !['CV', 'JD', 'GOAL'].includes(source.kind) || typeof source.text !== 'string') throw new TypeError('Invalid career source');
    const seen = new Set<string>();
    totalCodePoints += Array.from(source.text).length;
    totalBytes += new TextEncoder().encode(source.text).byteLength;
    if (totalCodePoints > 30_000 || totalBytes > 96 * 1024) throw new RangeError('Career sources exceed the input limit');
    const matches = [...terms].filter((term) => term.trim()).flatMap((term) => {
      const regex = boundaryPattern(term);
      return [...source.text.matchAll(regex)].map((match) => ({ label: match[0], start: match.index ?? 0, end: (match.index ?? 0) + match[0].length }));
    }).sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start) || a.label.localeCompare(b.label));
    const selected: typeof matches = [];
    for (const match of matches) {
      if (selected.some((prior) => match.start < prior.end && prior.start < match.end)) continue;
      if (match.label.toLowerCase() === 'go') {
        const context = source.text.slice(Math.max(0, match.start - 28), match.end + 28);
        if (/\bgo\s+to\b/i.test(context) || /\bgo\s+ahead\b/i.test(context)) continue;
      }
      selected.push(match);
    }
    selected.sort((a, b) => a.start - b.start);
    const separators = selected.slice(0, -1).map((mention, index) => source.text.slice(mention.end, selected[index + 1]!.start));
    const orSeparators = separators.map((between) => /^\s*(?:,\s*)?(?:or|hoặc|\/)(?:\s+|\s*)$/iu.test(between));
    const commaSeparators = separators.map((between) => /^\s*,\s*$/u.test(between));
    const alternatives = new Map<number, string>();
    for (let edge = 0; edge < orSeparators.length; edge += 1) {
      if (!orSeparators[edge] || edge > 0 && orSeparators[edge - 1]) continue;
      let start = edge;
      while (start > 0 && commaSeparators[start - 1]) start -= 1;
      let end = edge;
      while (end + 1 < orSeparators.length && orSeparators[end + 1]) end += 1;
      const group = `${source.kind.toLowerCase()}-${selected[start]!.start}-or`;
      for (let index = start; index <= end + 1; index += 1) alternatives.set(index, group);
    }
    for (let index = 0; index < selected.length; index += 1) {
      const match = selected[index];
      const clause = evidenceClauseBounds(source.text, match.start, match.end);
      const local = fold(source.text.slice(clause.start, clause.end));
      const rawBefore = source.text.slice(Math.max(0, match.start - 45), match.start);
      const rawAfter = source.text.slice(match.end, Math.min(source.text.length, match.end + 45));
      const before = fold(rawBefore);
      const after = fold(rawAfter);
      const canonicalScope = explicitScope(source.text, match.start, match.end, selected[index + 1]?.start);
      const alternativeGroup = alternatives.get(index);
      const evidence = evidenceForSpan(source.kind, source.text, match.start, match.end);
      const negated = evidence.negated;
      const priority: CareerPriority = evidence.evidenceState !== 'EXCLUDED' && evidence.evidenceState !== 'NOT_REQUIRED'
        && evidence.evidenceState !== 'UNKNOWN' && /\b(required|must|mandatory|bat buoc|can phai|phai co)\b/u.test(local)
        ? 'MUST'
        : /\b(nice to have|preferred|a plus|loi the|uu tien|khuyen khich)\b/u.test(local) ? 'NICE' : 'UNSPECIFIED';
      const ambiguityReason = match.label.toLowerCase() === 'go' ? '“Go” có thể là một từ tiếng Anh thông dụng; hãy xác nhận đây là ngôn ngữ lập trình Go.' : undefined;
      const statementType: CareerStatementType = source.kind === 'CV' ? 'CLAIM' : source.kind === 'JD' ? 'REQUIREMENT' : 'GOAL';
      const result: CareerRequirement = {
        id: `${source.kind.toLowerCase()}-${match.start}-${fold(match.label).replace(/[^a-z0-9]+/g, '-')}`,
        label: match.label,
        sourceKind: source.kind,
        sourceText: match.label,
        start: match.start,
        end: match.end,
        priority,
        negated,
        evidenceState: evidence.evidenceState,
        evidenceContext: evidence.evidenceContext,
        ...(alternativeGroup ? { alternativeGroup } : {}),
        ...(canonicalScope ? { scope: canonicalScope } : {}),
        statementType,
        intent: 'UNDECIDED',
        confirmed: false,
        origin: 'EXTRACTED',
        ...(ambiguityReason ? { ambiguityReason } : {}),
      };
      const duplicateKey = [result.sourceKind, fold(result.label).replace(/[^\p{L}\p{N}+#.]+/gu, ' ').trim(), result.scope ?? '', result.priority, result.negated, result.alternativeGroup ?? ''].join('\u0000');
      if (seen.has(duplicateKey)) continue;
      seen.add(duplicateKey);
      results.push(result);
      if (results.length > 100) throw new RangeError('Career source contains too many skill mentions');
    }
  }
  return results;
}

/** Deterministically maps confirmed intent to public Items and ranks feasible public routes. */
export async function matchCareerRoadmaps(dataset: RoadmapDataset, input: CareerMatchInput): Promise<CareerMatchResult> {
  if (!input || !Array.isArray(input.requirements) || input.requirements.length > 100
    || input.mappings !== undefined && (!Array.isArray(input.mappings) || input.mappings.length > 100)) throw new TypeError('Invalid career requirements');
  const requirements = input.requirements;
  const requirementIds = new Set<string>();
  for (const requirement of requirements) {
    if (!requirement || typeof requirement.id !== 'string' || !requirement.id.trim() || requirement.id.length > 128 || requirementIds.has(requirement.id)) {
      throw new TypeError('Only confirmed learn or review requirements can be matched');
    }
    requirementIds.add(requirement.id);
  }
  if (requirements.some((requirement) => typeof requirement.label !== 'string' || !requirement.label.trim() || requirement.label.length > 200
    || requirement.scope !== undefined && (typeof requirement.scope !== 'string' || requirement.scope.length > 500)
    || requirement.evidenceState !== undefined && !['ASSERTED', 'UNKNOWN', 'NOT_REQUIRED', 'EXCLUDED'].includes(requirement.evidenceState)
    || requirement.evidenceContext !== undefined && (typeof requirement.evidenceContext !== 'string' || requirement.evidenceContext.length > 240)
    || requirement.confirmed !== true || !['LEARN', 'REVIEW'].includes(requirement.intent) || !['MUST', 'NICE', 'UNSPECIFIED'].includes(requirement.priority))) {
    throw new TypeError('Only confirmed learn or review requirements can be matched');
  }
  const publicItemIds = new Set(dataset.roadmaps.filter(publicRoadmap).flatMap((roadmap) => roadmap.placements
    .filter((placement) => publicBranch(roadmap, placement.branchId)).map((placement) => placement.itemId)));
  const candidateItems = dataset.items.filter((item) => publicItemIds.has(item.id));
  const supplied = new Map<string, CareerConfirmedMapping>();
  for (const mapping of input.mappings ?? []) {
    if (!mapping || !requirements.some((requirement) => requirement.id === mapping.requirementId) || supplied.has(mapping.requirementId)
      || !['EXACT', 'PARTIAL', 'AMBIGUOUS', 'UNSUPPORTED'].includes(mapping.status)
      || !Array.isArray(mapping.itemIds) || mapping.itemIds.length > 20 || new Set(mapping.itemIds).size !== mapping.itemIds.length
      || mapping.itemIds.some((itemId) => typeof itemId !== 'string' || !publicItemIds.has(itemId))
      || mapping.status === 'UNSUPPORTED' && mapping.itemIds.length > 0
      || mapping.status !== 'UNSUPPORTED' && mapping.itemIds.length === 0) throw new TypeError('Invalid confirmed career mapping');
    supplied.set(mapping.requirementId, mapping);
  }
  const mappings = requirements.map((requirement) => {
    const selected = supplied.get(requirement.id);
    if (!selected) return evaluateMapping(requirement, candidateItems);
    if (requirement.negated) return evaluateMapping(requirement, candidateItems);
    return {
      requirementId: requirement.id,
      status: selected.status,
      itemIds: [...new Set(selected.itemIds)].sort(),
      reason: selected.status === 'UNSUPPORTED' ? 'Người học xác nhận không có Hạng mục công khai phù hợp với yêu cầu này.' : 'Người học xác nhận các Hạng mục công khai này là lựa chọn phù hợp.',
    };
  });
  const mappingById = new Map(mappings.map((mapping) => [mapping.requirementId, mapping]));
  const recommendations: CareerRoadmapRecommendation[] = [];
  for (const roadmap of dataset.roadmaps.filter(publicRoadmap)) {
    const choices = findRouteChoices(roadmap);
    if (!choices) continue;
    const routes = choices.map((selection) => {
      const active = activeItemIds(roadmap, selection);
      const routeItems = candidateItems.filter((item) => active.has(item.id));
      const routeMappings = requirements.map((requirement) => evaluateRouteMapping(requirement, routeItems, supplied.get(requirement.id)));
      const routeMappingById = new Map(routeMappings.map((mapping) => [mapping.requirementId, mapping]));
      const demand = requirements.filter((requirement) => !requirement.negated && requirement.intent !== 'UNDECIDED');
      const groupWeights = new Map<string, number>();
      for (const requirement of demand) {
        const key = requirementGroupKey(requirement);
        groupWeights.set(key, Math.max(groupWeights.get(key) ?? 0, weight(requirement.priority)));
      }
      const matchedGroups = new Map<string, number>();
      for (const requirement of demand) {
        const status = routeMappingById.get(requirement.id)?.status;
        const covered = status === 'EXACT' ? weight(requirement.priority) : status === 'PARTIAL' ? weight(requirement.priority) / 2 : 0;
        const key = requirementGroupKey(requirement);
        matchedGroups.set(key, Math.max(matchedGroups.get(key) ?? 0, covered));
      }
      const matchedWeight = [...matchedGroups.values()].reduce((sum, current) => sum + current, 0);
      const totalWeight = [...groupWeights.values()].reduce((sum, current) => sum + current, 0);
      const mustCovered = new Set(demand.filter((requirement) => requirement.priority === 'MUST' && routeMappingById.get(requirement.id)?.status === 'EXACT').map(requirementGroupKey)).size;
      const mustMatchedWeight = demand.filter((requirement) => requirement.priority === 'MUST').reduce((sum, requirement) => {
        const status = routeMappingById.get(requirement.id)?.status;
        const covered = status === 'EXACT' ? weight(requirement.priority) : status === 'PARTIAL' ? weight(requirement.priority) / 2 : 0;
        return sum + covered;
      }, 0);
      const routeByRequirementId = new Map(routeMappings.map((mapping) => [mapping.requirementId, mapping]));
      const coveredGroups = new Set(requirements.filter((requirement) => routeByRequirementId.get(requirement.id)?.status === 'EXACT').map(requirementGroupKey));
      const baseItemIds = new Set(roadmap.placements.map((placement) => placement.itemId));
      const supplemental = new Set<string>();
      for (const requirement of requirements) {
        const baseMapping = routeByRequirementId.get(requirement.id);
        if (baseMapping?.status === 'EXACT' || coveredGroups.has(requirementGroupKey(requirement))) continue;
        const selected = supplied.get(requirement.id);
        const candidate = mappingById.get(requirement.id);
        const canSuggest = selected ? selected.status === 'EXACT' || selected.status === 'PARTIAL' : candidate?.status === 'EXACT' || candidate?.status === 'PARTIAL';
        if (canSuggest) for (const itemId of selected?.itemIds ?? candidate?.itemIds ?? []) {
          if (!active.has(itemId) && !baseItemIds.has(itemId) && publicItemIds.has(itemId)) supplemental.add(itemId);
        }
      }
      return { routeMappings, matchedWeight, totalWeight, mustCovered, mustMatchedWeight, supplemental, selectedChoices: selection, selectionKey: Object.entries(selection).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}:${value}`).join('|') };
    }).sort((a, b) => {
      const score = (route: typeof a) => route.totalWeight ? route.matchedWeight / route.totalWeight : 0;
      return score(b) - score(a) || b.mustCovered - a.mustCovered || a.supplemental.size - b.supplemental.size || a.selectionKey.localeCompare(b.selectionKey);
    });
    const best = routes[0];
    if (!best || best.totalWeight === 0 || best.matchedWeight === 0) continue;
    const itemIds = [...best.supplemental].sort();
    recommendations.push({
      roadmapId: roadmap.id,
      title: roadmap.title,
      matchedWeight: best.matchedWeight,
      totalWeight: best.totalWeight,
      mustMatchedWeight: best.mustMatchedWeight,
      mappings: best.routeMappings,
      selectedChoices: best.selectedChoices,
      expectedMapping: { itemIds, fingerprint: await careerCatalogFingerprint(dataset, roadmap.id, itemIds) },
    });
  }
  recommendations.sort((a, b) => b.matchedWeight / b.totalWeight - a.matchedWeight / a.totalWeight
    || (b.mustMatchedWeight ?? 0) - (a.mustMatchedWeight ?? 0)
    || b.matchedWeight - a.matchedWeight
    || a.expectedMapping.itemIds.length - b.expectedMapping.itemIds.length
    || a.roadmapId.localeCompare(b.roadmapId));
  const selectedRecommendations = recommendations.slice(0, 3);
  // Preserve the independent catalog mapping while recommendation mappings show feasible route coverage.
  return { requirements, mappings: requirements.map((requirement) => mappingById.get(requirement.id)!), recommendations: selectedRecommendations };
}

/** Save revalidates new mappings without blocking on existing base Item content edits. */
export async function careerCatalogFingerprint(dataset: RoadmapDataset, baseRoadmapId: string, itemIds: string[], scope: 'CREATE' | 'SAVE' = 'CREATE'): Promise<string> {
  const base = dataset.roadmaps.find((roadmap) => roadmap.id === baseRoadmapId && publicRoadmap(roadmap));
  if (!base || !Array.isArray(itemIds)) throw new TypeError('Base roadmap is not public');
  const publicItemIds = new Set(dataset.roadmaps.filter(publicRoadmap).flatMap((roadmap) => roadmap.placements.map((placement) => placement.itemId)));
  const selectedIds = [...new Set([...(scope === 'CREATE' ? base.placements.map((placement) => placement.itemId) : []), ...itemIds])].sort();
  if (itemIds.some((itemId) => !publicItemIds.has(itemId)) || selectedIds.some((itemId) => !publicItemIds.has(itemId))) throw new TypeError('Selected Item is not public');
  const items = selectedIds.map((id) => {
    const item = dataset.items.find((candidate) => candidate.id === id);
    if (!item) throw new TypeError('Selected public Item is unavailable');
    return { id: item.id, title: item.title, aliases: [...(item.aliases ?? [])].sort(), tags: [...(item.tags ?? [])].sort(), content: {
      scope: item.content.scope,
      inScope: [...item.content.inScope].sort(),
      outOfScope: [...item.content.outOfScope].sort(),
      outcomes: [...item.content.outcomes].map(({ id: outcomeId, description }) => ({ id: outcomeId, description })).sort((a, b) => a.id.localeCompare(b.id)),
    } };
  });
  const projection = {
    base: {
      id: base.id,
      scope: {
        audience: base.scope.audience,
        inScope: [...base.scope.inScope].sort(),
        outOfScope: [...base.scope.outOfScope].sort(),
        entryAssumptions: [...base.scope.entryAssumptions].sort(),
        outcomes: [...base.scope.outcomes].map(({ id, description }) => ({ id, description })).sort((a, b) => a.id.localeCompare(b.id)),
      },
      groups: [...base.groups].map(({ id, title, order, parentId }) => ({ id, title, order, parentId: parentId ?? null })).sort((a, b) => a.id.localeCompare(b.id)),
      branches: [...base.branches].map(({ id, choiceSetId, status, scope }) => ({ id, choiceSetId, status, scope: {
        audience: scope.audience, inScope: [...scope.inScope].sort(), outOfScope: [...scope.outOfScope].sort(),
        entryAssumptions: [...scope.entryAssumptions].sort(), outcomes: [...scope.outcomes].map(({ id: outcomeId, description }) => ({ id: outcomeId, description })).sort((a, b) => a.id.localeCompare(b.id)),
      } })).sort((a, b) => a.id.localeCompare(b.id)),
      choiceSets: [...base.choiceSets].map(({ id, required, candidates }) => ({ id, required, candidates: [...candidates].sort((a, b) => a.id.localeCompare(b.id)) })).sort((a, b) => a.id.localeCompare(b.id)),
      placements: [...base.placements].map(({ id, itemId, groupId, order, importance, context, branchId, choiceMembership }) => ({ id, itemId, groupId, order, importance, context, branchId: branchId ?? null, choiceMembership: choiceMembership ?? null })).sort((a, b) => a.id.localeCompare(b.id)),
      relations: [...base.relations].map((relation) => ({ ...relation })).sort((a, b) => a.id.localeCompare(b.id)),
    },
    items,
  };
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(projection)));
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
}
