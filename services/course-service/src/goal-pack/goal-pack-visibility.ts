const DEVELOPMENT_ONLY_GOAL_PACK_KEYS = new Set([
  'nexedu-canonical-pack-foundation',
  'nexedu-canonical-pack-interview',
  'nexedu-canonical-pack-technology-update',
  // Retained Plan 2 Creator acceptance data, not source-controlled product corpus.
  'P2_CREATOR_PUBLIC_HTTP_RETRY',
  // Legacy Creator mutation acceptance pack; immutable historical metadata, never public product content.
  'CREATOR_MUTATION_OUTCOME_COMPANION',
  // M3 S4 lifecycle acceptance fixture; keep out of public discovery and goal selection.
  'M3_LIFECYCLE_ACCEPTANCE',
  'M5_AI_ACCEPTANCE',
]);

export function isDevelopmentOnlyGoalPackKey(key: string | undefined): boolean {
  return typeof key === 'string' && DEVELOPMENT_ONLY_GOAL_PACK_KEYS.has(key);
}

export function isDevelopmentOnlyGoalPack(version: { pack?: { key?: string } }): boolean {
  return isDevelopmentOnlyGoalPackKey(version.pack?.key);
}
