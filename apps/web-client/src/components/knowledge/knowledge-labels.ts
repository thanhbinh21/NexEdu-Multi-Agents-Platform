import type { KnowledgeNodeKind } from '@lms/types';

export const KNOWLEDGE_KIND_LABELS: Record<KnowledgeNodeKind, string> = {
  ROLE: 'Career Role',
  SKILL: 'Skill',
  MODULE: 'Module',
  UNIT: 'Knowledge Unit',
};

export const KNOWLEDGE_KIND_OPTIONS: Array<{ value: KnowledgeNodeKind | ''; label: string }> = [
  { value: '', label: 'Tất cả cấp' },
  { value: 'ROLE', label: 'Career Role' },
  { value: 'SKILL', label: 'Skill' },
  { value: 'MODULE', label: 'Module' },
  { value: 'UNIT', label: 'Knowledge Unit' },
];

export function humanizeKnowledgeId(value: string) {
  return value.replace(/^(role|skill|module|unit)\./, '').replace(/[._-]+/g, ' ');
}
