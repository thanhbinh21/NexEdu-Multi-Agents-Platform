export type LearningPathCoverageStatus = 'SUPPORTED_LIVE' | 'PARTIAL' | 'EXPLORATION' | 'PLANNED';
export type LearningModuleCoverageStatus = 'SUPPORTED_LIVE' | 'EXPLORATION' | 'PLANNED';

export interface LearningPathCatalogCoverageDto {
  status: LearningPathCoverageStatus;
  supportedModuleCount: number;
  totalModuleCount: number;
  freeCore: true;
  note: string;
}

export interface LearningPathCatalogCourseResourceDto {
  courseId: string;
  slug: string | null;
  courseVersionId: string;
  courseVersion: number | null;
  title: string | null;
  description: string | null;
  creatorName: string | null;
  price: number | null;
  currency: 'VND';
  availability: 'AVAILABLE' | 'UNAVAILABLE';
  access: 'FREE' | 'PAID' | 'UNKNOWN';
  reason: string;
  outcomeKeys: string[];
}

export interface LearningPathCatalogModuleDto {
  key: string;
  title: string;
  summary: string;
  order: number;
  estimatedMinutes: number;
  prerequisites: string[];
  coverage: LearningModuleCoverageStatus;
  canStart: boolean;
  learnMore: Array<{
    title: string;
    uri: string;
    owner: string;
    version: string;
    accessedAt: string;
    locator?: string;
    useBasis?: CatalogSourceUseBasis;
    attribution?: string;
  }>;
  references: Array<{
    packKey: string;
    packTitle: string;
    packVersion: number;
    packVersionId: string;
    unitId: string;
    unitKey: string;
    unitTitle: string;
    status: 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN' | 'UNAVAILABLE';
    notice: string | null;
    replacement: { packVersionId: string; version: number; title: string; unitId: string | null; unitKey: string } | null;
  }>;
  optionalCourses: LearningPathCatalogCourseResourceDto[];
}

export type CatalogSourceUseBasis =
  | 'REFERENCE_LINK_ONLY'
  | 'LICENSED_REUSE'
  | 'WRITTEN_PERMISSION'
  | 'ORIGINAL_CREATOR_CONTENT'
  | 'ORIGINAL_PLATFORM_CONTENT'
  | 'UNKNOWN';

export interface LearningPathCatalogSectionDto {
  key: string;
  title: string;
  summary: string;
  order: number;
  prerequisites: string[];
  modules: LearningPathCatalogModuleDto[];
}

export interface LearningPathCatalogVersionDto {
  selection?: import('./product-simplification.js').CatalogSelectionMetadata | null;
  id: string;
  version: number;
  status: 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN';
    notice: string | null;
  replacement: { id: string; version: number } | null;
  publishedAt: string | null;
  title: string;
  titleVi: string | null;
  description: string;
  aliases: string[];
  audience: string[];
  prerequisites: string[];
  outcomes: string[];
  technologyKeys: string[];
  coverage: LearningPathCatalogCoverageDto;
  sections: LearningPathCatalogSectionDto[];
}

export interface LearningPathCatalogDto {
  key: string;
  version: LearningPathCatalogVersionDto;
}

export interface LearningPathCatalogInput {
  key: string;
  title: string;
  titleVi?: string | null;
  description: string;
  aliases: string[];
  audience: string[];
  prerequisites: string[];
  outcomes: string[];
  technologyKeys: string[];
  selection?: import('./product-simplification.js').CatalogSelectionMetadata;
  sections: Array<{
    key: string;
    title: string;
    summary: string;
    order: number;
    prerequisites: string[];
    modules: Array<{
      key: string;
      title: string;
      summary: string;
      order: number;
      estimatedMinutes: number;
      prerequisites: string[];
      references: Array<{ packVersionId: string; unitKey: string }>;
      learnMore: Array<{
        title: string;
        uri: string;
        owner: string;
        version: string;
        accessedAt: string;
        locator?: string;
        useBasis?: CatalogSourceUseBasis;
        attribution?: string;
      }>;
      optionalCourses: Array<{
        courseId: string;
        courseVersionId: string;
        reason: string;
        outcomeKeys: string[];
      }>;
    }>;
  }>;
}

export interface CatalogModuleReferenceInput {
  packKey: string;
  packVersion: number;
  foundationOwned: boolean;
  unitKeys: string[];
}

const ACCEPTED_FOUNDATION_UNIT_KEYS = [
  'WEB_HTTP_BOUNDARY',
  'WEB_API_UI_STATES',
  'WEB_API_REQUEST_RACE',
  'WEB_REQUEST_RECOVERY',
] as const;

/** Coverage attaches to the complete accepted pack scope, never a matching title. */
export function deriveCatalogModuleCoverage(input: CatalogModuleReferenceInput): LearningModuleCoverageStatus {
  const keys = [...new Set(input.unitKeys)].sort();
  const accepted = [...ACCEPTED_FOUNDATION_UNIT_KEYS].sort();
  return input.foundationOwned
    && input.packKey === 'GOAL_PUBLIC_WEB_API_FOUNDATION'
    && input.packVersion === 6
    && keys.length === accepted.length
    && keys.every((key, index) => key === accepted[index])
    ? 'SUPPORTED_LIVE'
    : 'EXPLORATION';
}

export function deriveCatalogPathCoverage(modules: LearningModuleCoverageStatus[]): LearningPathCoverageStatus {
  if (modules.length === 0 || modules.every((module) => module === 'PLANNED')) return 'PLANNED';
  const supportedCount = modules.filter((module) => module === 'SUPPORTED_LIVE').length;
  // The accepted O1–O4 set belongs to one module. A path with a wider scope is
  // always partial even when its other modules happen to reuse the same pack.
  if (supportedCount === 1 && modules.length === 1) return 'SUPPORTED_LIVE';
  if (supportedCount > 0) return 'PARTIAL';
  return 'EXPLORATION';
}

export interface CatalogGraphNode {
  key: string;
  prerequisites: string[];
}

export interface CatalogSectionGraphNode extends CatalogGraphNode {
  modules: CatalogGraphNode[];
}

export function validateCatalogGraph(sections: CatalogSectionGraphNode[]): string[] {
  const errors: string[] = [];
  const unique = (keys: string[], label: string) => {
    const seen = new Set<string>();
    for (const key of keys) {
      if (seen.has(key)) errors.push(`Duplicate ${label} key: ${key}`);
      seen.add(key);
    }
  };
  unique(sections.map((section) => section.key), 'section');
  const sectionKeys = new Set(sections.map((section) => section.key));
  for (const section of sections) {
    for (const prerequisite of section.prerequisites) {
      if (!sectionKeys.has(prerequisite)) errors.push(`Unknown section prerequisite: ${prerequisite}`);
    }
  }
  unique(sections.flatMap((section) => section.modules.map((module) => module.key)), 'module');
  const moduleKeys = new Set(sections.flatMap((section) => section.modules.map((module) => module.key)));
  for (const section of sections) {
    for (const module of section.modules) {
      for (const prerequisite of module.prerequisites) {
        if (!moduleKeys.has(prerequisite)) errors.push(`Unknown module prerequisite: ${prerequisite}`);
      }
    }
  }
  const findCycle = (nodes: CatalogGraphNode[], label: string) => {
    const graph = new Map(nodes.map((node) => [node.key, node.prerequisites]));
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const visit = (key: string): boolean => {
      if (visiting.has(key)) return true;
      if (visited.has(key)) return false;
      visiting.add(key);
      for (const dependency of graph.get(key) ?? []) {
        if (graph.has(dependency) && visit(dependency)) return true;
      }
      visiting.delete(key);
      visited.add(key);
      return false;
    };
    for (const key of graph.keys()) {
      if (visit(key)) {
        errors.push(`${label} prerequisite cycle detected`);
        return;
      }
    }
  };
  findCycle(sections, 'Section');
  findCycle(sections.flatMap((section) => section.modules), 'Module');
  return errors;
}
