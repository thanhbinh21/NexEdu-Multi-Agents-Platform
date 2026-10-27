import type { GoalLearningPackDto, GoalLearningUnitSummaryDto } from '@/app/actions/learning';

export type LearningBridgeUnit = GoalLearningUnitSummaryDto & {
  packKey: string;
  packTitle: string;
};

export function flattenPublicLearningUnits(packs: GoalLearningPackDto[] | null | undefined): LearningBridgeUnit[] {
  return (packs ?? []).flatMap((pack) => (pack.units ?? []).map((unit) => ({
    ...unit,
    packKey: pack.key,
    packTitle: pack.title,
  })));
}

export function isPublicLearningUnit(unit: LearningBridgeUnit): boolean {
  return unit.courseId === null && unit.access !== 'ENROLLMENT_REQUIRED' && unit.access !== 'UNAVAILABLE';
}

export function resolvePublicLearningBridge(
  units: LearningBridgeUnit[],
  target: { unitIds?: string[]; conceptKeys?: string[] },
) {
  const unitIds = new Set(target.unitIds ?? []);
  const conceptKeys = new Set(target.conceptKeys ?? []);
  const exactMatches = [...new Map(units
    .filter((unit) => unitIds.has(unit.id) || conceptKeys.has(unit.conceptKey))
    .map((unit) => [unit.id, unit])).values()];

  return {
    available: exactMatches.filter(isPublicLearningUnit),
    gated: exactMatches.filter((unit) => !isPublicLearningUnit(unit)),
    allAvailable: units.filter(isPublicLearningUnit),
  };
}

export function getPublicPrerequisiteUnits(unit: LearningBridgeUnit, units: LearningBridgeUnit[]): LearningBridgeUnit[] {
  if (!unit.prerequisiteKeys?.length) return [];
  const availableByKey = new Map(units.filter(isPublicLearningUnit).map((candidate) => [candidate.key, candidate]));
  return unit.prerequisiteKeys.flatMap((key) => {
    const prerequisite = availableByKey.get(key);
    return prerequisite ? [prerequisite] : [];
  });
}
