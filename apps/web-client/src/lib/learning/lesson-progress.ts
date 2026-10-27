export function hasUnpersistedLessonProgress(position: number, persistedPosition: number): boolean {
  if (!Number.isFinite(position) || !Number.isFinite(persistedPosition)) return false;
  return Math.max(0, Math.floor(position)) !== Math.max(0, Math.floor(persistedPosition));
}
