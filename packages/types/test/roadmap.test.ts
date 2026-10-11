import { describe,it,expect } from 'vitest';
import { emptyRoadmapDataset, roadmapNextItem, roadmapProgressSummary, validateRoadmapDataset } from '../src/roadmap.js';
describe('canonical Roadmap validation',()=>{
  it('accepts an empty editable catalog but rejects versioned/unknown fields and malformed input',()=>{
    expect(validateRoadmapDataset(emptyRoadmapDataset())).toEqual([]);
    expect(validateRoadmapDataset({...emptyRoadmapDataset(),schemaVersion:2})).not.toEqual([]);
    expect(validateRoadmapDataset({items:[null]})).not.toEqual([]);
  });
});

describe('roadmap learner progress summaries',()=>{
  const roadmap:any={placements:[
    {id:'p1',itemId:'required',importance:'REQUIRED',order:0},
    {id:'p2',itemId:'branch',importance:'REQUIRED',order:1,choiceMembership:{choiceSetId:'choice',candidateId:'candidate'}},
    {id:'p3',itemId:'optional',importance:'OPTIONAL',order:2},
    {id:'p4',itemId:'recommended',importance:'RECOMMENDED',order:3},
  ],choiceSets:[{id:'choice',required:true,candidates:[{id:'candidate'}]}]};

  it('separates importance counts and leaves unresolved required choices without a percentage',()=>{
    expect(roadmapProgressSummary(roadmap,{required:'COMPLETED',branch:'COMPLETED',optional:'COMPLETED',recommended:'REVIEWED'},{})).toEqual({
      requiredTotal:1,requiredCompleted:1,recommendedTotal:1,recommendedCompleted:0,optionalTotal:1,optionalCompleted:1,
      unresolvedRequiredChoices:['choice'],percent:null,
    });
  });

  it('excludes skipped placements when suggesting the next item, while retaining explicit resume',()=>{
    const route:any={...roadmap,choiceSets:[],placements:[
      {id:'p1',itemId:'first',importance:'REQUIRED',order:0},
      {id:'p2',itemId:'second',importance:'REQUIRED',order:1},
    ]};
    expect(roadmapNextItem(route,{}, {}, 'first', ['p1'])).toBe('second');
    expect(roadmapNextItem(route,{}, {}, 'first', [])).toBe('first');
  });

  it('returns no percentage when the selected route has no required Items',()=>{
    const route:any={...roadmap,choiceSets:[],placements:[{id:'p1',itemId:'optional',importance:'OPTIONAL',order:0}]};
    expect(roadmapProgressSummary(route,{optional:'COMPLETED'},{})).toMatchObject({requiredTotal:0,requiredCompleted:0,optionalTotal:1,percent:null});
  });

  it('changes the denominator with the selected alternative while retaining shared completion',()=>{
    const route:any={...roadmap,placements:[
      {id:'core',itemId:'shared.core',importance:'REQUIRED',order:0},
      {id:'java',itemId:'branch.java',importance:'REQUIRED',order:1,choiceMembership:{choiceSetId:'choice',candidateId:'java'}},
      {id:'kotlin.one',itemId:'branch.kotlin.one',importance:'REQUIRED',order:2,choiceMembership:{choiceSetId:'choice',candidateId:'kotlin'}},
      {id:'kotlin.two',itemId:'branch.kotlin.two',importance:'REQUIRED',order:3,choiceMembership:{choiceSetId:'choice',candidateId:'kotlin'}},
    ],choiceSets:[{id:'choice',required:true,candidates:[{id:'java'},{id:'kotlin'}]}]};
    const statuses={ 'shared.core':'COMPLETED' as const };
    expect(roadmapProgressSummary(route,statuses,{choice:'java'})).toMatchObject({requiredTotal:2,requiredCompleted:1,percent:50});
    expect(roadmapProgressSummary(route,statuses,{choice:'kotlin'})).toMatchObject({requiredTotal:3,requiredCompleted:1,percent:33});
    expect(roadmapNextItem(route,statuses,{choice:'kotlin'},'branch.java')).toBe('branch.kotlin.one');
  });

  it('keeps a skipped required Item in the denominator while its shared status remains incomplete',()=>{
    const route:any={...roadmap,choiceSets:[],placements:[{id:'required',itemId:'required.item',importance:'REQUIRED',order:0}]};
    const statuses={'required.item':'LEARNING' as const};
    expect(roadmapNextItem(route,statuses,{},null,['required'])).toBeNull();
    expect(roadmapProgressSummary(route,statuses,{})).toMatchObject({requiredTotal:1,requiredCompleted:0,percent:0});
  });
});
