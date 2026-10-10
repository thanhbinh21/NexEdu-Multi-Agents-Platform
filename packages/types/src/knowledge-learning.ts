import type { KnowledgeSource, KnowledgeUnitContent } from './knowledge-foundation.js';

export type KnowledgeLearningPathStatus = 'ACTIVE' | 'ARCHIVED';

export interface KnowledgeLearningPathItem {
  nodeId: string;
  graphRevision: number;
  order: number;
  title: string;
  contexts: string[];
  /** Present on path detail, read from Course's exact pinned graph snapshot. */
  content?: KnowledgeUnitContent;
  /** Present on path detail; references belong to the same pinned graph revision. */
  sources?: KnowledgeSource[];
}

export interface KnowledgeLearningPathDto {
  id: string;
  ownerId: string;
  title: string;
  entryNodeId: string | null;
  technology: string | null;
  includeOptional: boolean;
  selectedChoices: Record<string, string>;
  graphRevision: number;
  revision: number;
  status: KnowledgeLearningPathStatus;
  /** Resume cursor only; it does not imply completion or mastery. */
  resumeUnitNodeId: string | null;
  items: KnowledgeLearningPathItem[];
  /** Other Units available for manual composition from this exact pinned graph revision. */
  availableUnits?: Array<{ id: string; title: string; graphRevision: number }>;
  /** Modules available for expanding into canonical Units from this exact pinned graph revision. */
  availableModules?: Array<{ id: string; title: string; graphRevision: number }>;
  missingPrerequisites: Array<{ nodeId: string; title: string; requiredByUnitIds: string[] }>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateKnowledgeLearningPathInput {
  idempotencyKey: string;
  title: string;
  graphRevision?: number;
  entryNodeId?: string;
  technology?: string | null;
  includeOptional?: boolean;
  selectedChoices?: Record<string, string>;
  orderedUnitIds?: string[];
}

export interface ExpandKnowledgeLearningPathInput {
  graphRevision?: number;
  entryNodeId?: string;
  technology?: string | null;
  includeOptional?: boolean;
  selectedChoices?: Record<string, string>;
  orderedUnitIds?: string[];
}

export interface UpdateKnowledgeLearningPathInput {
  expectedRevision: number;
  /** Binds a reviewed entry rebuild to the graph snapshot shown in its preview. */
  expectedGraphRevision?: number;
  title?: string;
  technology?: string | null;
  includeOptional?: boolean;
  selectedChoices?: Record<string, string>;
  /** Re-expand from the saved entry using current technology/options. */
  rebuildFromEntry?: boolean;
  /** Explicitly replace composition with these ordered Unit node IDs. */
  orderedUnitIds?: string[];
  /** Cursor must be null or one Unit currently selected in the path. */
  resumeUnitNodeId?: string | null;
}

export interface ArchiveKnowledgeLearningPathInput { expectedRevision: number }

export interface KnowledgeLearningPathExpansion {
  entryNodeId: string | null;
  graphRevision: number;
  technology: string | null;
  includeOptional: boolean;
  selectedChoices: Record<string, string>;
  units: KnowledgeLearningPathItem[];
  missingPrerequisites: Array<{ nodeId: string; title: string; requiredByUnitIds: string[] }>;
  choices: Array<{
    parentId: string;
    group: string;
    required: boolean;
    options: Array<{ nodeId: string; title: string; technologies: string[] }>;
    selectedNodeId: string | null;
  }>;
}

/** Adds expanded Module Units in graph order while keeping existing Unit identity and order. */
export function mergeKnowledgeUnitIds(currentIds: string[], expandedIds: string[]): string[] {
  const result = [...currentIds];
  const included = new Set(currentIds);
  for (const id of expandedIds) {
    if (included.has(id)) continue;
    included.add(id);
    result.push(id);
  }
  return result;
}

export interface KnowledgeReviewQuestionSnapshot {
  questionId: string;
  unitNodeId: string;
  graphRevision: number;
  prompt: string;
  answer: string;
  explanation: string;
  options?: string[];
  correctOption?: number;
  coreIdeaIds: string[];
}

export interface CreateKnowledgeReviewInput {
  idempotencyKey: string;
  graphRevision: number;
  questionId: string;
  selectedOption?: number;
  reflection?: string;
}

export interface CreatePathKnowledgeReviewInput extends CreateKnowledgeReviewInput {
  expectedPathRevision: number;
  unitNodeId: string;
}

export interface KnowledgeReviewAttemptDto {
  id: string;
  pathId: string | null;
  pathRevision: number | null;
  graphRevision: number;
  unitNodeId: string;
  questionId: string;
  question: KnowledgeReviewQuestionSnapshot;
  selectedOption: number | null;
  reflection: string | null;
  correct: boolean | null;
  kind: 'SELF_CHECK';
  authority: 'SELF_REPORTED';
  affectsMastery: false;
  attemptedAt: string;
}

export type KnowledgeLearningPathCreateValidation =
  | { success: true; data: CreateKnowledgeLearningPathInput }
  | { success: false; message: string };

export type KnowledgeReviewValidation =
  | { success: true; data: CreateKnowledgeReviewInput }
  | { success: false; message: string };

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const IDEMPOTENCY = /^[A-Za-z0-9._:-]{8,128}$/;
const CONTROL = /[\u0000-\u001f\u007f]/;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validChoices(value: unknown): value is Record<string, string> {
  return record(value) && Object.entries(value).length <= 100
    && Object.entries(value).every(([key, item]) => key.length > 0 && key.length <= 240 && typeof item === 'string' && ID.test(item));
}

function validUnitIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 200
    && value.every((id) => typeof id === 'string' && ID.test(id))
    && new Set(value).size === value.length;
}

export function validateKnowledgeLearningPathCreateInput(value: unknown): KnowledgeLearningPathCreateValidation {
  if (!record(value) || Object.keys(value).some((key) => ![
    'idempotencyKey', 'title', 'graphRevision', 'entryNodeId', 'technology', 'includeOptional', 'selectedChoices', 'orderedUnitIds',
  ].includes(key))) return { success: false, message: 'Knowledge path request is malformed' };
  if (typeof value.idempotencyKey !== 'string' || !IDEMPOTENCY.test(value.idempotencyKey)) return { success: false, message: 'idempotencyKey is invalid' };
  if (typeof value.title !== 'string' || !value.title.trim() || value.title.trim().length > 200 || CONTROL.test(value.title)) return { success: false, message: 'title must contain 1 to 200 safe characters' };
  if (value.graphRevision !== undefined && (!Number.isSafeInteger(value.graphRevision) || Number(value.graphRevision) < 1)) return { success: false, message: 'graphRevision must be a positive integer' };
  const hasEntry = value.entryNodeId !== undefined;
  const hasUnits = value.orderedUnitIds !== undefined;
  if (hasEntry === hasUnits || (hasEntry && (typeof value.entryNodeId !== 'string' || !ID.test(value.entryNodeId))) || (hasUnits && !validUnitIds(value.orderedUnitIds))) {
    return { success: false, message: 'Choose exactly one graph entry or non-empty ordered Unit list' };
  }
  if (value.technology !== undefined && value.technology !== null && (typeof value.technology !== 'string' || value.technology.trim().length > 120 || CONTROL.test(value.technology))) return { success: false, message: 'technology is invalid' };
  if (value.includeOptional !== undefined && typeof value.includeOptional !== 'boolean') return { success: false, message: 'includeOptional must be boolean' };
  if (value.selectedChoices !== undefined && !validChoices(value.selectedChoices)) return { success: false, message: 'selectedChoices is invalid' };
  return { success: true, data: {
    idempotencyKey: value.idempotencyKey,
    title: value.title.trim(),
    ...(value.graphRevision === undefined ? {} : { graphRevision: Number(value.graphRevision) }),
    ...(hasEntry ? { entryNodeId: value.entryNodeId as string } : {}),
    ...(value.technology === undefined ? {} : { technology: typeof value.technology === 'string' ? value.technology.trim() : null }),
    ...(value.includeOptional === undefined ? {} : { includeOptional: value.includeOptional as boolean }),
    ...(value.selectedChoices === undefined ? {} : { selectedChoices: value.selectedChoices as Record<string, string> }),
    ...(hasUnits ? { orderedUnitIds: value.orderedUnitIds as string[] } : {}),
  } };
}

export function validateKnowledgeReviewInput(value: unknown): KnowledgeReviewValidation {
  if (!record(value) || Object.keys(value).some((key) => !['idempotencyKey', 'graphRevision', 'questionId', 'selectedOption', 'reflection'].includes(key))) return { success: false, message: 'Knowledge review request is malformed' };
  if (typeof value.idempotencyKey !== 'string' || !IDEMPOTENCY.test(value.idempotencyKey)) return { success: false, message: 'idempotencyKey is invalid' };
  if (!Number.isSafeInteger(value.graphRevision) || Number(value.graphRevision) < 1) return { success: false, message: 'graphRevision must be a positive integer' };
  if (typeof value.questionId !== 'string' || !ID.test(value.questionId)) return { success: false, message: 'questionId is invalid' };
  const hasOption = value.selectedOption !== undefined;
  const hasReflection = value.reflection !== undefined;
  if (hasOption === hasReflection || (hasOption && (!Number.isSafeInteger(value.selectedOption) || Number(value.selectedOption) < 0))
    || (hasReflection && (typeof value.reflection !== 'string' || !value.reflection.trim() || value.reflection.trim().length > 4000 || CONTROL.test(value.reflection)))) {
    return { success: false, message: 'Provide exactly one valid selectedOption or reflection' };
  }
  return { success: true, data: {
    idempotencyKey: value.idempotencyKey,
    graphRevision: Number(value.graphRevision),
    questionId: value.questionId,
    ...(hasOption ? { selectedOption: Number(value.selectedOption) } : {}),
    ...(hasReflection ? { reflection: (value.reflection as string).trim() } : {}),
  } };
}
