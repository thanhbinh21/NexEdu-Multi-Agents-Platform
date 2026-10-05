import { describe, expect, it } from 'vitest';
import { classifyHttp, assertFrozenGate, assertNextAttempt, assertStudyShape, qualifyCandidate, assertOutputReview } from '../../scripts/m5-recovery.mjs';
const ledger = (model: string, caseId: string, status: string, attemptId='1') => [{event:'ATTEMPT_STARTED',model,caseId,attemptId},{event:'RESULT',model,caseId,status,attemptId}];

describe('M5 recovery measurement gates', () => {
  it('distinguishes access, quota and transient service outcomes', () => {
    expect([401,403,429,503,400,500,408,504].map(classifyHttp)).toEqual(['ACCESS_DENIED','ACCESS_DENIED','QUOTA_LIMIT','PROVIDER_503','REQUEST_REJECTED','PROVIDER_ERROR','TIMEOUT','TIMEOUT']);
  });
  it('requires independent PASS tied to exact immutable inputs', () => {
    const hashes = { corpus: 'a', protocol: 'b', runner: 'c' };
    expect(() => assertFrozenGate(hashes, { status:'PASS', hashes })).not.toThrow();
    expect(() => assertFrozenGate(hashes, { status:'FAIL', hashes })).toThrow();
    expect(() => assertFrozenGate(hashes, { status:'PASS', hashes:{...hashes, corpus:'changed'} })).toThrow();
  });
  it('blocks replay, skips and subsequent calls before factual review', () => {
    const order=['A','B'];
    expect(assertNextAttempt([],[], 'model',order,'A')).toBe(0);
    const attempts=ledger('model','A','SCHEMA_VALID');
    expect(() => assertNextAttempt(attempts,[], 'model',order,'B')).toThrow();
    expect(() => assertNextAttempt(attempts,[{attemptId:'1',status:'PASS'}], 'model',order,'A')).toThrow();
    expect(assertNextAttempt(attempts,[{attemptId:'1',status:'PASS'}], 'model',order,'B')).toBe(1);
  });
  it('stops a failed candidate and the whole lane on critical review', () => {
    expect(() => assertNextAttempt(ledger('model','A','TIMEOUT'),[], 'model',['A','B'],'B')).toThrow();
    expect(() => assertNextAttempt(ledger('other','A','SCHEMA_VALID'),[{attemptId:'1',status:'GROUNDING_FAIL',critical:true}], 'model',['A','B'],'A')).toThrow();
  });
  it('rejects duplicate cases, orphan results and mismatched start/result IDs', () => {
    const reviews=[{attemptId:'1',status:'PASS'},{attemptId:'2',status:'PASS'}];
    expect(() => assertNextAttempt([...ledger('model','A','SCHEMA_VALID'),...ledger('model','A','SCHEMA_VALID','2')],reviews,'model',['A','B','C'],'C')).toThrow();
    expect(() => assertNextAttempt(ledger('model','A','SCHEMA_VALID').slice(1),reviews,'model',['A','B'],'B')).toThrow();
    expect(() => assertNextAttempt([...ledger('model','A','SCHEMA_VALID'),...ledger('model','B','SCHEMA_VALID')],reviews,'model',['A','B','C'],'C')).toThrow();
  });
  it('requires terminal review of previous candidates and malformed returned output', () => {
    expect(() => assertNextAttempt(ledger('other','A','SCHEMA_VALID'),[{attemptId:'1',status:'PENDING'}],'model',['A'],'A')).toThrow();
    const malformed=ledger('other','A','SCHEMA_FAIL');
    malformed[1].syntheticRawOutput='invalid JSON';
    expect(() => assertNextAttempt(malformed,[],'model',['A'],'A')).toThrow();
    expect(assertNextAttempt(malformed,[{attemptId:'1',status:'SCHEMA_FAIL'}],'model',['A'],'A')).toBe(0);
  });
  it('refuses held-out, skipped modes and unapproved models before measurement', () => {
    expect(typeof assertStudyShape).toBe('function');
    expect(() => assertStudyShape({tasks:[{split:'heldout'}]},{})).toThrow();
    expect(() => assertStudyShape({tasks:[]},{taskIds:[],candidates:[]})).toThrow();
  });
  it('never qualifies a partial or slow comparison, even when remaining outputs pass', () => {
    expect(typeof qualifyCandidate).toBe('function');
    const ids=['A','B','C','D'];
    const results=ids.map((caseId,i)=>({event:'RESULT',model:'m',caseId,attemptId:String(i),status:'SCHEMA_VALID',latencyMs:1000}));
    const reviews=ids.map((_,i)=>({attemptId:String(i),status:'PASS',allClaimsReviewed:true,rubric:{correctness:2,sourceSupport:2,alignment:2,clarity:2,technicalUsefulness:1}}));
    expect(qualifyCandidate(results,reviews,'m',ids).qualified).toBe(true);
    expect(qualifyCandidate(results.slice(0,3),reviews,'m',ids).qualified).toBe(false);
    expect(qualifyCandidate(results.map((r,i)=>i===0?{...r,latencyMs:21000}:r),reviews,'m',ids).qualified).toBe(false);
  });
  it('rejects a claimed PASS without complete factual field and comparator coverage', () => {
    expect(typeof assertOutputReview).toBe('function');
    const task={claimOracle:{claims:[{claimId:'fact'}]},expected:{facts:[{text:'GET reads'}]}};
    const review={status:'PASS',critical:false,allClaimsReviewed:true,rubric:{correctness:2,sourceSupport:2,alignment:2,clarity:2,technicalUsefulness:1}};
    expect(()=>assertOutputReview(review,task)).toThrow();
    const complete={...review,reviewedComparatorClaimIds:['fact'],expectedFactChecks:[true],claimChecks:['summary','mentalModel','examples','counterexamples','misconceptions','tradeoffs','verificationCues'].map(field=>({field,note:'Source-supported; all statements inspected.'}))};
    expect(()=>assertOutputReview(complete,task)).not.toThrow();
    expect(()=>assertOutputReview({...complete,allClaimsReviewed:false},task)).toThrow();
    expect(()=>assertOutputReview({...complete,rubric:{...review.rubric,sourceSupport:0}},task)).toThrow();
  });
});
