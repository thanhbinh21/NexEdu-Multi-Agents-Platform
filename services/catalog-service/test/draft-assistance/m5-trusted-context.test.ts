import { describe,it,expect,vi,afterEach } from 'vitest';
import { DraftAssistanceService } from '../../src/modules/creator-assistance/draft-assistance/draft-assistance.service.js';
const now=new Date('2026-10-04T12:00:00Z');
const source={title:'Public source',uri:'https://example.org/http',version:'v1',excerpt:'A server sends a response to the client after processing a request.'};
const body={packVersionId:'v',unitId:'u',expectedUpdatedAt:now.toISOString(),operation:'rewrite',selectedField:'summary',editIntent:'CLARIFY',allowSelectedFieldProcessing:true,claim:'PRIVATE CLAIM',unitOutline:'PRIVATE OUTLINE',learnerLevel:'BEGINNER',sourceBundle:[source]};
const version={id:'v',status:'DRAFT',updatedAt:now,pack:{ownerId:'owner',key:'public-pack'},units:[{id:'u',title:'PRIVATE TITLE',conceptKey:'PRIVATE CONCEPT',summary:'Current summary',mentalModel:'Model',examples:['Example'],counterexamples:['Counterexample'],misconceptions:['Misconception'],tradeoffs:['Tradeoff'],verificationCues:['Cue'],sourceReferences:[{...source,reviewedAt:now.toISOString(),useBasis:'LICENSED_REUSE',attribution:'Public test author'}]}]};
function db(){const tx:any={$queryRaw:vi.fn(async()=>[]),goalLearningPackVersion:{findUnique:vi.fn(async()=>version)},draftAssistanceProposal:{findUnique:vi.fn(async()=>null),updateMany:vi.fn(async()=>({count:0})),count:vi.fn(async()=>0)}};return {...tx,$transaction:vi.fn(async(fn:any)=>fn(tx))};}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe('M5 trusted Creator boundary',()=>{
 it('denies unreviewed source before any external request',async()=>{vi.stubEnv('DRAFT_ASSISTANCE_ENABLED','true');vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER','gemini');vi.stubGlobal('fetch',vi.fn());const service=new DraftAssistanceService(db() as any);await expect(service.createProposal(body,{userId:'owner',role:'CREATOR',requestId:'r'})).rejects.toMatchObject({code:'SOURCE_GRANT_REQUIRED'});expect(fetch).not.toHaveBeenCalled();});
 it('denies Admin export of another owners draft',async()=>{vi.stubEnv('DRAFT_ASSISTANCE_ENABLED','true');vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER','gemini');vi.stubGlobal('fetch',vi.fn());const service=new DraftAssistanceService(db() as any);await expect(service.createProposal(body,{userId:'admin',role:'ADMIN',requestId:'r'})).rejects.toMatchObject({code:'DRAFT_OWNER_MISMATCH'});expect(fetch).not.toHaveBeenCalled();});
});

it('requires stable request id before touching source or provider',async()=>{vi.stubEnv('DRAFT_ASSISTANCE_ENABLED','true');vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER','gemini');const service=new DraftAssistanceService({} as any);await expect(service.createProposal(body,{userId:'owner',role:'CREATOR',requestId:''})).rejects.toMatchObject({code:'IDEMPOTENCY_KEY_REQUIRED',status:400});});
