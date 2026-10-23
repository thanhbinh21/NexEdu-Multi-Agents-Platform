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

const EXPECTED_HASH = '5d0c6af5b3ee01ccfbb6fd1693c12c7a80def36ed59c88b1735f30d274ebf438';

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

console.log('Sources count:', dataset.sources.length, '(expected 486)');
assert.strictEqual(dataset.sources.length, 486);

console.log('Resources count:', dataset.resources.length, '(expected 221)');
assert.strictEqual(dataset.resources.length, 221);

console.log('Item-resource mappings count:', dataset.itemResourceMappings.length, '(expected 296)');
assert.strictEqual(dataset.itemResourceMappings.length, 296);

assert.deepStrictEqual(dataset, ROADMAP_DATASET, 'Dataset does not match ROADMAP_DATASET!');

console.log('ALL INVARIANTS PASSED PERFECTLY!');
