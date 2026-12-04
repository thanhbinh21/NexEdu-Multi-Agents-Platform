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

const EXPECTED_HASH = '0d72207a32cc8b3d522430a4cc37278b4a6752cee713d3201e4338df35c9ec95';

const dataset = buildRoadmapCatalog();
const actualHash = createHash('sha256').update(JSON.stringify(canonical(dataset))).digest('hex');

console.log('--- Canonical Data Verification ---');
console.log('Expected Hash:', EXPECTED_HASH);
console.log('Actual Hash:  ', actualHash);
assert.strictEqual(actualHash, EXPECTED_HASH, `Hash mismatch!`);

console.log('Roadmaps count:', dataset.roadmaps.length, '(expected 70)');
assert.strictEqual(dataset.roadmaps.length, 70);

console.log('Items count:', dataset.items.length, '(expected 142)');
assert.strictEqual(dataset.items.length, 142);

console.log('Sources count:', dataset.sources.length, '(expected 581)');
assert.strictEqual(dataset.sources.length, 581);

console.log('Resources count:', dataset.resources.length, '(expected 324)');
assert.strictEqual(dataset.resources.length, 324);

console.log('Item-resource mappings count:', dataset.itemResourceMappings.length, '(expected 367)');
assert.strictEqual(dataset.itemResourceMappings.length, 367);

assert.deepStrictEqual(dataset, ROADMAP_DATASET, 'Dataset does not match ROADMAP_DATASET!');

console.log('ALL INVARIANTS PASSED PERFECTLY!');
