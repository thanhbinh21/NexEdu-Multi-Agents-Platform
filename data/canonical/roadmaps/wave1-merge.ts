import type {
  Roadmap,
  RoadmapCoverageRequirement,
  RoadmapGroup,
  RoadmapItem,
  RoadmapItemResourceMapping,
  RoadmapPlacement,
  RoadmapPublicationStatus,
  RoadmapRelation,
  RoadmapResource,
} from '../../../packages/types/src/roadmap.js';

export interface Wave1PlacementSpec {
  placementId: string;
  itemId: string;
  groupId: string;
  order: number;
  branchId?: string | null;
  importance?: 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL';
  context?: string;
}

export interface Wave1RoadmapSpec {
  slug: string;
  description?: string;
  branchStatusUpdates?: Record<string, RoadmapPublicationStatus>;
  groups: RoadmapGroup[];
  placements: Wave1PlacementSpec[];
  relations: [string, string, ('PREREQUISITE' | 'RECOMMENDED_BEFORE')?, string?][];
}

interface CatalogLookup {
  items: RoadmapItem[];
  resources: RoadmapResource[];
  itemResourceMappings: RoadmapItemResourceMapping[];
}

function buildItemRequirement(
  item: RoadmapItem,
  scopeOutcomeId: string,
  targetStatus: 'ACCEPTED' | 'PARTIAL',
  resourcesById: Map<string, RoadmapResource>,
  mappingsByItem: Map<string, RoadmapItemResourceMapping[]>,
): RoadmapCoverageRequirement {
  const itemMappings = (mappingsByItem.get(item.id) ?? []).filter(m => m.status === 'REVIEWED');
  const reviewedResources = itemMappings
    .map(m => ({ mapping: m, resource: resourcesById.get(m.resourceId) }))
    .filter(
      (entry): entry is { mapping: RoadmapItemResourceMapping; resource: RoadmapResource } =>
        Boolean(
          entry.resource &&
            entry.resource.access === 'FREE' &&
            entry.resource.reviewStatus === 'REVIEWED',
        ),
    );

  const outcomes = item.content.outcomes.map(outcome => {
    const matchingOutcomeResources = reviewedResources.filter(r =>
      r.mapping.outcomeIds.includes(outcome.id),
    );
    const candidateIdeas = item.content.coreIdeas.filter(ci =>
      ci.outcomeIds?.includes(outcome.id),
    );
    const activeIdeas = candidateIdeas.length > 0 ? candidateIdeas : item.content.coreIdeas;

    const selectedIdeaIds: string[] = [];
    const selectedResourceIds: string[] = [];

    for (const ci of activeIdeas) {
      const matchingRes = matchingOutcomeResources.filter(r =>
        ci.sourceIds.includes(r.resource.sourceId),
      );
      if (matchingRes.length > 0) {
        selectedIdeaIds.push(ci.id);
        for (const r of matchingRes) {
          if (!selectedResourceIds.includes(r.resource.id)) {
            selectedResourceIds.push(r.resource.id);
          }
        }
      }
    }

    if (selectedResourceIds.length === 0 && matchingOutcomeResources.length > 0) {
      if (activeIdeas[0]) selectedIdeaIds.push(activeIdeas[0].id);
      for (const r of matchingOutcomeResources.slice(0, 3)) {
        selectedResourceIds.push(r.resource.id);
      }
    }

    const coreIdeaIds =
      selectedIdeaIds.length > 0
        ? [...new Set(selectedIdeaIds)]
        : activeIdeas[0]
        ? [activeIdeas[0].id]
        : [];

    if (targetStatus === 'ACCEPTED' && (coreIdeaIds.length === 0 || selectedResourceIds.length === 0)) {
      throw new Error(
        `Cannot build ACCEPTED coverage requirement for ${item.id} outcome ${outcome.id}: coreIdeas=${coreIdeaIds.length}, matchingOutcomeRes=${matchingOutcomeResources.length}`,
      );
    }

    return {
      id: outcome.id,
      description: outcome.description,
      scopeOutcomeIds: [scopeOutcomeId],
      status: targetStatus,
      mappings:
        selectedResourceIds.length > 0 && coreIdeaIds.length > 0
          ? [
              {
                itemId: item.id,
                outcomeId: outcome.id,
                coreIdeaIds,
                resourceIds: selectedResourceIds.slice(0, 3),
              },
            ]
          : [],
    };
  });

  return {
    id: item.id,
    topic: item.title,
    importance: 'REQUIRED',
    status: targetStatus,
    outcomes,
  };
}

function extendManifestForPlacements(
  existingManifest: Roadmap['coverageManifest'] | undefined,
  existingScope: Roadmap['scope'] | undefined,
  placementsToEnsure: RoadmapPlacement[],
  targetStatus: 'ACCEPTED' | 'PARTIAL',
  itemById: Map<string, RoadmapItem>,
  resourcesById: Map<string, RoadmapResource>,
  mappingsByItem: Map<string, RoadmapItemResourceMapping[]>,
): { scope: Roadmap['scope']; coverageManifest: Roadmap['coverageManifest'] } {
  const scopeOutcomes = [...(existingScope?.outcomes ?? [])];
  const scopeIds = new Set(scopeOutcomes.map(o => o.id));
  const requirements = [...(existingManifest?.requirements ?? [])];

  const coveredOutcomeByItem = new Map<string, Set<string>>();
  for (const req of requirements) {
    for (const out of req.outcomes ?? []) {
      for (const m of out.mappings ?? []) {
        const set = coveredOutcomeByItem.get(m.itemId) ?? new Set<string>();
        set.add(m.outcomeId);
        coveredOutcomeByItem.set(m.itemId, set);
      }
    }
  }
  const reqIds = new Set(requirements.map(r => r.id));

  for (const p of placementsToEnsure) {
    if (p.importance === 'OPTIONAL') continue;
    const item = itemById.get(p.itemId);
    if (!item) throw new Error(`Unknown itemId in placement ${p.id}: ${p.itemId}`);

    const covered = coveredOutcomeByItem.get(item.id) ?? new Set<string>();
    const allCovered = item.content.outcomes.every(o => covered.has(o.id));
    if (allCovered) continue;

    const scopeOutcomeId =
      scopeIds.has(`scope.${item.id}`)
        ? `scope.${item.id}`
        : `scope.w1.${item.id}`;
    if (!scopeIds.has(scopeOutcomeId)) {
      scopeIds.add(scopeOutcomeId);
      scopeOutcomes.push({ id: scopeOutcomeId, description: item.title });
    }

    const built = buildItemRequirement(
      item,
      scopeOutcomeId,
      targetStatus,
      resourcesById,
      mappingsByItem,
    );

    if (reqIds.has(built.id)) {
      const existingReqIdx = requirements.findIndex(r => r.id === built.id);
      const existingReq = requirements[existingReqIdx];
      const existingOutcomeIds = new Set((existingReq.outcomes ?? []).map(o => o.id));
      const missingOutcomes = built.outcomes.filter(o => !existingOutcomeIds.has(o.id));
      if (missingOutcomes.length > 0) {
        requirements[existingReqIdx] = {
          ...existingReq,
          outcomes: [...(existingReq.outcomes ?? []), ...missingOutcomes],
        };
      }
    } else {
      reqIds.add(built.id);
      requirements.push(built);
    }

    for (const o of item.content.outcomes) covered.add(o.id);
    coveredOutcomeByItem.set(item.id, covered);
  }

  return {
    scope: existingScope
      ? { ...existingScope, outcomes: scopeOutcomes }
      : {
          audience: 'Người học muốn nắm vững lộ trình có hệ thống từ nền tảng tới thực hành.',
          inScope: ['Chủ đề trọng tâm theo chuẩn năng lực thực tế'],
          outOfScope: [],
          entryAssumptions: ['Hoàn thành các mục tiên quyết trước khi chuyển giai đoạn nâng cao.'],
          outcomes: scopeOutcomes,
        },
    coverageManifest: {
      requirements,
      ...(existingManifest?.benchmarks ? { benchmarks: existingManifest.benchmarks } : {}),
    },
  };
}

export function applyWave1RoadmapUpgrades(
  roadmaps: Roadmap[],
  specs: Wave1RoadmapSpec[],
  lookup: CatalogLookup,
): Roadmap[] {
  const bySlug = new Map(specs.map(s => [s.slug, s]));
  const itemById = new Map(lookup.items.map(i => [i.id, i]));
  const resourcesById = new Map(lookup.resources.map(r => [r.id, r]));
  const mappingsByItem = new Map<string, RoadmapItemResourceMapping[]>();
  for (const m of lookup.itemResourceMappings) {
    const list = mappingsByItem.get(m.itemId) ?? [];
    list.push(m);
    mappingsByItem.set(m.itemId, list);
  }

  return roadmaps.map(roadmap => {
    const spec = bySlug.get(roadmap.slug);
    if (!spec) return roadmap;

    const oldPlacementsById = new Map(roadmap.placements.map(p => [p.id, p]));
    const oldRelByEdge = new Map(
      (roadmap.relations ?? []).map(rel => [
        `${rel.fromPlacementId}->${rel.toPlacementId}`,
        rel,
      ]),
    );

    const branchChoiceById = new Map<string, { choiceSetId: string; candidateId: string }>();
    for (const cs of roadmap.choiceSets ?? []) {
      for (const cand of cs.candidates ?? []) {
        if (cand.branchId) {
          branchChoiceById.set(cand.branchId, { choiceSetId: cs.id, candidateId: cand.id });
        }
      }
    }

    const nextPlacements: RoadmapPlacement[] = spec.placements.map(p => {
      const oldP = oldPlacementsById.get(p.placementId);
      const item = itemById.get(p.itemId);
      if (!item) throw new Error(`[${roadmap.slug}] unknown itemId ${p.itemId}`);
      const membership = p.branchId
        ? oldP?.choiceMembership ?? branchChoiceById.get(p.branchId)
        : undefined;
      const placement: RoadmapPlacement = {
        id: p.placementId,
        itemId: p.itemId,
        groupId: p.groupId,
        order: p.order,
        importance: p.importance ?? oldP?.importance ?? 'REQUIRED',
        context:
          p.context ??
          oldP?.context ??
          `${item.title}: trọng tâm thực hành trong lộ trình ${roadmap.title}.`,
        ...(p.branchId ? { branchId: p.branchId } : {}),
        ...(membership ? { choiceMembership: membership } : {}),
      };
      return placement;
    });

    const placementTitleById = new Map(
      nextPlacements.map(p => [p.id, itemById.get(p.itemId)?.title ?? p.itemId]),
    );
    const nextRelations: RoadmapRelation[] = spec.relations.map(
      ([fromId, toId, relType = 'PREREQUISITE', reason], idx) => {
        const oldRel = oldRelByEdge.get(`${fromId}->${toId}`);
        return {
          id: oldRel?.id ?? `${roadmap.slug}.rel.w1.${idx + 1}`,
          fromPlacementId: fromId,
          toPlacementId: toId,
          type: relType,
          reason:
            reason ??
            oldRel?.reason ??
            `Hoàn thành ${placementTitleById.get(fromId) ?? fromId} trước khi tiếp cận ${placementTitleById.get(toId) ?? toId}.`,
        };
      },
    );

    const updatedBranches = (roadmap.branches ?? []).map(branch => {
      const nextStatus = spec.branchStatusUpdates?.[branch.id] ?? branch.status;
      const branchPlacements = nextPlacements.filter(
        p => !p.branchId || p.branchId === branch.id,
      );
      const manifestStatus = nextStatus === 'SUPPORTED' ? 'ACCEPTED' : 'PARTIAL';
      const extended = extendManifestForPlacements(
        branch.coverageManifest,
        branch.scope,
        branchPlacements,
        manifestStatus,
        itemById,
        resourcesById,
        mappingsByItem,
      );
      return {
        ...branch,
        status: nextStatus,
        scope: extended.scope,
        coverageManifest: extended.coverageManifest,
      };
    });

    const rootStatus = roadmap.status === 'SUPPORTED' ? 'ACCEPTED' : 'PARTIAL';
    const rootPlacements =
      updatedBranches.length > 0 && roadmap.status === 'SUPPORTED'
        ? nextPlacements.filter(p => !p.branchId)
        : nextPlacements;
    const rootExtended = extendManifestForPlacements(
      roadmap.coverageManifest,
      roadmap.scope,
      rootPlacements,
      rootStatus,
      itemById,
      resourcesById,
      mappingsByItem,
    );

    return {
      ...roadmap,
      ...(spec.description ? { description: spec.description } : {}),
      groups: spec.groups,
      placements: nextPlacements,
      relations: nextRelations,
      branches: updatedBranches,
      scope: rootExtended.scope,
      coverageManifest: rootExtended.coverageManifest,
    };
  });
}
