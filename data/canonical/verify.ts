import { createHash } from 'node:crypto';
import assert from 'node:assert';
import { buildRoadmapCatalog } from './build-catalog.js';
import { ROADMAP_DATASET } from './dataset.js';

const canonical = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === 'object'
    ? Object.fromEntries(
        Object.entries(value)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, val]) => [key, canonical(val)])
      )
    : value;

const EXPECTED_HASH = '80383cc6b5252b9068a74e3bffb40967a78d90b517802933f6020a8d19e78456';

const dataset = buildRoadmapCatalog();
const actualHash = createHash('sha256').update(JSON.stringify(canonical(dataset))).digest('hex');

console.log('--- Canonical Data Verification ---');
console.log('Expected Hash:', EXPECTED_HASH);
console.log('Actual Hash:  ', actualHash);
assert.strictEqual(actualHash, EXPECTED_HASH, `Hash mismatch!`);

console.log('Roadmaps count:', dataset.roadmaps.length, '(expected 70)');
assert.strictEqual(dataset.roadmaps.length, 70);

console.log('Items count:', dataset.items.length, '(expected 139)');
assert.strictEqual(dataset.items.length, 139);

console.log('Sources count:', dataset.sources.length, '(expected 478)');
assert.strictEqual(dataset.sources.length, 478);

console.log('Resources count:', dataset.resources.length, '(expected 213)');
assert.strictEqual(dataset.resources.length, 213);

console.log('Item-resource mappings count:', dataset.itemResourceMappings.length, '(expected 287)');
assert.strictEqual(dataset.itemResourceMappings.length, 287);

assert.deepStrictEqual(dataset, ROADMAP_DATASET, 'Dataset does not match ROADMAP_DATASET!');

console.log('ALL INVARIANTS PASSED PERFECTLY!');
