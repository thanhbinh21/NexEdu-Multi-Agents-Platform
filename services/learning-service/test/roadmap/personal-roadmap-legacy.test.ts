import { describe, expect, it } from 'vitest';
import { personalLegacyPreview, composePersonalLegacy } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-legacy.js';
const source: any = { id: '01000000-0000-4000-8000-000000000001', ownerId: 'owner', title: 'Old path', revision: 2, unitRefs: [{ nodeId: 'node.html', title: 'HTML', contexts: [] }, { nodeId: 'node.css', title: 'CSS', contexts: [] }] };
describe('voluntary personal roadmap legacy import', () => {
  it('requires owned source and leaves every row unmapped regardless of matching title', () => {
    expect(() => personalLegacyPreview('foreign', 'KNOWLEDGE_PATH', source)).toThrow(/nguồn/i);
    const preview = personalLegacyPreview('owner', 'KNOWLEDGE_PATH', source);
    expect(preview.rows).toHaveLength(2);
    expect(preview.rows.every(row => row.resolution === 'UNMAPPED')).toBe(true);
    expect(preview.rows[0].legacyPath).toBe(`/dashboard/knowledge-paths/${source.id}?unit=node.html`);
  });
  it('coalesces explicit exact mappings and retains source provenance without source mutation', () => {
    const before = structuredClone(source);
    const preview = personalLegacyPreview('owner', 'KNOWLEDGE_PATH', source);
    const result = composePersonalLegacy(preview, preview.rows.map(row => ({ legacyRefKey: row.legacyRefKey, canonicalItemId: 'item.html' })), [], new Set(['item.html']));
    expect(result.placements).toHaveLength(1);
    expect(result.legacyImport?.rows.map(row => row.placementId)).toEqual(['canonical.item.html', 'canonical.item.html']);
    expect(source).toEqual(before);
  });
  it('allows known empty composition and explicit safe historical links only', () => {
    const preview = personalLegacyPreview('owner', 'KNOWLEDGE_PATH', source);
    expect(composePersonalLegacy(preview, [], [], new Set()).placements).toEqual([]);
    const result = composePersonalLegacy(preview, [], [preview.rows[0].legacyRefKey], new Set());
    expect(result.privateItems[0].link).toEqual({ kind: 'HISTORICAL', path: preview.rows[0].legacyPath });
    expect(() => composePersonalLegacy(preview, [], ['unknown'], new Set())).toThrow();
    expect(() => composePersonalLegacy(preview, [{ legacyRefKey: preview.rows[0].legacyRefKey, canonicalItemId: 'item.hidden' }], [], new Set())).toThrow();
  });
  it('fingerprints actual source change, rejects malformed refs, and never fabricates unsafe URLs', () => {
    const preview = personalLegacyPreview('owner', 'KNOWLEDGE_PATH', source);
    expect(personalLegacyPreview('owner', 'KNOWLEDGE_PATH', { ...source, revision: 3 }).sourceFingerprint).not.toBe(preview.sourceFingerprint);
    expect(() => personalLegacyPreview('owner', 'KNOWLEDGE_PATH', { ...source, unitRefs: [{ nodeId: 'javascript:alert(1)', title: 'Unsafe' }] })).toThrow();
  });
});
