import type { Roadmap, RoadmapDataset, RoadmapItem } from './roadmap.js';
import type { CareerSkillSelection } from './career-skill-composition.js';
import type { CareerNativeDraft } from './personal-roadmap.js';
import type { BackupConsentProfile } from './ai-harness.js';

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
  origin?: 'EXTRACTED' | 'USER_ADDED' | 'AI_CANDIDATE';
  exposure?: 'PRACTICE' | 'WORK';
  ambiguityReason?: string;
}

export interface CareerMatchInput {
  requirements: CareerRequirement[];
  version?: 2;
  sourceRevision?: number;
  mappings?: CareerConfirmedMapping[];
  preferredSourceRoadmapId?: string;
  roleHints?: CareerRoleHint[];
  inferredRole?: CareerRoleHint;
}

export interface CareerProviderConsent {
  accepted: true;
  provider: 'gemini' | 'groq' | 'deepseek' | 'vibi' | 'openai-compatible';
  model: string;
  termsVersion: string;
  reviewedRedacted: true;
  dataRightsConfirmed: true;
  sourceRevision?: number;
  publicJdSha256?: string;
  profileVersion?: string;
  backupConsent?: { accepted: true; profileVersion: string; termsVersion: string };
}

export interface CareerRoadmapGenerationInput {
  requestId: string; title: string; skills: CareerSkillSelection[]; careerDraft: CareerNativeDraft;
  sourceFingerprint: string; draftFingerprint: string;
  constraints?: { weeks?: number; hoursPerWeek?: number };
  consent: CareerProviderConsent & { profileVersion: string };
}
export interface CareerRoadmapGenerationResult {
  requestId: string; proposal: { title: string; skills: CareerSkillSelection[]; careerDraft: CareerNativeDraft };
  provider: { used: true; model: string };
}

export interface CareerAnalysisInput {
  sources: CareerSourceText[];
  version?: 2;
  sourceRevision?: number;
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
  slug?: string;
  limitedSearch?: boolean;
  breakdown?: { labels: string[]; status: CareerMappingStatus; points: number; weight: number; itemIds: string[]; hasCatalogContent?: boolean }[];
  roleRelevanceScore?: number;
  contentCoveragePercent?: number;
  matchReasons?: string[];
  missingHighlights?: string[];
}

export interface CareerMatchResult {
  requirements: CareerRequirement[];
  mappings: CareerRequirementMapping[];
  recommendations: CareerRoadmapRecommendation[];
  sourceRevision?: number;
}

export type CareerProviderStatus = 'OFF' | 'FALLBACK' | 'USED';
export interface CareerProviderResult {
  requested: boolean;
  used: boolean;
  status: CareerProviderStatus;
  reason?: string;
}

export type CareerDocumentAssessmentStatus = 'VALID' | 'NOT_CV_JD' | 'OUT_OF_DOMAIN' | 'INSUFFICIENT_CONTENT';
export interface CareerDocumentAssessment {
  valid: boolean;
  status: CareerDocumentAssessmentStatus;
  message: string;
  detectedDomain?: string;
}

export interface CareerStageSuggestion {
  title: string;
  skillLabels: string[];
}

export interface CareerAnalysisResult {
  requirements: CareerRequirement[];
  provider: CareerProviderResult;
  version?: 2;
  sourceRevision?: number;
  catalogAvailable?: boolean;
  skills?: CareerReviewedSkill[];
  roleHints?: CareerRoleHint[];
  inferredRole?: CareerRoleHint;
  documentAssessment?: CareerDocumentAssessment;
  stageSuggestions?: CareerStageSuggestion[];
  learningOrder?: string[];
  evidenceAnalysis?: CareerEvidenceAnalysis[];
}

export type CareerEvidenceContext = 'LISTED' | 'LEARNING' | 'IMPLEMENTED' | 'OPERATED' | 'NO_EXPERIENCE' | 'LIMITED' | 'WANTS_TO_LEARN'
  | 'PRIMARY_DUTY' | 'MUST' | 'NICE' | 'ALTERNATIVE' | 'UNCLEAR';
export type CareerEvidenceRecommendation = 'CONFIRM' | 'ASK_LEARNER' | 'LEARN_FIRST' | 'REVIEW_IF_WANTED' | 'LOWER_PRIORITY' | 'ABSTAIN';
export interface CareerEvidenceAnalysis {
  requirementId: string;
  sourceIndex: number;
  start: number;
  end: number;
  context: CareerEvidenceContext;
  recommendation: CareerEvidenceRecommendation;
  suggestedTopic?: string;
}

export type CareerSkillCategory = 'LANGUAGE' | 'FRAMEWORK_RUNTIME' | 'DATABASE' | 'CLOUD_DEVOPS' | 'TOOLS' | 'AI_DATA' | 'KNOWLEDGE' | 'OTHER';
export type CareerGap = 'CV_ONLY' | 'JD_ONLY' | 'EVIDENCED' | 'MISSING' | 'REVIEW' | 'MANUAL';
export interface CareerReviewedSkill {
  skillKey: string;
  label: string;
  category: CareerSkillCategory;
  confidence: 'VERIFIED_ALIAS' | 'REVIEW_REQUIRED' | 'USER_CONFIRMED';
  gap: CareerGap;
  evidence: CareerRequirement[];
}

export interface CareerRoleHint {
  kind: 'CV' | 'JD';
  title: string;
  company?: string;
}

export interface CareerScopeReference {
  terms: string[];
  unmapped: boolean;
  level?: 'BASIC' | 'ADVANCED';
}

export interface CareerCapabilities {
  featureEnabled?: boolean;
  provider: {
    id: 'disabled' | 'groq' | 'deepseek' | 'vibi' | 'openai-compatible';
    name: string;
    model: string;
    configured: boolean;
    consentTermsAvailable: boolean;
    consentTermsVersion: string;
    consentDisclosure: string;
    publicJdEnabled?: boolean;
    aiAnalysisEnabled?: boolean;
    profileVersion?: string;
    backupConsentProfile?: BackupConsentProfile;
  };
}

const COMMON_SKILLS = [
  'JavaScript', 'TypeScript', 'Node.js', 'Node', 'C++', 'C#', '.NET', 'SQL', 'Redis', 'Kotlin', 'Java', 'Golang', 'Go',
  'Python', 'Rust', 'Ruby', 'Ruby on Rails', 'Rails', 'PHP', 'Laravel', 'Scala', 'Elixir', 'Swift', 'Flutter',
  'PostgreSQL', 'MySQL', 'MongoDB', 'SQLite', 'Oracle', 'SQL Server', 'DynamoDB', 'Cassandra', 'ClickHouse',
  'Docker Compose', 'Docker', 'Kubernetes', 'K8s', 'React Native', 'React', 'React.js', 'Vue', 'Vue.js', 'Angular', 'Svelte', 'Nuxt.js',
  'Spring Boot', 'Spring', 'Kafka', 'Terraform', 'AWS', 'Azure', 'GCP', 'GraphQL', 'gRPC', 'WebSockets', 'HTTP', 'REST API',
  'OAuth 2.0', 'JWT', 'Git', 'GitHub Actions', 'GitLab CI', 'Jenkins', 'Helm', 'ArgoCD', 'Prometheus', 'Grafana',
  'Playwright', 'Linux', 'Bash', 'CI/CD', 'RabbitMQ', 'Next.js', 'NestJS', 'Express', 'Express.js', 'Fastify', 'Django', 'FastAPI', 'Flask',
  'HTML', 'HTML5', 'CSS', 'CSS3', 'Tailwind CSS', 'Sass', 'Webpack', 'Vite', 'Ansible', 'Nginx',
  'Apache Spark', 'Spark', 'Apache Airflow', 'dbt', 'Snowflake', 'BigQuery', 'Elasticsearch', 'Microservices', 'System Design',
  'Machine Learning', 'Deep Learning', 'NLP', 'Computer Vision', 'PyTorch', 'TensorFlow', 'Scikit-learn', 'Pandas', 'NumPy', 'ETL',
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

const CAREER_SKILL_CATEGORIES: Record<Exclude<CareerSkillCategory, 'OTHER'>, string[]> = {
  LANGUAGE: ['JavaScript', 'TypeScript', 'Java', 'Kotlin', 'Go', 'Python', 'Rust', 'Ruby', 'Scala', 'Elixir', 'C++', 'C#', 'SQL', 'Bash', 'HTML', 'CSS', 'Swift', 'PHP'],
  FRAMEWORK_RUNTIME: ['React Native', 'React', 'Node.js', 'Vue', 'Angular', 'Svelte', 'Nuxt.js', 'Spring Boot', 'Spring', '.NET', 'Next.js', 'NestJS', 'Express', 'Fastify', 'Django', 'FastAPI', 'Flask', 'Ruby on Rails', 'Laravel', 'Flutter', 'Tailwind CSS', 'Sass'],
  DATABASE: ['Redis', 'PostgreSQL', 'MySQL', 'MongoDB', 'SQLite', 'Oracle', 'SQL Server', 'DynamoDB', 'Cassandra', 'ClickHouse', 'Elasticsearch'],
  CLOUD_DEVOPS: ['Docker', 'Docker Compose', 'Kubernetes', 'Terraform', 'AWS', 'Azure', 'GCP', 'Ansible', 'CI/CD', 'GitHub Actions', 'GitLab CI', 'Jenkins', 'Helm', 'ArgoCD', 'Prometheus', 'Grafana', 'Linux', 'Nginx'],
  TOOLS: ['Git', 'Webpack', 'Vite', 'Playwright', 'Kafka', 'Kafka Connect', 'Kafka Streams', 'RabbitMQ', 'gRPC', 'WebSockets', 'OAuth 2.0', 'JWT'],
  AI_DATA: ['Apache Spark', 'Apache Airflow', 'dbt', 'Snowflake', 'BigQuery', 'ETL', 'Machine Learning', 'Deep Learning', 'NLP', 'Computer Vision', 'PyTorch', 'TensorFlow', 'Scikit-learn', 'Pandas', 'NumPy', 'Prompt Engineering', 'LLM', 'RAG', 'Text Embeddings', 'Vector Database'],
  KNOWLEDGE: ['GraphQL', 'HTTP', 'REST API', 'Microservices', 'System Design'],
};
const CAREER_ALIAS_GROUPS = [
  ['Node.js', 'NodeJS', 'Node JS', 'Node'], ['Kafka', 'Apache Kafka'], ['React Native', 'React-Native'],
  ['React', 'React.js', 'ReactJS'], ['Vue', 'Vue.js', 'VueJS'], ['Express', 'Express.js', 'ExpressJS'],
  ['Ruby on Rails', 'Rails'], ['HTML', 'HTML5'], ['CSS', 'CSS3'], ['PyTorch', 'Torch'],
  ['PostgreSQL', 'Postgres'], ['Kubernetes', 'K8s'], ['Go', 'Golang', 'Go (Golang)'], ['Next.js', 'NextJS'], ['NestJS', 'Nest.js'],
  ['Tailwind CSS', 'Tailwind'], ['Apache Spark', 'Spark'], ['Text Embeddings', 'Embeddings'],
  ['RAG', 'Retrieval-Augmented Generation', 'Hệ thống RAG (Retrieval-Augmented Generation)'],
  ['Machine Learning', 'Học máy (Machine Learning)', 'Học máy'],
  ['Deep Learning', 'Học sâu với PyTorch (Deep Learning)'],
  ['AWS', 'Amazon Web Services (AWS)', 'Amazon Web Services'],
  ['Git', 'Git và GitHub'],
  ['System Design', 'Thiết kế Hệ thống (System Design)'],
  ...SKILL_SYNONYMS.slice(0, 2),
];

const careerLookup = (value: string) => fold(value.normalize('NFKC')).trim().replace(/\s+/gu, ' ');
const careerAliasKeys = new Map(CAREER_ALIAS_GROUPS.flatMap((group) => group.map((name) => [careerLookup(name), careerLookup(group[0]!)] as const)));
const careerKnownIdentities = new Map(Object.entries(CAREER_SKILL_CATEGORIES).flatMap(([category, names]) => names.map((label) => {
  const skillKey = careerLookup(label);
  return [skillKey, { skillKey, label, category: category as CareerSkillCategory }] as const;
})));

export function careerSkillIdentity(label: string): { skillKey: string; label: string; category: CareerSkillCategory } {
  const key = careerLookup(label);
  const skillKey = careerAliasKeys.get(key) ?? key;
  return careerKnownIdentities.get(skillKey) ?? { skillKey, label: label.normalize('NFKC').trim().replace(/\s+/gu, ' '), category: 'OTHER' };
}

export function validCareerSkillLabel(label: unknown): label is string {
  return typeof label === 'string' && label.length <= 100 && /^[\p{L}\p{N}.][\p{L}\p{M}\p{N} .+#/():&,’'`–—-]*$/u.test(label) && /\p{L}/u.test(label);
}

export function careerRoleHints(sources: CareerSourceText[]): CareerRoleHint[] {
  return sources.flatMap(({ kind, text }) => {
    if (kind === 'GOAL') return [];
    const lines = text.split(/\r?\n/u).slice(0, 12).map((line) => line.trim()).filter(Boolean);
    const explicit = lines.map((line) => /^(?:role|job title|position|vị trí|chức danh)\s*:\s*(.+)$/iu.exec(line)?.[1]).find(Boolean);
    const rawValue = explicit ?? lines[0];
    const headCandidate = !explicit && rawValue?.includes(':') ? rawValue.split(':')[0]!.trim() : rawValue;
    const clauseHead = headCandidate?.split(/[.;!?]/u)[0]?.trim();
    const value = explicit
      ? clauseHead
      : clauseHead?.replace(/\s+(?:must|should|need(?:s)?|require(?:s)?|asks?\s+for|will|uses?|cần|phải|yêu\s+cầu)\b.*$/iu, '').trim();
    if (!value || value.length > 125) return [];
    const [title, appendedCompany] = value.split(/\s+(?:at|tại)\s+/iu, 2);
    if (!validCareerSkillLabel(title) || !/\b(?:developer|engineer|architect|analyst|designer|tester|devops)\b|lập trình viên|kỹ sư/iu.test(title)) return [];
    const company = kind === 'JD' ? appendedCompany ?? lines.map((line) => /^(?:company|công ty)\s*:\s*(.+)$/iu.exec(line)?.[1]).find(Boolean) : undefined;
    return [{ kind, title, ...(validCareerSkillLabel(company) ? { company } : {}) }];
  });
}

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

function boundaryTestPattern(term: string): RegExp {
  const body = escapeRegExp(term.trim()).replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])`, 'iu');
}

const boundaryTestCache = new Map<string, RegExp>();
function cachedBoundaryTestPattern(normalized: string): RegExp {
  let pattern = boundaryTestCache.get(normalized);
  if (!pattern) {
    if (boundaryTestCache.size >= 1024) boundaryTestCache.clear();
    pattern = boundaryTestPattern(normalized);
    boundaryTestCache.set(normalized, pattern);
  }
  return pattern;
}

const COMPILED_SYNONYM_GROUPS = SKILL_SYNONYMS.map((group) => {
  const foldedTerms = [...new Set(group.map(fold))];
  return {
    terms: new Set(foldedTerms),
    testPatterns: foldedTerms.map((term) => boundaryTestPattern(term)),
  };
});

function evidenceClauseBounds(text: string, start: number, end: number, version?: 2): { start: number; end: number } {
  const preceding = text.slice(0, start);
  const lastPeriod = version === 2 ? [...preceding.matchAll(/\.(?=\s|$)/gu)].at(-1)?.index ?? -1 : text.lastIndexOf('.', start);
  const left = Math.max(text.lastIndexOf(';', start), text.lastIndexOf('\n', start), text.lastIndexOf('!', start), text.lastIndexOf('?', start), lastPeriod) + 1;
  const nextPeriod = version === 2 ? /\.(?=\s|$)/u.exec(text.slice(end))?.index : text.indexOf('.', end) - end;
  const candidates = [...[';', '\n', '!', '?'].map((char) => text.indexOf(char, end)), nextPeriod !== undefined && nextPeriod >= 0 ? nextPeriod + end : -1].filter((index) => index >= 0);
  let clauseStart = left;
  let clauseEnd = candidates.length ? Math.min(...candidates) : text.length;
  const sentence = text.slice(left, clauseEnd);
  const boundaries = [...sentence.matchAll(/,\s*(?:and|then|so|but|however|yet|while|whereas|although|though|nevertheless|still|nhưng|tuy nhiên|rồi|roi)\s+/giu)];
  if (version === 2) {
    for (const comma of sentence.matchAll(/,\s*/gu)) {
      const beforeComma = fold(sentence.slice(0, comma.index).split(',').at(-1)?.trim() ?? '');
      if (/\b(required|preferred|mandatory|needed|a plus|bat buoc|yeu cau|uu tien|loi the|can)\s*$/u.test(beforeComma)) boundaries.push(comma);
    }
    boundaries.sort((a, b) => a.index - b.index || b[0].length - a[0].length);
  }
  for (const match of boundaries) {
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

function boundedEvidenceContext(text: string, start: number, end: number, version?: 2): string {
  const bounds = evidenceClauseBounds(text, start, end, version);
  const available = text.slice(bounds.start, bounds.end);
  if (available.length <= 240) return redactEvidenceContext(available);
  const localStart = start - bounds.start;
  let excerptStart = Math.max(0, localStart - 100);
  if (excerptStart + 240 < end - bounds.start) excerptStart = end - bounds.start - 240;
  const excerptEnd = Math.min(available.length, excerptStart + 240);
  return redactEvidenceContext(`${excerptStart ? '…' : ''}${available.slice(excerptStart, excerptEnd)}${excerptEnd < available.length ? '…' : ''}`);
}

function evidenceForSpan(sourceKind: CareerSourceKind, text: string, start: number, end: number, version?: 2): {
  evidenceState: CareerEvidenceState;
  negated: boolean;
  evidenceContext: string;
} {
  const bounds = evidenceClauseBounds(text, start, end, version);
  const context = boundedEvidenceContext(text, start, end, version);
  const local = fold(context);
  const before = fold(text.slice(Math.max(bounds.start, start - 100), start));
  const after = fold(text.slice(end, Math.min(bounds.end, end + 100)));
  const knowledgeGap = /(?:\bno\s+(?:(?:prior|previous|hands[ -]?on|practical|professional)\s+)?(?:work\s+)?experience\s+(?:with|in|of|using)?\s*|\bwithout\s+(?:(?:prior|previous|hands[ -]?on|practical|professional)\s+)?experience\s+(?:with|in|of|using)?\s*|\b(?:do\s+not|don['’]?t|cannot|can['’]?t|have\s+not|haven['’]?t)\s+(?:know|have\s+(?:any\s+)?experience\s+(?:with|in|of)?|have\s+knowledge\s+of)\s*|\bnot\s+experienced\s+(?:with|in|at)?\s*|khong\s+biet\s*|khong\s+co\s+(?:kinh\s+nghiem|kien\s+thuc)\s+(?:ve|voi)?\s*|chua\s+co\s+(?:kinh\s+nghiem|kien\s+thuc)\s+(?:ve|voi)?\s*)$/u.test(before)
    || /^\s*(?:experience|knowledge)\s+(?:with|in|of)?\s*(?:is\s+)?(?:not\s+present|absent)\b/u.test(after)
    || /\bno\s+(?:(?:prior|previous|hands[ -]?on|practical|professional)\s+)?(?:work\s+)?experience\s+(?:with|in|of|using)?\s*[^,;.!?]{0,60}\b(?:required|needed|mandatory)\b/u.test(local);
  const directUnused = version === 2 && sourceKind === 'CV' && (
    /\b(?:have\s+not|haven['’]?t)\s+(?:used|built|maintained|operated|worked\s+with)\b|\bchua\s+tung\s+(?:lam\s+viec\s+voi|van\s+hanh|su\s+dung|dung|trien\s+khai)\b/u.test(before)
    || /\bis\s+(?:explicitly\s+)?out\s+of\s+scope\b|\bngoai\s+pham\s+vi\b/u.test(after)
  );
  if (directUnused) {
    return { evidenceState: 'EXCLUDED', negated: true, evidenceContext: context };
  }
  const planned = version === 2 && /(?:\b(?:plan(?:ning)?|intend(?:s)?|hope(?:s)?|want(?:s)?|would like) to (?:learn|study|try|use)|\b(?:will|looking to) (?:learn|study|try)|\b(?:currently\s+|actively\s+)?(?:learning|studying)(?:\s+to\s+(?:learn|use))?|\btaking a (?:course|class)(?:\s+(?:on|in))?|\b(?:dang|hien dang) (?:hoc|tim hieu)|\b(?:du dinh|du kien|muon|se) (?:hoc|tim hieu|thu))\s*$/u.test(before);
  if (sourceKind === 'CV' && (knowledgeGap || planned)) {
    return { evidenceState: 'UNKNOWN', negated: false, evidenceContext: context };
  }

  const notRequired = /\bnot\s+(?:required|needed|mandatory|necessary)\b|\bnot\s+a\s+requirement\b|\bno\s+(?:need|requirement)\s+(?:to\s+use\s+|for\s+)?[^,;.!?]{0,60}\b(?:required|needed|mandatory)\b|\bno\s+(?:need|requirement)\s+(?:to\s+use\s+|for\s+)?|\b(?:not\s+mandatory|not\s+needed)\b|khong\s+(?:bat\s+buoc|yeu\s+cau|can(?:\s+thiet)?|doi\s+hoi)\b|\bno\s+(?:experience|prior\s+experience)\s+(?:with|in)\s*[^,;.!?]{0,60}\b(?:required|needed|mandatory)\b/u.test(local)
    || /\bno\s+[^,;.!?]{0,100}\b(?:required|needed|mandatory)\b/u.test(local);
  if (notRequired || knowledgeGap && sourceKind !== 'CV') {
    return { evidenceState: 'NOT_REQUIRED', negated: false, evidenceContext: context };
  }

  const outOfScopeExclusion = version === 2 && sourceKind === 'JD' && /^\s*(?:is|are)\s+(?:explicitly\s+)?out\s+of\s+scope\b/u.test(after);
  const exclusion = outOfScopeExclusion || /\b(?:must\s+not|do\s+not|don['’]?t|cannot|can['’]?t|never|prohibited|not\s+allowed|must\s+avoid|avoid|exclude|excluding|migrating\s+away\s+from|no\s+longer\s+(?:use|using|require|support))\s+(?:be\s+)?(?:use|using|used|require|include|choose|select|install|deploy)?\b|\bwithout\s+(?:using\s+)?|\bno\s+use\s+of\s+[\p{L}\p{N}+#.]+\b|khong\s+(?:duoc\s+(?:su\s+dung|dung)|dung|su\s+dung|duoc\s+phep)|cam\s+(?:su\s+dung|dung)|tranh\s+(?:su\s+dung|dung)|loai\s+tru|ngung\s+(?:su\s+dung|dung)\b/u.test(`${before} ${after}`);
  return {
    evidenceState: exclusion ? 'EXCLUDED' : 'ASSERTED',
    negated: exclusion,
    evidenceContext: context,
  };
}

export function careerEvidenceForSpan(sourceKind: CareerSourceKind, text: string, start: number, end: number, version?: 2) {
  return evidenceForSpan(sourceKind, text, start, end, version);
}

export function careerScopeForSpan(text: string, start: number, end: number, nextSkillStart?: number, version?: 2): string | undefined {
  return explicitScope(text, start, end, nextSkillStart, version);
}

function explicitScope(text: string, start: number, end: number, nextSkillStart: number | undefined, version?: 2): string | undefined {
  const bounds = evidenceClauseBounds(text, start, end, version);
  const before = text.slice(bounds.start, start).trim();
  const afterEnd = nextSkillStart === undefined ? bounds.end : Math.min(bounds.end, nextSkillStart);
  const after = text.slice(end, afterEnd).trim();
  const level = before.match(/(?:^|\s)(advanced|basic|beginner|intermediate|nâng cao|nang cao|cơ bản|co ban|nền tảng|nen tang)\s*$/iu)?.[1];
  if (version === 2 && after.startsWith('(')) {
    const closeIdx = after.indexOf(')');
    if (closeIdx > 1 && closeIdx <= 120) {
      const paren = after.slice(1, closeIdx).trim();
      if (paren && scopeTokens(paren).size >= 1) return redactEvidenceContext(paren);
    }
  }
  const cleaned = after
    .replace(/^(?:(?:is|are)\s+(?:required|needed|mandatory)\s+)?(?:for|to|in|with|on|about|using|including|cho|vì|việc|viec|trong|với|voi|và|va|về|ve|khi)\s+/iu, '')
    .replace(/^(?:use|using|maintain|handle|process|support|work|build|understand|learn|know|dùng|dung|duy trì|duy tri|xử lý|xu ly|hiểu|hieu)\s+/iu, '')
    .replace(/\s+(?:and|or|và|hoặc|va|hoac)\s*$/iu, '')
    .replace(/[.,;:!?]+\s*$/u, '')
    .trim();
  const levelAfter = /^(?:advanced|basic|beginner|intermediate|nâng cao|nang cao|cơ bản|co ban|nền tảng|nen tang)(?=$|\s)/iu.test(cleaned);
  if (cleaned && !/^(?:is|are|was|were|must|should|required|needed|mandatory|preferred|not)\b/iu.test(cleaned)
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

function scopeLevel(scope: string): CareerScopeReference['level'] {
  const normalized = fold(scope);
  if (/\b(advanced|nang cao)\b/u.test(normalized)) return 'ADVANCED';
  if (/\b(basic|beginner|fundamentals|co ban|nen tang)\b/u.test(normalized)) return 'BASIC';
  return undefined;
}

export function careerScopeReference(dataset: RoadmapDataset, label: string, scope: string): CareerScopeReference {
  const ids = new Set(resolveCareerSkillItems(dataset, label, undefined, true).itemIds);
  const terms = scopeTokens(scope);
  const known = new Set(dataset.items.filter(({ id }) => ids.has(id)).flatMap((item) => [...scopeTokens([
    item.content.scope, ...item.content.inScope, ...item.content.outcomes.map(({ description }) => description),
  ].join(' '))]));
  const retained = [...terms].filter((term) => term.length <= 40 && known.has(term)).sort().slice(0, 20);
  const level = scopeLevel(scope);
  return { terms: retained, unmapped: terms.size !== retained.length, ...(level ? { level } : {}) };
}

function scopeEvidence(scope: string, item: RoadmapItem, version?: 2): { complete: boolean; related: boolean; excluded: boolean } {
  const requested = scopeTokens(scope);
  const supportFields = [item.content.scope, ...item.content.inScope, ...item.content.outcomes.map((outcome) => outcome.description)];
  const supported = scopeTokens(supportFields.join(' '));
  const overlap = [...requested].filter((token) => supported.has(token)).length;
  const excluded = scopeExplicitlyExcluded(scope, item);
  const level = version === 2 ? scopeLevel(scope) : undefined;
  if (level) {
    const describedLevel = scopeLevel([item.title, ...supportFields].join(' '));
    return { complete: !excluded && overlap === requested.size && describedLevel === level, related: !excluded && (overlap > 0 || requested.size === 0), excluded };
  }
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

function isSkillFoundation(item: RoadmapItem, skillKey: string): boolean {
  const title = fold(item.title).trim();
  const stripSeparator = (text: string) => text.replace(/^[\s:–—-]+|[\s:–—-]+$/gu, '');
  return [...FOUNDATION_SUFFIXES].some((word) => title.endsWith(` ${word}`)
    && careerSkillIdentity(stripSeparator(title.slice(0, -word.length))).skillKey === skillKey
    || title.startsWith(`${word} `) && careerSkillIdentity(stripSeparator(title.slice(word.length))).skillKey === skillKey);
}

interface PrecomputedItemMatch {
  title: string;
  scope: string;
  summary: string;
  aliasesLen: number;
  tagsLen: number;
  inScopeLen: number;
  outOfScopeLen: number;
  outcomesLen: number;
  foldedNames: string[];
  foldedNamesTrimmed: string[];
  foldedNamesReactStripped: string[];
  canonicalNameKeys: Set<string>;
  foldedEquivalentsTrimmed: string[];
  foldedFieldsV2: string[];
  foldedFieldsV1: string[];
  nameSuffixCandidates: Array<{ canonicalName: string; testPattern: RegExp }>;
}

const itemMatchCache = new WeakMap<RoadmapItem, PrecomputedItemMatch>();

function precomputedItem(item: RoadmapItem): PrecomputedItemMatch {
  const aliasesLen = item.aliases?.length ?? 0;
  const tagsLen = item.tags?.length ?? 0;
  const inScopeLen = item.content.inScope.length;
  const outOfScopeLen = item.content.outOfScope.length;
  const outcomesLen = item.content.outcomes.length;
  const cached = itemMatchCache.get(item);
  if (cached && cached.title === item.title && cached.scope === item.content.scope && cached.summary === item.summary
    && cached.aliasesLen === aliasesLen && cached.tagsLen === tagsLen && cached.inScopeLen === inScopeLen
    && cached.outOfScopeLen === outOfScopeLen && cached.outcomesLen === outcomesLen) {
    return cached;
  }
  const names = titleNames(item);
  const foldedNames = names.map(fold);
  const foldedNamesTrimmed = foldedNames.map((field) => field.trim());
  const foldedNamesReactStripped = foldedNames.map((field) => field.replace(/\breact\s+native\b/giu, ''));
  const canonicalNameKeys = new Set(names.map((name) => careerSkillIdentity(name).skillKey));
  const equivalentRaw = [item.content.scope, ...item.content.inScope, ...item.content.outcomes.map((outcome) => outcome.description)];
  const foldedEquivalents = equivalentRaw.map(fold);
  const foldedEquivalentsTrimmed = foldedEquivalents.map((field) => field.trim());
  const foldedFieldsV2 = [...foldedNames, ...foldedEquivalents];
  const foldedFieldsV1 = itemText(item).map(fold);
  const nameSuffixCandidates: Array<{ canonicalName: string; testPattern: RegExp }> = [];
  for (const name of foldedNamesTrimmed) {
    if (!name || ![...tokens(name)].some((token) => !MATCH_STOPWORDS.has(token))) continue;
    nameSuffixCandidates.push({ canonicalName: name, testPattern: boundaryTestPattern(name) });
  }
  const entry: PrecomputedItemMatch = {
    title: item.title,
    scope: item.content.scope,
    summary: item.summary,
    aliasesLen,
    tagsLen,
    inScopeLen,
    outOfScopeLen,
    outcomesLen,
    foldedNames,
    foldedNamesTrimmed,
    foldedNamesReactStripped,
    canonicalNameKeys,
    foldedEquivalentsTrimmed,
    foldedFieldsV2,
    foldedFieldsV1,
    nameSuffixCandidates,
  };
  itemMatchCache.set(item, entry);
  return entry;
}

function matchItem(label: string, item: RoadmapItem, version?: 2): 'NAME' | 'TITLE' | 'EQUIVALENT' | 'PARTIAL' | null {
  const normalized = fold(label).trim();
  const prepared = precomputedItem(item);
  if (prepared.foldedNamesTrimmed.some((field) => field === normalized)) return 'NAME';
  if (prepared.foldedEquivalentsTrimmed.some((field) => field === normalized)) return 'EQUIVALENT';
  const synonymGroup = COMPILED_SYNONYM_GROUPS.find((group) => group.terms.has(normalized));
  const labelPattern = cachedBoundaryTestPattern(normalized);
  const titlePatterns = synonymGroup ? [...new Set([labelPattern, ...synonymGroup.testPatterns])] : [labelPattern];
  const titleFields = normalized === 'react' ? prepared.foldedNamesReactStripped : prepared.foldedNames;
  if (titleFields.some((title) => titlePatterns.some((pattern) => pattern.test(title)))) return 'TITLE';
  const fields = version === 2 ? prepared.foldedFieldsV2 : prepared.foldedFieldsV1;
  if (fields.some((field) => labelPattern.test(field))) return 'PARTIAL';
  if (prepared.nameSuffixCandidates.some(({ canonicalName, testPattern }) => {
    if (canonicalName.length >= normalized.length) return false;
    const occurrence = testPattern.exec(normalized);
    return Boolean(occurrence && occurrence.index + occurrence[0].length === normalized.length);
  })) return 'PARTIAL';
  if (!synonymGroup) return null;
  return fields.some((field) => synonymGroup.testPatterns.some((pattern) => pattern.test(field))) ? 'PARTIAL' : null;
}

function findRouteChoices(roadmap: Roadmap, version?: 2): Array<Record<string, string>> | null {
  const choiceSets = roadmap.choiceSets.filter((choice) => choice.candidates.some((candidate) =>
    candidate.kind === 'ITEM' || publicBranch(roadmap, roadmap.branches.find((branch) => branch.id === candidate.branchId)?.id),
  ));
  if (roadmap.choiceSets.some((choice) => choice.required && !choiceSets.some((available) => available.id === choice.id))) return null;
  if (version === 2) choiceSets.sort((a, b) => a.id.localeCompare(b.id));
  let choices: Array<Record<string, string>> = [{}];
  for (const set of choiceSets) {
    const candidates = set.candidates.filter((candidate) => candidate.kind === 'ITEM'
      || publicBranch(roadmap, roadmap.branches.find((branch) => branch.id === candidate.branchId)?.id));
    if (version === 2) candidates.sort((a, b) => a.id.localeCompare(b.id));
    const next = choices.flatMap((current) => [
      ...(version === 2 && !set.required ? [current] : []),
      ...candidates.map((candidate) => ({ ...current, [set.id]: candidate.id })),
    ]);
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

function evaluateMapping(requirement: Pick<CareerRequirement, 'id' | 'label' | 'scope' | 'negated' | 'ambiguityReason'>, items: RoadmapItem[], version?: 2, includeRelated = false): CareerRequirementMapping {
  if (requirement.negated) return { requirementId: requirement.id, status: 'NEGATED', itemIds: [], reason: 'Tuyên bố này loại trừ kỹ năng.' };
  const label = version === 2 ? careerSkillIdentity(requirement.label).label : requirement.label;
  const skillKey = version === 2 ? careerSkillIdentity(label).skillKey : '';
  if (version === 2 && requirement.ambiguityReason) return { requirementId: requirement.id, status: 'AMBIGUOUS', itemIds: [], reason: 'Kỹ năng cần được xác nhận.' };
  const hits = items.flatMap((item) => {
    const canonicalName = version === 2 && precomputedItem(item).canonicalNameKeys.has(skillKey);
    const status = canonicalName ? 'NAME' : matchItem(label, item, version);
    return status ? [{ item, status }] : [];
  });
  if (requirement.scope) {
    const scopedHits = hits.map((hit) => ({ ...hit, evidence: scopeEvidence(requirement.scope!, hit.item, version) }));
    const fullySupported = scopedHits.filter((hit) => hit.evidence.complete);
    const partiallySupported = scopedHits.filter((hit) => hit.evidence.related && !hit.evidence.complete);
    const exact = fullySupported.filter((hit) => hit.status === 'NAME' || hit.status === 'EQUIVALENT' || version === 2 && hit.status === 'TITLE').map((hit) => hit.item.id).sort();
    const completeTitleMatches = fullySupported.filter((hit) => hit.status !== 'NAME' && hit.status !== 'EQUIVALENT').map((hit) => hit.item.id);
    const scopedTitles = [...new Set([...completeTitleMatches, ...partiallySupported.map((hit) => hit.item.id)])].sort();
    if (requirement.ambiguityReason) return { requirementId: requirement.id, status: 'AMBIGUOUS', itemIds: [...new Set([...exact, ...scopedTitles])], reason: requirement.ambiguityReason };
    if (exact.length) return { requirementId: requirement.id, status: 'EXACT', itemIds: [...new Set(exact)], reason: 'Canonical Item name and explicit content support the requested scope.' };
    if (completeTitleMatches.length) return { requirementId: requirement.id, status: 'PARTIAL', itemIds: [...new Set(completeTitleMatches)].sort(), reason: 'Canonical content supports the full scope, but its title is not an exact match.' };
    const hasExclusion = scopedHits.some((hit) => hit.evidence.excluded);
    if ((version !== 2 || !scopedTitles.length) && hasExclusion) {
      return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'No public Item covers this scope; canonical content marks related scope out of scope.' };
    }
    const requestedTokens = scopeTokens(requirement.scope);
    const meaningfulScopedOverlap = version !== 2
      || Boolean(scopeLevel(requirement.scope))
      || scopedHits.some((hit) => {
        if (hit.evidence.excluded) return false;
        const fields = [hit.item.content.scope, ...hit.item.content.inScope, ...hit.item.content.outcomes.map((o) => o.description)].join(' ');
        const supported = scopeTokens(fields);
        return [...requestedTokens].filter((t) => supported.has(t)).length >= 2;
      })
      || !hits.some((hit) => hit.status === 'NAME' || version === 2 && isSkillFoundation(hit.item, skillKey));
    if (scopedTitles.length && meaningfulScopedOverlap) {
      return { requirementId: requirement.id, status: 'PARTIAL', itemIds: scopedTitles, reason: 'Canonical content supports only part of the requested scope or its title is not an exact match.' };
    }
    if (version !== 2 || !hits.length) {
      return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'Canonical content does not provide enough evidence to map this scope.' };
    }
  }
  const nameHits = hits.filter((hit) => hit.status === 'NAME');
  const titleHits = hits.filter((hit) => hit.status === 'TITLE');
  let exactHits = nameHits.length ? nameHits : hits.filter((hit) => hit.status === 'EQUIVALENT');
  if (version === 2 && !exactHits.length) {
    const foundations = titleHits.filter(({ item }) => isSkillFoundation(item, skillKey));
    if (foundations.length === 1) exactHits = foundations;
  }
  if (version !== 2 && !exactHits.length && titleHits.length > 1) {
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
  if (exact.length) return { requirementId: requirement.id, status: 'EXACT', itemIds: [...new Set(includeRelated ? [...exact, ...partial] : exact)], reason: 'Tên hoặc bí danh của Hạng mục công khai khớp với yêu cầu, hoặc phạm vi hay đầu ra tương đương hoàn toàn.' };
  if (partial.length) return { requirementId: requirement.id, status: 'PARTIAL', itemIds: [...new Set(partial)], reason: 'Hạng mục công khai có nội dung liên quan nhưng chưa bao phủ đầy đủ phạm vi yêu cầu.' };
  return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'Không tìm thấy Hạng mục công khai phù hợp.' };
}

interface DatasetResolutionCache {
  roadmapsLen: number;
  itemsLen: number;
  publicItems: RoadmapItem[];
  resolveCache: Map<string, CareerRequirementMapping>;
}

const datasetResolutionCache = new WeakMap<RoadmapDataset, DatasetResolutionCache>();

function careerPublicItemIds(dataset: RoadmapDataset): Set<string> {
  return new Set(dataset.roadmaps.filter(publicRoadmap).flatMap((roadmap) => roadmap.placements
    .filter((placement) => publicBranch(roadmap, placement.branchId)).map((placement) => placement.itemId)));
}

export function resolveCareerSkillItems(dataset: RoadmapDataset, label: string, scope?: string, includeRelated = false): CareerRequirementMapping {
  const canCache = dataset.items.length >= 20;
  if (canCache) {
    let cached = datasetResolutionCache.get(dataset);
    if (!cached || cached.roadmapsLen !== dataset.roadmaps.length || cached.itemsLen !== dataset.items.length) {
      const publicIds = careerPublicItemIds(dataset);
      cached = {
        roadmapsLen: dataset.roadmaps.length,
        itemsLen: dataset.items.length,
        publicItems: dataset.items.filter(({ id }) => publicIds.has(id)),
        resolveCache: new Map(),
      };
      datasetResolutionCache.set(dataset, cached);
    }
    const cacheKey = `${label}\u0000${scope ?? ''}\u0000${includeRelated ? '1' : '0'}`;
    const hit = cached.resolveCache.get(cacheKey);
    if (hit) return { ...hit, itemIds: [...hit.itemIds] };
    const result = evaluateMapping({ id: careerSkillIdentity(label).skillKey, label, scope, negated: false }, cached.publicItems, 2, includeRelated);
    if (cached.resolveCache.size >= 2048) cached.resolveCache.clear();
    cached.resolveCache.set(cacheKey, result);
    return { ...result, itemIds: [...result.itemIds] };
  }
  const publicIds = careerPublicItemIds(dataset);
  return evaluateMapping({ id: careerSkillIdentity(label).skillKey, label, scope, negated: false }, dataset.items.filter(({ id }) => publicIds.has(id)), 2, includeRelated);
}

function evaluateRouteMapping(requirement: CareerRequirement, items: RoadmapItem[], selected?: CareerConfirmedMapping): CareerRequirementMapping {
  if (!selected || requirement.negated) return evaluateMapping(requirement, items);
  if (selected.status === 'UNSUPPORTED') return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'Người học xác nhận không có Hạng mục công khai phù hợp với yêu cầu này.' };
  const activeIds = new Set(items.map((item) => item.id));
  const itemIds = [...new Set(selected.itemIds.filter((itemId) => activeIds.has(itemId)))].sort();
  if (!itemIds.length) return { requirementId: requirement.id, status: 'UNSUPPORTED', itemIds: [], reason: 'Các Hạng mục công khai do người học chọn không thuộc lộ trình này.' };
  return { requirementId: requirement.id, status: selected.status, itemIds, reason: 'Người học xác nhận các Hạng mục công khai này là lựa chọn phù hợp.' };
}

function requirementGroupKey(requirement: CareerRequirement, version?: 2): string {
  if (requirement.alternativeGroup) return `alternative:${requirement.alternativeGroup}`;
  const label = version === 2 ? careerSkillIdentity(requirement.label).skillKey : fold(requirement.label).replace(/[^\p{L}\p{N}+#.]+/gu, ' ').trim();
  const scope = fold(requirement.scope ?? '').replace(/[^\p{L}\p{N}+#.]+/gu, ' ').trim();
  return `skill:${label}\u0000${scope}`;
}

/** Extracts conservative, reviewable technology mentions; it never assigns canonical IDs. */
export function extractCareerMentions(sources: CareerSourceText[], dataset?: RoadmapDataset, version?: 2): CareerRequirement[] {
  if (!Array.isArray(sources) || sources.length > 3) throw new TypeError('At most three career sources are allowed');
  let totalCodePoints = 0;
  let totalBytes = 0;
  const terms = new Set(COMMON_SKILLS);
  if (version === 2) {
    for (const term of [...Object.values(CAREER_SKILL_CATEGORIES), ...CAREER_ALIAS_GROUPS].flat()) terms.add(term);
    for (const roadmap of dataset?.roadmaps ?? []) {
      if (roadmap.kind === 'SKILL_BASED' && publicRoadmap(roadmap)) terms.add(roadmap.title);
    }
  }
  for (const item of dataset?.items ?? []) {
    for (const name of titleNames(item)) {
      if (version === 2 && !validCareerSkillLabel(name)) continue;
      terms.add(name);
      if (version !== 2) for (const match of name.matchAll(/\(([^()]*)\)/gu)) terms.add(match[1]!.trim());
    }
    if (version !== 2) for (const tag of item.tags ?? []) terms.add(tag);
  }
  const results: CareerRequirement[] = [];
  for (const source of sources) {
    if (!source || !['CV', 'JD', 'GOAL'].includes(source.kind) || typeof source.text !== 'string') throw new TypeError('Invalid career source');
    const seen = new Set<string>();
    const prioritySections = version === 2 && source.kind === 'JD' ? [...source.text.matchAll(/^(?:[#>*• \t-]*)([\p{L}][\p{L}\p{M} '/-]{1,65})(?::|[ \t]*$)/gmu)].flatMap((heading): Array<{ start: number; priority: CareerPriority }> => {
      const name = fold(heading[1]!).trim();
      const priority = /^(?:minimum (?:qualifications|requirements)|required(?: skills| qualifications| experience)?|requirements?|must[- ]haves?|what you(?:'ll| will) bring|core competencies|essential skills|yeu cau(?: bat buoc| cong viec)?|ky nang (?:bat buoc|yeu cau|chuyen mon))$/u.test(name) ? 'MUST'
        : /^(?:preferred(?: skills| qualifications| experience)?|nice to have|desirable(?: skills)?|good to have|bonus(?: points)?|plus|uu tien|ky nang uu tien|loi the|diem cong)$/u.test(name) ? 'NICE'
          : heading[0].endsWith(':') || /^(?:about us|benefits|responsibilities|role overview|job description|quyen loi|trach nhiem|mo ta cong viec|gioi thieu)$/u.test(name) ? 'UNSPECIFIED' : undefined;
      return priority ? [{ start: heading.index + heading[0].length, priority }] : [];
    }).reverse() : [];
    totalCodePoints += Array.from(source.text).length;
    totalBytes += new TextEncoder().encode(source.text).byteLength;
    if (totalCodePoints > 30_000 || totalBytes > 96 * 1024) throw new RangeError('Career sources exceed the input limit');
    const matches: { label: string; start: number; end: number; unfamiliar?: boolean }[] = [...terms].filter((term) => term.trim()).flatMap((term) => {
      const regex = boundaryPattern(term);
      return [...source.text.matchAll(regex)].map((match) => ({ label: match[0], start: match.index ?? 0, end: (match.index ?? 0) + match[0].length }));
    });
    if (version === 2) {
      for (const line of source.text.matchAll(/^\s*(?:skills|tech stack|kỹ năng|công nghệ)\s*:[ \t]*([^\r\n]+)/gimu)) {
        const bodyStart = line.index + line[0].length - line[1]!.length;
        for (const part of line[1]!.matchAll(/[^,;|]+/gu)) {
          const label = part[0].trim().replace(/[.!?]+$/u, '');
          const start = bodyStart + part.index + part[0].indexOf(label);
          const end = start + label.length;
          if (validCareerSkillLabel(label) && label.split(/\s+/u).length <= 4 && !matches.some((hit) => start < hit.end && hit.start < end)) {
            matches.push({ label, start, end, unfamiliar: true });
          }
        }
      }
    }
    const ignoredRanges = version === 2 ? [
      ...[...source.text.matchAll(/(?:^|[\s(`"'=:])(\/(?:[^\r\n/\\]|\\.)+\/[gimsuvy]*)/gu)]
        .filter((m) => /[()|+*?$\\]/u.test(m[1]!))
        .map((m) => ({ start: m.index + m[0].length - m[1]!.length, end: m.index + m[0].length })),
      ...[...source.text.matchAll(/\(\?:[^)\r\n]{1,120}\)/gu)]
        .map((m) => ({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length })),
    ] : [];
    matches.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start) || a.label.localeCompare(b.label));
    const selected: typeof matches = [];
    const role = version === 2 ? careerRoleHints([source])[0] : undefined;
    for (const match of matches) {
      if (ignoredRanges.some((range) => match.start < range.end && range.start < match.end)) continue;
      if (selected.some((prior) => match.start < prior.end && prior.start < match.end)) continue;
      if (role) {
        const start = source.text.lastIndexOf('\n', match.start) + 1;
        const stop = source.text.indexOf('\n', match.end);
        const line = source.text.slice(start, stop < 0 ? undefined : stop).trim()
          .replace(/^(?:role|job title|position|vị trí|chức danh)\s*:\s*/iu, '');
        const standaloneRoleLine = !/[.;!?]/u.test(line) && line.split(/\s+/u).length <= 8
          && !/\b(?:must|need|needs|require|requires|asks?\s+for|using|with|implemented|built|authored|wrote|provision|operate|cần|yêu\s+cầu|phải|sử\s+dụng|viết|làm)\b/iu.test(line);
        if (standaloneRoleLine && (line === role.title || role.company && line.split(/\s+(?:at|tại)\s+/iu)[0] === role.title)) continue;
      }
      const context = source.text.slice(Math.max(0, match.start - 40), match.end + 40);
      if (match.label.toLowerCase() === 'go') {
        if (/\bgo\s+(?:to|ahead)\b/i.test(context) || version === 2 && /\b(?:go\s+(?:beyond|through|back|forward|live|over|out)|go[- ]to[- ]market)\b/i.test(context)) continue;
      }
      if (version === 2) {
        if (match.label.startsWith('r') && match.label.toLowerCase() === 'react'
          && /\breact\s+(?:quickly|promptly|fast|slowly|to|against)\b/i.test(context)) continue;
        if (match.label.toLowerCase() === 'java' && /\bjava\s+(?:coffee|shop|shops|cafe|beans?|island)\b/i.test(context)) continue;
        if (match.label.toLowerCase() === 'kafka' && /\b(?:franz\s+)?kafka\s+(?:venue|novel|book|museum|author|hall)\b/i.test(context)) continue;
        if (match.label.toLowerCase() === 'node' && /\b(?:lam nut|nut bieu dien|so do to chuc|org chart|linked list|tree node|worker node|khi node loi|supervision tree)\b/iu.test(fold(context))) continue;
        const clauseBoundsForFilter = evidenceClauseBounds(source.text, match.start, match.end, version);
        const beforeInClause = fold(source.text.slice(clauseBoundsForFilter.start, match.start));
        if (/\b(?:not\s+mention(?:ed|ing)?|no\s+mention\s+of|khong\s+(?:co\s+de\s+cap|de\s+cap|noi\s+(?:ve|toi)|nhac\s+den))\b[^.;\n]*$/u.test(beforeInClause)) continue;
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
      const clause = evidenceClauseBounds(source.text, match.start, match.end, version);
      const rawClause = source.text.slice(clause.start, clause.end);
      const local = fold(rawClause);
      const canonicalScope = version === 2 && fold(match.label) === 'kafka streams' ? 'Streams'
        : explicitScope(source.text, match.start, match.end, selected[index + 1]?.start, version);
      const alternativeGroup = alternatives.get(index);
      const evidence = evidenceForSpan(source.kind, source.text, match.start, match.end, version);
      const negated = evidence.negated;
      const must = version === 2
        ? /\b(required|must|mandatory|essential|strong|solid|proficient|expertise|hands[- ]on|experience (?:with|in|using)|need(?:s)?|require(?:s)?|asks?\s+for|is acceptable|are acceptable|accepts|(?:role|opening|team|company|candidate)\s+uses|bat buoc|can phai|phai co|yeu cau|thanh thao|kinh nghiem)\b/u
        : /\b(required|must|mandatory|bat buoc|can phai|phai co)\b/u;
      const nice = version === 2
        ? /\b(nice to have|(?:is\s+)?nice\b|preferred|a plus|bonus|good to have|desirable|familiarity|exposure|loi the|uu tien|khuyen khich|diem cong)\b/u
        : /\b(nice to have|preferred|a plus|loi the|uu tien|khuyen khich)\b/u;
      const following = fold(source.text.slice(match.end, Math.min(clause.end, selected[index + 1]?.start ?? clause.end)).split(',')[0] ?? '');
      const hasMustCue = must.test(local) || (version === 2 && /\bcần\b/iu.test(rawClause));
      const priority: CareerPriority = version === 2 && (source.kind === 'CV' || evidence.evidenceState !== 'ASSERTED') ? 'UNSPECIFIED'
        : version === 2 && nice.test(following) ? 'NICE'
        : evidence.evidenceState === 'ASSERTED' && hasMustCue ? 'MUST'
        : nice.test(local) ? 'NICE' : prioritySections.find((section) => section.start <= match.start)?.priority ?? 'UNSPECIFIED';
      const metaUncertain = version === 2 && (
        /\b(?:no\s+(?:programming\s+task|skill\s+context|query,\s*database|event[- ]streaming\s+tasks?|indication\s+whether)|stack\s+details\s+were\s+omitted|with\s+no\s+[^,.;]{0,40}\bdetail\b|khong\s+(?:ro\b|mo\s+ta\s+nhiem\s+vu|neu\s+event))\b|\bchua\s+ro\b/u.test(local)
        || (match.label.toLowerCase() === 'node' && !/\b(?:node\.?js|rest\s+api|javascript|typescript|express|nestjs|fastify|backend|runtime)\b/u.test(local))
      );
      const ambiguityReason = match.unfamiliar ? 'Hãy xác nhận đây là kỹ năng cần đưa vào lộ trình.'
        : match.label.toLowerCase() === 'go' && !(version === 2 && /\b(?:golang|go language|ngon ngu go)\b/u.test(local))
          ? 'Hãy xác nhận đây là ngôn ngữ lập trình Go.'
          : metaUncertain ? 'Kỹ năng được nêu nhưng chưa đủ ngữ cảnh; hãy xác nhận ý định sử dụng.' : undefined;
      const exposure = version === 2 && source.kind === 'CV' && /\b(lab|tutorial|coursework|thuc hanh|khoa hoc)\b/u.test(local) ? 'PRACTICE'
        : version === 2 && source.kind === 'CV' && /\b(production|commercial|san xuat|thuc te)\b/u.test(local) ? 'WORK' : undefined;
      const statementType: CareerStatementType = source.kind === 'CV' ? 'CLAIM' : source.kind === 'JD' ? 'REQUIREMENT' : 'GOAL';
      const result: CareerRequirement = {
        id: `${source.kind.toLowerCase()}-${match.start}-${fold(match.label).replace(/[^a-z0-9]+/g, '-').slice(0, 80)}`,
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
        ...(exposure ? { exposure } : {}),
        ...(ambiguityReason ? { ambiguityReason } : {}),
      };
      const duplicateKey = [result.sourceKind, fold(result.label).replace(/[^\p{L}\p{N}+#.]+/gu, ' ').trim(), result.scope ?? '', result.priority, result.negated, result.alternativeGroup ?? '',
        ...(version === 2 ? [result.evidenceState, result.exposure] : [])].join('\u0000');
      if (seen.has(duplicateKey)) continue;
      seen.add(duplicateKey);
      results.push(result);
      if (results.length > 100) throw new RangeError('Career source contains too many skill mentions');
    }
  }
  return results;
}

export function groupCareerSkills(requirements: CareerRequirement[], sourceKinds = requirements.map(({ sourceKind }) => sourceKind)): CareerReviewedSkill[] {
  const skills = new Map<string, CareerReviewedSkill>();
  for (const evidence of requirements) {
    const identity = careerSkillIdentity(evidence.label);
    const skill = skills.get(identity.skillKey) ?? { ...identity, confidence: 'REVIEW_REQUIRED', gap: 'MANUAL', evidence: [] };
    skill.evidence.push(evidence);
    skills.set(identity.skillKey, skill);
  }
  const asserted = (evidence: CareerRequirement) => !evidence.negated && (evidence.evidenceState ?? 'ASSERTED') === 'ASSERTED';
  function assess(jd: CareerRequirement): CareerGap {
    const cv = skills.get(careerSkillIdentity(jd.label).skillKey)?.evidence.filter(({ sourceKind }) => sourceKind === 'CV') ?? [];
    if (!cv.length) return 'MISSING';
    if (cv.some((evidence) => !asserted(evidence))) return 'REVIEW';
    const scope = fold(jd.scope ?? '');
    return cv.some((evidence) => !evidence.ambiguityReason && evidence.origin !== 'AI_CANDIDATE'
      && (!scope || fold(evidence.scope ?? '') === scope) && (!/\b(production|commercial|thuc te)\b/u.test(scope) || evidence.exposure === 'WORK'))
      ? 'EVIDENCED' : 'REVIEW';
  }
  const jdRequirements = requirements.filter((evidence) => evidence.sourceKind === 'JD' && asserted(evidence));
  const alternatives = new Map<string, CareerGap>();
  const rank: Partial<Record<CareerGap, number>> = { MISSING: 0, REVIEW: 1, EVIDENCED: 2 };
  for (const jd of jdRequirements) {
    if (!jd.alternativeGroup) continue;
    const gap = assess(jd);
    const prior = alternatives.get(jd.alternativeGroup);
    if (!prior || rank[gap]! > rank[prior]!) alternatives.set(jd.alternativeGroup, gap);
  }
  for (const skill of skills.values()) {
    const cv = skill.evidence.filter((evidence) => evidence.sourceKind === 'CV');
    const jd = skill.evidence.filter((evidence) => evidence.sourceKind === 'JD' && asserted(evidence));
    if (skill.evidence.some((evidence) => evidence.confirmed || evidence.origin === 'USER_ADDED')) skill.confidence = 'USER_CONFIRMED';
    else if (skill.evidence.some((evidence) => !evidence.ambiguityReason && evidence.origin !== 'AI_CANDIDATE')) skill.confidence = 'VERIFIED_ALIAS';
    if (!jd.length) skill.gap = cv.length ? cv.every(asserted) ? 'CV_ONLY' : 'REVIEW' : skill.evidence.some((entry) => entry.sourceKind === 'JD') ? 'REVIEW' : 'MANUAL';
    else if (!sourceKinds.includes('CV')) skill.gap = 'JD_ONLY';
    else {
      const gaps = jd.map((entry) => entry.alternativeGroup ? alternatives.get(entry.alternativeGroup) ?? assess(entry) : assess(entry));
      skill.gap = gaps.every((gap) => gap === 'EVIDENCED') ? 'EVIDENCED' : gaps.every((gap) => gap === 'MISSING') ? 'MISSING' : 'REVIEW';
    }
  }
  return [...skills.values()];
}

export function canSelectCareerEvidence(entry: CareerRequirement): boolean {
  return !entry.negated && (!entry.evidenceState || entry.evidenceState === 'ASSERTED');
}

export function setCareerRequirementsIncluded(requirements: CareerRequirement[], include: boolean): CareerRequirement[] {
  return requirements.map((entry) => !include || !canSelectCareerEvidence(entry)
    ? { ...entry, confirmed: false, intent: 'UNDECIDED' }
    : entry.ambiguityReason || entry.confirmed ? entry : { ...entry, confirmed: true, intent: 'LEARN' });
}

export function careerReviewedDemand(requirements: CareerRequirement[], sourceKinds: CareerSourceKind[]): CareerRequirement[] {
  const skills = groupCareerSkills(requirements, sourceKinds);
  const selected = requirements.filter((entry) => entry.confirmed && canSelectCareerEvidence(entry) && entry.intent !== 'UNDECIDED');
  const jobs = selected.filter((entry) => entry.sourceKind === 'JD');
  const manual = selected.filter((entry) => entry.sourceKind === 'GOAL');
  const gaps = jobs.filter((entry) => skills.find((skill) => skill.skillKey === careerSkillIdentity(entry.label).skillKey)?.gap !== 'EVIDENCED');
  const demand = jobs.length ? [...(gaps.length ? gaps : jobs), ...manual] : selected;
  return demand.map((entry) => {
    const label = careerSkillIdentity(entry.label).label;
    const { evidenceContext: _context, ambiguityReason: _ambiguity, ...rest } = entry;
    return { ...rest, label, sourceText: label, start: 0, end: label.length };
  });
}

function computeRoleRelevance(
  roadmap: Roadmap,
  breakdown: NonNullable<CareerRoadmapRecommendation['breakdown']>,
  roleHints?: CareerRoleHint[],
  inferredRole?: CareerRoleHint,
): { score: number; reasons: string[]; missing: string[] } {
  const hints = [...(inferredRole ? [inferredRole] : []), ...(roleHints ?? [])];
  const roadmapText = fold(`${roadmap.title} ${roadmap.slug} ${roadmap.description}`);
  let titleFit = 0;
  const reasons: string[] = [];
  for (const hint of hints) {
    const roleTokens = [...scopeTokens(hint.title)].filter((token) => !new Set(['senior', 'junior', 'middle', 'lead', 'staff', 'intern', 'fresher', 'chinh', 'thuc', 'cap']).has(token));
    if (roleTokens.length > 0) {
      const matched = roleTokens.filter((token) => roadmapText.includes(token));
      if (matched.length > 0) {
        const ratio = matched.length / roleTokens.length;
        titleFit = Math.max(titleFit, Math.round(ratio * 55));
      }
    }
  }
  const exactRows = breakdown.filter((row) => row.status === 'EXACT');
  const partialRows = breakdown.filter((row) => row.status === 'PARTIAL');
  const missingRows = breakdown.filter((row) => row.status === 'UNSUPPORTED');
  const totalCount = Math.max(1, breakdown.length);
  const coreFit = Math.round(((exactRows.length + partialRows.length * 0.5) / totalCount) * 45);
  const score = Math.min(100, titleFit + coreFit);
  if (titleFit >= 25) reasons.push(`Phù hợp định hướng ${roadmap.title}`);
  if (exactRows.length > 0) reasons.push(`Khớp trực tiếp ${exactRows.flatMap((r) => r.labels).slice(0, 3).join(', ')}`);
  if (partialRows.length > 0) reasons.push(`Hỗ trợ một phần ${partialRows.flatMap((r) => r.labels).slice(0, 2).join(', ')}`);
  const missing = missingRows.flatMap((r) => r.labels).slice(0, 4);
  return { score, reasons, missing };
}

/** Deterministically maps confirmed intent to public Items and ranks feasible public routes. */
export async function matchCareerRoadmaps(dataset: RoadmapDataset, input: CareerMatchInput): Promise<CareerMatchResult> {
  if (!input || !Array.isArray(input.requirements) || input.requirements.length > 100
    || input.mappings !== undefined && (!Array.isArray(input.mappings) || input.mappings.length > 100)) throw new TypeError('Invalid career requirements');
  const requirements = input.requirements;
  const version = input.version;
  if (version !== undefined && version !== 2 || version === 2 && (input.mappings !== undefined
    || input.sourceRevision !== undefined && (!Number.isSafeInteger(input.sourceRevision) || input.sourceRevision < 0))) throw new TypeError('Invalid reviewed skill mapping');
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
  if (version === 2 && requirements.some((requirement) => !validCareerSkillLabel(requirement.label) || typeof requirement.negated !== 'boolean'
    || !['CV', 'JD', 'GOAL'].includes(requirement.sourceKind) || requirement.alternativeGroup !== undefined
      && (typeof requirement.alternativeGroup !== 'string' || requirement.alternativeGroup.length > 100))) throw new TypeError('Invalid reviewed skill');
  const publicItemIds = careerPublicItemIds(dataset);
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
    if (version === 2) return evaluateMapping(requirement, candidateItems, version);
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
  async function evaluateRoadmapPool(pool: Roadmap[]) {
    for (const roadmap of pool) {
      const choices = findRouteChoices(roadmap, version);
      if (!choices) continue;
      const routes = choices.map((selection) => {
        const active = activeItemIds(roadmap, selection);
        const routeItems = candidateItems.filter((item) => active.has(item.id));
        const routeMappings = requirements.map((requirement) => version === 2 ? evaluateMapping(requirement, routeItems, version)
          : evaluateRouteMapping(requirement, routeItems, supplied.get(requirement.id)));
        const routeMappingById = new Map(routeMappings.map((mapping) => [mapping.requirementId, mapping]));
        const demand = requirements.filter((requirement) => !requirement.negated && requirement.intent !== 'UNDECIDED'
          && (version !== 2 || (!requirement.evidenceState || requirement.evidenceState === 'ASSERTED') && !requirement.ambiguityReason));
        const groupWeights = new Map<string, number>();
        const breakdown = new Map<string, NonNullable<CareerRoadmapRecommendation['breakdown']>[number]>();
        for (const requirement of demand) {
          const key = requirementGroupKey(requirement, version);
          groupWeights.set(key, Math.max(groupWeights.get(key) ?? 0, weight(requirement.priority)));
        }
        const matchedGroups = new Map<string, number>();
        for (const requirement of demand) {
          const status = routeMappingById.get(requirement.id)?.status;
          const key = requirementGroupKey(requirement, version);
          const groupWeight = version === 2 ? groupWeights.get(key)! : weight(requirement.priority);
          const covered = status === 'EXACT' ? groupWeight : status === 'PARTIAL' ? groupWeight / 2 : 0;
          matchedGroups.set(key, Math.max(matchedGroups.get(key) ?? 0, covered));
          if (version === 2) {
            const row = breakdown.get(key) ?? { labels: [], status: 'UNSUPPORTED', points: 0, weight: groupWeight, itemIds: [] };
            const label = careerSkillIdentity(requirement.label).label;
            if (!row.labels.includes(label)) row.labels.push(label);
            const catalogStatus = mappingById.get(requirement.id)?.status;
            row.hasCatalogContent ||= catalogStatus === 'EXACT' || catalogStatus === 'PARTIAL';
            if (covered > row.points) {
              row.status = status!;
              row.points = covered;
              row.itemIds = routeMappingById.get(requirement.id)!.itemIds;
            }
            breakdown.set(key, row);
          }
        }
        const matchedWeight = [...matchedGroups.values()].reduce((sum, current) => sum + current, 0);
        const totalWeight = [...groupWeights.values()].reduce((sum, current) => sum + current, 0);
        const mustCovered = version === 2 ? [...breakdown.values()].filter((row) => row.weight === 2 && row.status === 'EXACT').length
          : new Set(demand.filter((requirement) => requirement.priority === 'MUST' && routeMappingById.get(requirement.id)?.status === 'EXACT').map((requirement) => requirementGroupKey(requirement))).size;
        const mustMatchedWeight = version === 2 ? [...breakdown.values()].filter((row) => row.weight === 2).reduce((sum, row) => sum + row.points, 0)
          : demand.filter((requirement) => requirement.priority === 'MUST').reduce((sum, requirement) => {
          const status = routeMappingById.get(requirement.id)?.status;
          const covered = status === 'EXACT' ? weight(requirement.priority) : status === 'PARTIAL' ? weight(requirement.priority) / 2 : 0;
          return sum + covered;
        }, 0);
        const routeByRequirementId = new Map(routeMappings.map((mapping) => [mapping.requirementId, mapping]));
        const coveredGroups = new Set(requirements.filter((requirement) => routeByRequirementId.get(requirement.id)?.status === 'EXACT').map((requirement) => requirementGroupKey(requirement, version)));
        const baseItemIds = new Set(roadmap.placements.map((placement) => placement.itemId));
        const supplemental = new Set<string>();
        for (const requirement of requirements) {
          const baseMapping = routeByRequirementId.get(requirement.id);
          if (baseMapping?.status === 'EXACT' || coveredGroups.has(requirementGroupKey(requirement, version))) continue;
          const selected = supplied.get(requirement.id);
          const candidate = mappingById.get(requirement.id);
          const canSuggest = selected ? selected.status === 'EXACT' || selected.status === 'PARTIAL' : candidate?.status === 'EXACT' || candidate?.status === 'PARTIAL';
          if (canSuggest) for (const itemId of selected?.itemIds ?? candidate?.itemIds ?? []) {
            if (!active.has(itemId) && !baseItemIds.has(itemId) && publicItemIds.has(itemId)) supplemental.add(itemId);
          }
        }
        return { routeMappings, matchedWeight, totalWeight, mustCovered, mustMatchedWeight, supplemental, breakdown: [...breakdown.values()], selectedChoices: selection, selectionKey: Object.entries(selection).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}:${value}`).join('|') };
      }).sort((a, b) => {
        const score = (route: typeof a) => route.totalWeight ? route.matchedWeight / route.totalWeight : 0;
        return score(b) - score(a) || b.mustCovered - a.mustCovered || (version === 2 ? b.mustMatchedWeight - a.mustMatchedWeight : a.supplemental.size - b.supplemental.size) || a.selectionKey.localeCompare(b.selectionKey);
      });
      const best = routes[0];
      if (!best || best.totalWeight === 0 || best.matchedWeight === 0) continue;
      const coverageRatio = best.matchedWeight / best.totalWeight;
      const relevance = computeRoleRelevance(roadmap, best.breakdown, input.roleHints, input.inferredRole);
      if (version === 2 && coverageRatio < 0.2 && relevance.score < 45) continue;
      const itemIds = [...best.supplemental].sort();
      recommendations.push({
        roadmapId: roadmap.id,
        title: roadmap.title,
        matchedWeight: best.matchedWeight,
        totalWeight: best.totalWeight,
        mustMatchedWeight: best.mustMatchedWeight,
        mappings: best.routeMappings,
        selectedChoices: best.selectedChoices,
        ...(version === 2 ? {
          slug: roadmap.slug,
          breakdown: best.breakdown,
          limitedSearch: choices.length >= 256,
          roleRelevanceScore: relevance.score,
          contentCoveragePercent: Math.round(coverageRatio * 100),
          matchReasons: relevance.reasons,
          missingHighlights: relevance.missing,
        } : {}),
        expectedMapping: { itemIds, fingerprint: await careerCatalogFingerprint(dataset, roadmap.id, itemIds) },
      });
    }
  }

  const roleRoadmaps = dataset.roadmaps.filter((roadmap) => publicRoadmap(roadmap) && (version !== 2 || roadmap.kind === 'ROLE_BASED'));
  await evaluateRoadmapPool(roleRoadmaps);
  if (version === 2 && recommendations.length === 0) {
    const skillRoadmaps = dataset.roadmaps.filter((roadmap) => publicRoadmap(roadmap) && roadmap.kind === 'SKILL_BASED');
    await evaluateRoadmapPool(skillRoadmaps);
    for (let i = recommendations.length - 1; i >= 0; i -= 1) {
      const rec = recommendations[i]!;
      const hasExact = rec.breakdown?.some((row) => row.status === 'EXACT') ?? false;
      if (!hasExact || rec.matchedWeight / rec.totalWeight < 0.5) recommendations.splice(i, 1);
    }
  }
  recommendations.sort((a, b) => {
    const combinedA = (a.matchedWeight / a.totalWeight) * 0.65 + ((a.roleRelevanceScore ?? 0) / 100) * 0.35;
    const combinedB = (b.matchedWeight / b.totalWeight) * 0.65 + ((b.roleRelevanceScore ?? 0) / 100) * 0.35;
    return (version === 2 ? combinedB - combinedA : b.matchedWeight / b.totalWeight - a.matchedWeight / a.totalWeight)
      || (version === 2 ? (b.breakdown?.filter((row) => row.weight === 2 && row.status === 'EXACT').length ?? 0) - (a.breakdown?.filter((row) => row.weight === 2 && row.status === 'EXACT').length ?? 0) : 0)
      || (b.mustMatchedWeight ?? 0) - (a.mustMatchedWeight ?? 0)
      || (version === 2 ? a.roadmapId.localeCompare(b.roadmapId) : 0)
      || b.matchedWeight - a.matchedWeight
      || a.expectedMapping.itemIds.length - b.expectedMapping.itemIds.length
      || a.roadmapId.localeCompare(b.roadmapId);
  });
  const selectedRecommendations = recommendations.slice(0, 3);
  // Preserve the independent catalog mapping while recommendation mappings show feasible route coverage.
  return { requirements, mappings: requirements.map((requirement) => mappingById.get(requirement.id)!), recommendations: selectedRecommendations,
    ...(version === 2 ? { sourceRevision: input.sourceRevision } : {}) };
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
