// Public citation metadata never exposes internal processing grants or reviewed snapshots.
export function publicSourceReferences(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  const keys = ['title', 'uri', 'owner', 'version', 'reviewedAt', 'accessedAt', 'locator', 'useBasis', 'attribution'];
  return value.filter(item=>item && typeof item==='object' && !Array.isArray(item)).map(item=>Object.fromEntries(keys.flatMap(key=>typeof item[key]==='string'?[[key,item[key]]]:[])));
}
