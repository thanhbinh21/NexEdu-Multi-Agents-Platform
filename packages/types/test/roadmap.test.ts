import { describe,it,expect } from 'vitest';
import { emptyRoadmapDataset,validateRoadmapDataset } from '../src/roadmap.js';
describe('canonical Roadmap validation',()=>{
  it('accepts an empty editable catalog but rejects versioned/unknown fields and malformed input',()=>{
    expect(validateRoadmapDataset(emptyRoadmapDataset())).toEqual([]);
    expect(validateRoadmapDataset({...emptyRoadmapDataset(),schemaVersion:2})).not.toEqual([]);
    expect(validateRoadmapDataset({items:[null]})).not.toEqual([]);
  });
});
