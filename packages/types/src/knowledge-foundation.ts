/** Canonical four-level registry. Content sections/questions are not graph nodes. */
export const KNOWLEDGE_NODE_KINDS = ['ROLE', 'SKILL', 'MODULE', 'UNIT'] as const;
export type KnowledgeNodeKind = typeof KNOWLEDGE_NODE_KINDS[number];
export const KNOWLEDGE_SOURCE_TYPES = ['VIDEO', 'ARTICLE', 'TUTORIAL', 'DOCUMENTATION'] as const;
export type KnowledgeSourceType = typeof KNOWLEDGE_SOURCE_TYPES[number];
export interface KnowledgeSource {
  id: string;
  title: string;
  organization: string;
  url: string;
  version: string;
  accessedAt: string;
  useBasis: string;
  /** Optional for immutable legacy publications; new learning references require these. */
  type?: KnowledgeSourceType;
  language?: string;
  category?: 'KNOWLEDGE' | 'FRAMEWORK';
  durationSeconds?: number;
}
/** Context belongs to the Unit; sources stay reusable in one source registry. */
export interface KnowledgeLearningReference {
  sourceId: string;
  supports: string;
  coreIdeaIds: string[];
  section?: string;
  startSeconds?: number;
  endSeconds?: number;
}
export interface KnowledgeExample {
  title: string;
  explanation: string;
  code?: string;
  language?: string;
  expectedResult?: string;
}
export interface KnowledgeCoreIdea {
  id: string;
  title: string;
  explanation: string;
  examples: KnowledgeExample[];
  sourceIds: string[];
}
export interface KnowledgeReviewQuestion {
  id: string;
  prompt: string;
  answer: string;
  explanation: string;
  coreIdeaIds: string[];
  /** Optional deterministic self-check. Free text never becomes verified mastery. */
  options?: string[];
  correctOption?: number;
}
export interface KnowledgeUnitContent {
  scope: string;
  inScope: string[];
  outOfScope: string[];
  outcomes: string[];
  coreIdeas: KnowledgeCoreIdea[];
  reviewQuestions: KnowledgeReviewQuestion[];
  sourceIds: string[];
  granularityRationale: string;
  reviewQuestionRationale: string;
  /** Editorial order prioritizes teaching value, not source prestige or popularity. */
  learningReferences?: KnowledgeLearningReference[];
}
export interface KnowledgeNodeDocument {
  id: string;
  kind: KnowledgeNodeKind;
  title: string;
  summary: string;
  domains: string[];
  technologies: string[];
  language: string;
  competency: string[];
  /** Context/competency references on parent nodes; Unit theory refs stay in content. */
  sourceIds?: string[];
  content?: KnowledgeUnitContent;
}
export interface KnowledgeRelationship {
  id: string;
  sourceId: string;
  targetId: string;
  type: 'Contains' | 'Requires';
  optional: boolean;
  /** Alternative is a contextual choice group, not a new node type. */
  alternativeGroup?: string;
  order: number;
  context: string;
  /** Requires group: all ungrouped requirements AND one member of each group. */
  prerequisiteGroup?: string;
  technologies?: string[];
}
export interface CanonicalKnowledgeDataset {
  schemaVersion: 1;
  id: string;
  nodes: KnowledgeNodeDocument[];
  relationships: KnowledgeRelationship[];
  sources: KnowledgeSource[];
}
export type KnowledgePublicationStatus = 'DRAFT' | 'IN_REVIEW' | 'REVIEWED' | 'PUBLISHED' | 'ARCHIVED';
export interface KnowledgeNodeView extends KnowledgeNodeDocument {
  status: KnowledgePublicationStatus;
  revision: number;
  graphRevision: number;
  reviewedBy?: string | null;
  reviewNote?: string | null;
  sources: KnowledgeSource[];
  relationships: KnowledgeRelationship[];
}
export interface KnowledgeExpansionOptions {
  technology?: string;
  includeOptional?: boolean;
  /** Keys are `${parentId}:${alternativeGroup}`; values are one selected child ID. */
  choices?: Record<string, string>;
}
export interface KnowledgeExpansion {
  entryId: string;
  unitIds: string[];
  missingPrerequisites: string[];
  choices: Array<{ parentId: string; group: string; required: boolean; options: string[]; selected: string | null }>;
  contexts: Record<string, string[]>;
}
