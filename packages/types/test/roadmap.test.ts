import { describe,it,expect } from 'vitest';
import { emptyRoadmapDataset, normalizeRoadmapSearchText, publicRoadmapDataset, roadmapNextItem, roadmapProgressSummary, validateRoadmapDataset } from '../src/roadmap.js';
describe('canonical Roadmap validation',()=>{
  it('accepts an empty editable catalog but rejects versioned/unknown fields and malformed input',()=>{
    expect(validateRoadmapDataset(emptyRoadmapDataset())).toEqual([]);
    expect(validateRoadmapDataset({...emptyRoadmapDataset(),schemaVersion:2})).not.toEqual([]);
    expect(validateRoadmapDataset({items:[null]})).not.toEqual([]);
  });
});

describe('public Roadmap projection',()=>{
  it('normalizes Vietnamese search text across case, accents and whitespace',()=>{
    expect(normalizeRoadmapSearchText('  ĐỒ ÁN\t Docker  ')).toBe('do an docker');
  });

  const roadmap:any={id:'roadmap.frontend',status:'PREVIEW',slug:'frontend',kind:'ROLE_BASED',title:'Frontend',description:'Frontend path',
    groups:[{id:'group.core',title:'Core',order:0},{id:'group.preview',title:'Preview',order:1},{id:'group.draft',title:'Draft',order:2},{id:'group.retired',title:'Retired',order:3}],
    branches:[
      {id:'branch.preview',title:'Preview',status:'PREVIEW',choiceSetId:'choice.framework',coverageManifest:{requirements:[],benchmarks:[]}},
      {id:'branch.supported',title:'Supported',status:'SUPPORTED',choiceSetId:'choice.framework',coverageManifest:{requirements:[],benchmarks:[]}},
      {id:'branch.draft',title:'Draft',status:'DRAFT',choiceSetId:'choice.framework',coverageManifest:{requirements:[],benchmarks:[]}},
      {id:'branch.retired',title:'Retired',status:'RETIRED',choiceSetId:'choice.framework',coverageManifest:{requirements:[],benchmarks:[]}},
    ],
    choiceSets:[{id:'choice.framework',title:'Framework',required:true,candidates:[
      {id:'candidate.preview',kind:'BRANCH',branchId:'branch.preview'},
      {id:'candidate.supported',kind:'BRANCH',branchId:'branch.supported'},
      {id:'candidate.draft',kind:'BRANCH',branchId:'branch.draft'},
      {id:'candidate.retired',kind:'BRANCH',branchId:'branch.retired'},
    ]}],
    placements:[
      {id:'placement.core',itemId:'item.core',groupId:'group.core',order:0,importance:'REQUIRED',context:'Core'},
      {id:'placement.preview',itemId:'item.preview',groupId:'group.preview',order:1,importance:'REQUIRED',context:'Preview',branchId:'branch.preview',choiceMembership:{choiceSetId:'choice.framework',candidateId:'candidate.preview'}},
      {id:'placement.supported',itemId:'item.supported',groupId:'group.preview',order:2,importance:'REQUIRED',context:'Supported',branchId:'branch.supported',choiceMembership:{choiceSetId:'choice.framework',candidateId:'candidate.supported'}},
      {id:'placement.draft',itemId:'item.draft',groupId:'group.draft',order:3,importance:'REQUIRED',context:'Draft',branchId:'branch.draft',choiceMembership:{choiceSetId:'choice.framework',candidateId:'candidate.draft'}},
      {id:'placement.retired',itemId:'item.retired',groupId:'group.retired',order:4,importance:'REQUIRED',context:'Retired',branchId:'branch.retired',choiceMembership:{choiceSetId:'choice.framework',candidateId:'candidate.retired'}},
    ],
    relations:[
      {id:'relation.preview',type:'PREREQUISITE',fromPlacementId:'placement.core',toPlacementId:'placement.preview',reason:'Core first'},
      {id:'relation.supported',type:'PREREQUISITE',fromPlacementId:'placement.core',toPlacementId:'placement.supported',reason:'Core first'},
      {id:'relation.draft',type:'PREREQUISITE',fromPlacementId:'placement.core',toPlacementId:'placement.draft',reason:'Core first'},
    ],links:[{targetRoadmapId:'roadmap.public',reason:'Further learning'},{targetRoadmapId:'roadmap.draft',reason:'Unreleased'}],coverageManifest:{requirements:[],benchmarks:[]}};
  const item=(id:string)=>({id,title:id,summary:id,provenance:{sourceIds:[`source.${id}`]},content:{sourceIds:[`source.${id}`]}});
  const dataset:any={id:'catalog',roadmaps:[roadmap,
    {...roadmap,id:'roadmap.public',status:'PREVIEW',slug:'public',branches:[],choiceSets:[],placements:[],relations:[],links:[]},
    {...roadmap,id:'roadmap.draft',status:'DRAFT',slug:'draft',branches:[],choiceSets:[],placements:[],relations:[],links:[]}],
    items:['core','preview','supported','draft','retired'].map(id=>item(`item.${id}`)),
    sources:['item.core','item.preview','item.supported','item.draft','item.retired','resource.core','resource.preview','resource.draft','resource.retired'].map(id=>({id:`source.${id}`})),
    resources:['core','preview','draft','retired'].map(id=>({id:`resource.${id}`,sourceId:`source.resource.${id}`})),
    itemResourceMappings:['core','preview','draft','retired'].map(id=>({itemId:`item.${id}`,resourceId:`resource.${id}`,status:'REVIEWED'})).concat({itemId:'item.core',resourceId:'resource.missing',status:'REVIEWED'})};

  it('strips legacy branches and choiceSets when projecting public roadmaps and rejects them in validation',()=>{
    const projected=publicRoadmapDataset(dataset);
    const route=projected.roadmaps.find(row=>row.id==='roadmap.frontend')!;
    expect(route.branches).toEqual([]);
    expect(route.choiceSets).toEqual([]);
    expect(route.placements.map(placement=>placement.id)).toEqual(['placement.core','placement.preview','placement.supported','placement.draft','placement.retired']);
    expect(route.links.map((link:any)=>link.targetRoadmapId)).toEqual(['roadmap.public']);
    expect(validateRoadmapDataset(dataset)).toEqual(expect.arrayContaining([
      'Branching is not supported: roadmap.frontend/branches',
      'Branching is not supported: roadmap.frontend/choiceSets',
    ]));
  });
});

describe('roadmap learner progress summaries',()=>{
  const roadmap:any={placements:[
    {id:'p1',itemId:'required',importance:'REQUIRED',order:0},
    {id:'p2',itemId:'extra',importance:'REQUIRED',order:1},
    {id:'p3',itemId:'optional',importance:'OPTIONAL',order:2},
    {id:'p4',itemId:'recommended',importance:'RECOMMENDED',order:3},
  ],choiceSets:[]};

  it('separates importance counts without branch choices',()=>{
    expect(roadmapProgressSummary(roadmap,{required:'COMPLETED',extra:'COMPLETED',optional:'COMPLETED',recommended:'REVIEWED'},{})).toEqual({
      requiredTotal:2,requiredCompleted:2,recommendedTotal:1,recommendedCompleted:0,optionalTotal:1,optionalCompleted:1,
      unresolvedRequiredChoices:[],percent:100,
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

  it('returns no percentage when the route has no required Items',()=>{
    const route:any={...roadmap,choiceSets:[],placements:[{id:'p1',itemId:'optional',importance:'OPTIONAL',order:0}]};
    expect(roadmapProgressSummary(route,{optional:'COMPLETED'},{})).toMatchObject({requiredTotal:0,requiredCompleted:0,optionalTotal:1,percent:null});
  });

  it('keeps a skipped required Item in the denominator while its shared status remains incomplete',()=>{
    const route:any={...roadmap,choiceSets:[],placements:[{id:'required',itemId:'required.item',importance:'REQUIRED',order:0}]};
    const statuses={'required.item':'LEARNING' as const};
    expect(roadmapNextItem(route,statuses,{},null,['required'])).toBeNull();
    expect(roadmapProgressSummary(route,statuses,{})).toMatchObject({requiredTotal:1,requiredCompleted:0,percent:0});
  });
});
