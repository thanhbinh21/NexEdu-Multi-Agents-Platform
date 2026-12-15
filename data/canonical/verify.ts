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

const EXPECTED_HASH = 'c17b49ad02410ba34ad28b37177c8ce06f20a3e82c4f532033f2c79372f4aa22';

const dataset = buildRoadmapCatalog();
const actualHash = createHash('sha256').update(JSON.stringify(canonical(dataset))).digest('hex');

console.log('--- Canonical Data Verification ---');
console.log('Expected Hash:', EXPECTED_HASH);
console.log('Actual Hash:  ', actualHash);
assert.strictEqual(actualHash, EXPECTED_HASH, `Hash mismatch!`);

console.log('Roadmaps count:', dataset.roadmaps.length, '(expected 72)');
assert.strictEqual(dataset.roadmaps.length, 72);

console.log('Items count:', dataset.items.length, '(expected 188)');
assert.strictEqual(dataset.items.length, 188);

console.log('Sources count:', dataset.sources.length, '(expected 690)');
assert.strictEqual(dataset.sources.length, 690);

console.log('Resources count:', dataset.resources.length, '(expected 515)');
assert.strictEqual(dataset.resources.length, 515);

console.log('Item-resource mappings count:', dataset.itemResourceMappings.length, '(expected 575)');
assert.strictEqual(dataset.itemResourceMappings.length, 575);

assert.deepStrictEqual(dataset, ROADMAP_DATASET, 'Dataset does not match ROADMAP_DATASET!');

console.log('ALL INVARIANTS PASSED PERFECTLY!');
