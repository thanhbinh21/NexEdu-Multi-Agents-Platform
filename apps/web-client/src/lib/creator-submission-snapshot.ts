export interface SubmissionSnapshotChange { field: string; before: string; after: string }

const fields = ['title', 'description', 'price', 'level', 'thumbnail', 'categoryId', 'promise', 'completionPolicy', 'creatorContent', 'sections'] as const;

function semanticValue(value: unknown, path = ''): unknown {
  if (Array.isArray(value)) return value.map(item => semanticValue(item, `${path}[]`));
  if (value && typeof value === 'object') {
    const generatedRow = ['sections[]', 'sections[].lessons[]', 'sections[].lessons[].transcripts[]'].includes(path);
    return Object.fromEntries(Object.entries(value).filter(([key]) => !(generatedRow && ['id', 'courseVersionId', 'sectionVersionId', 'createdAt', 'updatedAt'].includes(key))).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, semanticValue(item, `${path}.${key}`)]));
  }
  return value ?? null;
}

export function compareSubmissionSnapshots(live: Record<string, unknown> | null, frozen: Record<string, unknown>): SubmissionSnapshotChange[] {
  return fields.flatMap(field => {
    const before = JSON.stringify(semanticValue(live?.[field], field), null, 2);
    const after = JSON.stringify(semanticValue(frozen[field], field), null, 2);
    return before === after ? [] : [{ field, before, after }];
  });
}
