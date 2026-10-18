import type { Roadmap, RoadmapDataset, RoadmapItem } from './roadmap.js';

export type CareerSourceKind = 'CV' | 'JD' | 'GOAL';
export type CareerPriority = 'MUST' | 'NICE' | 'UNSPECIFIED';
export type CareerStatementType = 'CLAIM' | 'REQUIREMENT' | 'GOAL';
export type CareerIntent = 'LEARN' | 'REVIEW' | 'UNDECIDED';
export type CareerMappingStatus = 'EXACT' | 'PARTIAL' | 'AMBIGUOUS' | 'UNSUPPORTED' | 'NEGATED';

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
  provider: string;
  model: string;
  termsVersion: string;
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
    id: string;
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

function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en-US');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function boundaryPattern(term: string): RegExp {
  const body = escapeRegExp(term.trim()).replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])`, 'giu');
}

function clauseAround(text: string, start: number, end: number): string {
  const left = Math.max(text.lastIndexOf(';', start), text.lastIndexOf('\n', start), text.lastIndexOf('!', start), text.lastIndexOf('?', start), text.lastIndexOf('.', start)) + 1;
  const candidates = [';', '\n', '!', '?', '.'].map((char) => text.indexOf(char, end)).filter((index) => index >= 0);
  let clauseStart = left;
  let clauseEnd = candidates.length ? Math.min(...candidates) : text.length;
  const sentence = text.slice(left, clauseEnd);
  for (const match of sentence.matchAll(/,\s*(?:but|however|yet|while|whereas|although|though|nevertheless|still|nhưng|tuy nhiên)\s+/giu)) {
    const boundary = left + (match.index ?? 0);
    const afterConnector = boundary + match[0].length;
    if (afterConnector <= start) clauseStart = afterConnector;
    else if (boundary >= end) {
      clauseEnd = boundary;
      break;
    }
  }
  return text.slice(clauseStart, clauseEnd);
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

function scopeSupported(scope: string, item: RoadmapItem): boolean {
  const pattern = boundaryPattern(fold(scope));
  if (item.content.outOfScope.some((field) => {
    pattern.lastIndex = 0;
    return pattern.test(fold(field));
  })) return false;
  return [item.content.scope, ...item.content.inScope, ...item.content.outcomes.map((outcome) => outcome.description)].some((field) => {
    pattern.lastIndex = 0;
    return pattern.test(fold(field));
  });
}

function tokens(value: string): Set<string> {
  return new Set(fold(value).match(/[\p{L}\p{N}+#.]+/gu)?.filter(Boolean) ?? []);
}

function matchItem(label: string, item: RoadmapItem): 'NAME' | 'TITLE' | 'EQUIVALENT' | 'PARTIAL' | null {
  const normalized = fold(label).trim();
  const names = titleNames(item).map(fold);
  if (names.some((field) => field.trim() === normalized)) return 'NAME';
  const equivalentFields = [item.content.scope, ...item.content.inScope, ...item.content.outcomes.map((outcome) => outcome.description)].map(fold);
  if (equivalentFields.some((field) => field.trim() === normalized)) return 'EQUIVALENT';
  const titlePattern = boundaryPattern(normalized);
  if (names.some((field) => {
    titlePattern.lastIndex = 0;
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

function findRouteChoices(roadmap: Roadmap): Array<Record<string, string>> {
  const choiceSets = roadmap.choiceSets.filter((choice) => choice.candidates.some((candidate) =>
    candidate.kind === 'ITEM' || publicBranch(roadmap, roadmap.branches.find((branch) => branch.id === candidate.branchId)?.id),
  ));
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
  const nameHits = hits.filter((hit) => hit.status === 'NAME');
  const titleHits = hits.filter((hit) => hit.status === 'TITLE');
  const exactHits = nameHits.length ? nameHits : hits.filter((hit) => hit.status === 'EQUIVALENT');
  const exact = exactHits.filter((hit) => !requirement.scope || scopeSupported(requirement.scope, hit.item)).map((hit) => hit.item.id).sort();
  const scopedButPartial = exactHits.filter((hit) => requirement.scope && !scopeSupported(requirement.scope, hit.item)).map((hit) => hit.item.id).sort();
  const partialHits = titleHits.length ? titleHits : hits.filter((hit) => hit.status === 'PARTIAL');
  const partial = partialHits.map((hit) => hit.item.id).sort();
  if (requirement.ambiguityReason) return { requirementId: requirement.id, status: 'AMBIGUOUS', itemIds: [...new Set([...exact, ...titleHits.map((hit) => hit.item.id), ...hits.filter((hit) => hit.status === 'PARTIAL').map((hit) => hit.item.id)])], reason: requirement.ambiguityReason };
  if (exact.length) return { requirementId: requirement.id, status: 'EXACT', itemIds: [...new Set(exact)], reason: 'Tên hoặc bí danh của Hạng mục công khai khớp với yêu cầu, hoặc phạm vi hay đầu ra tương đương hoàn toàn.' };
  if (partial.length || scopedButPartial.length) return { requirementId: requirement.id, status: 'PARTIAL', itemIds: [...new Set(scopedButPartial.length ? scopedButPartial : partial)], reason: 'Hạng mục công khai có nội dung liên quan nhưng chưa bao phủ đầy đủ phạm vi yêu cầu.' };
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
      const local = fold(clauseAround(source.text, match.start, match.end));
      const rawBefore = source.text.slice(Math.max(0, match.start - 45), match.start);
      const rawAfter = source.text.slice(match.end, Math.min(source.text.length, match.end + 45));
      const before = fold(rawBefore);
      const after = fold(rawAfter);
      const scope = rawBefore.match(/(?:^|\s)(advanced|nâng cao|nang cao)\s+$/iu)?.[1]
        ?? rawAfter.match(/^\s*(advanced|nâng cao|nang cao)(?![\p{L}\p{N}_])/iu)?.[1];
      const alternativeGroup = alternatives.get(index);
      const groupIndexes = alternativeGroup ? [...alternatives.keys()].filter((mentionIndex) => alternatives.get(mentionIndex) === alternativeGroup).sort((a, b) => a - b) : [];
      const firstGroupMention = selected[groupIndexes[0] ?? index];
      const lastGroupMention = selected[groupIndexes.at(-1) ?? index];
      const beforeGroup = fold(source.text.slice(Math.max(0, firstGroupMention.start - 45), firstGroupMention.start));
      const afterGroup = fold(source.text.slice(lastGroupMention.end, Math.min(source.text.length, lastGroupMention.end + 45)));
      const sharedNegation = Boolean(alternativeGroup && (/(?:\bno\s+(?:(?:requirement|need|require|use|using|for)\s*){0,3})$/u.test(beforeGroup)
        || /\bkhong\s+(?:yeu cau|can|su dung|dung)\s*$/u.test(beforeGroup)
        || /^\s*(?:is\s+)?not\s+(?:required|needed)|^\s*khong\s+(?:yeu cau|can)\b/u.test(afterGroup)));
      const notMandatory = /\b(?:not\s+(?:required|mandatory)|khong\s+bat buoc)\b/u.test(local);
      const negated = sharedNegation || (!notMandatory && (/(?:\bnot\s+(?:required|needed|need|use|using)?\s*|\bno\s+(?:need|requirement|require|use)?\s*|\bwithout\s*|\bkhong\s+(?:can|yeu cau|su dung|dung)?\s*)$/u.test(before)
        || /^\s*(?:is\s+)?(?:not\s+(?:required|needed)|khong\s+(?:can|yeu cau))/u.test(after)));
      const priority: CareerPriority = !negated && !notMandatory && /\b(required|must|mandatory|bat buoc|can phai|phai co)\b/u.test(local)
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
        ...(alternativeGroup ? { alternativeGroup } : {}),
        ...(scope ? { scope } : {}),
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
    const routes = (choices.length ? choices : [{}]).map((selection) => {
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
      const routeByRequirementId = new Map(routeMappings.map((mapping) => [mapping.requirementId, mapping]));
      const coveredGroups = new Set(requirements.filter((requirement) => routeByRequirementId.get(requirement.id)?.status === 'EXACT').map(requirementGroupKey));
      const baseItemIds = new Set(roadmap.placements.map((placement) => placement.itemId));
      const supplemental = new Set<string>();
      for (const requirement of requirements) {
        const baseMapping = routeByRequirementId.get(requirement.id);
        if (baseMapping?.status === 'EXACT' || coveredGroups.has(requirementGroupKey(requirement))) continue;
        const selected = supplied.get(requirement.id);
        const candidate = mappingById.get(requirement.id);
        const canSuggest = selected ? selected.status === 'EXACT' || selected.status === 'PARTIAL' : candidate?.status === 'EXACT';
        if (canSuggest) for (const itemId of selected?.itemIds ?? candidate?.itemIds ?? []) {
          if (!active.has(itemId) && !baseItemIds.has(itemId) && publicItemIds.has(itemId)) supplemental.add(itemId);
        }
      }
      return { routeMappings, matchedWeight, totalWeight, mustCovered, supplemental, selectedChoices: selection, selectionKey: Object.entries(selection).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}:${value}`).join('|') };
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
      mappings: best.routeMappings,
      selectedChoices: best.selectedChoices,
      expectedMapping: { itemIds, fingerprint: await careerCatalogFingerprint(dataset, roadmap.id, itemIds) },
    });
  }
  recommendations.sort((a, b) => b.matchedWeight / b.totalWeight - a.matchedWeight / a.totalWeight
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
