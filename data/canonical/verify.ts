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

const EXPECTED_HASH = '28a91a89238ccefc7f0753a0b5e1ae82e372f0e8c8a2c388f580a57d01bc4469';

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

console.log('Sources count:', dataset.sources.length, '(expected 491)');
assert.strictEqual(dataset.sources.length, 491);

console.log('Resources count:', dataset.resources.length, '(expected 232)');
assert.strictEqual(dataset.resources.length, 232);

console.log('Item-resource mappings count:', dataset.itemResourceMappings.length, '(expected 306)');
assert.strictEqual(dataset.itemResourceMappings.length, 306);

assert.deepStrictEqual(dataset, ROADMAP_DATASET, 'Dataset does not match ROADMAP_DATASET!');

console.log('ALL INVARIANTS PASSED PERFECTLY!');
