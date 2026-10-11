// Audit artifact reconciliation only; no product modules imported.
const fs = require('node:fs');
const path = require('node:path');
const base = __dirname;
const read = name => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8').replace(/^\uFEFF/, ''));
const inventory = read('test-case-inventory.json');
const accounting = read('source-accounting.json');
const setups = read('test-setup-inventory.json');
const setupReviews = new Map();
for (const name of ['icm-setup-review.json','course-setup-review.json','learning-setup-review.json','web-setup-review.json','root-setup-review.json']) {
  if (!fs.existsSync(path.join(base,name))) continue;
  const review=read(name);
  for(const row of review.rows||review.cases||[])setupReviews.set(row.file,{...row,reviewArtifact:name});
}
const maps = ['root-web-test-map.json', 'e2e-test-map.json', 'course-test-map.json', 'identity-commerce-media-test-map.json', 'learning-test-map.json'];
const joined = new Map();
const errors = [];
const summaries = [];
for (const name of maps) {
  const map = read(name), rows = map.rows || map.cases;
  for (const row of rows) {
    if (joined.has(row.auditId)) errors.push({type:'DUPLICATE',id:row.auditId,files:[joined.get(row.auditId).name,name]});
    joined.set(row.auditId,{name,row});
  }
  const variants=map.runnerVariantCount||map.semanticReview?.runnerVariants||map.executionReconciliation?.totalExecutedVariants||map.executionReconciliation?.totalVariants||(name==='root-web-test-map.json'?rows.reduce((n,row)=>n+(row.runnerVariants?.length||0),0):null);
  summaries.push({map:name,declarations:rows.length,runnerVariants:variants});
}
const cases = inventory.cases.map(original => {
  const match = joined.get(original.auditId);
  if (!match) { errors.push({type:'MISSING',id:original.auditId}); return {auditId:original.auditId,verdict:'UNKNOWN unmapped'}; }
  const {row,name}=match;
  const callback=row.callback||row.callbackSetupAndExecution;
  if (row.file!==original.file||row.line!==original.line||callback!==original.callback) errors.push({type:'IDENTITY_OR_CALLBACK_CHANGED',id:original.auditId,map:name});
  const result=row.result;
  const e2e=name==='e2e-test-map.json';
  const action=row.auditAssessment?.action||row.proposedActionReason||row.dispositionReason||row.testDisposition;
  const setup=row.setupEvidence||row.setup||setups.find(s=>s.file===original.file);
  const imports=row.sourceMapping||row.testImports||row.sourceMappingReview?.imports||[];
  const fileGraph=accounting.sourceGraph.find(s=>s.file===original.file);
  const staticImports=(fileGraph?.imports||[]).map(i=>({specifier:i.specifier,resolved:i.resolved,topLevelCalls:accounting.sourceGraph.find(g=>g.file===i.resolved)?.topLevelCalls||[],limit:'AST import-risk trace only; route/provider/DB execution is not inferred from call names'}));
  return {
    auditId:original.auditId,file:original.file,line:original.line,title:original.title,suite:original.suites,
    owningPackage:original.owner,semanticMap:name,rawCallbackAndAssertions:'test-case-inventory.json#'+original.auditId,
    behavior:row.behaviorFamily||row.behavior,sourceAndCaller:row.sourceAndCaller||row.auditAssessment?.sourceCaller||row.callerJourney||imports,
    assertionMeaning:row.auditAssessment?.assertionInterpretation||row.semanticOverlay||row.assertionVerdict||row.assertionEvidenceSummary,
    assertionCount:original.assertions.length,setupAndCleanupEvidence:setup||row.setupRef,setupSideEffectReview:setupReviews.get(original.file)||{moduleSideEffects:'UNKNOWN/PENDING actual per-file import/hook review'},staticImportRisk:staticImports,
    productAlignment:row.productAlignment,proposedAction:row.proposedAction||row.testDisposition,dispositionReason:action,
    result:e2e?{observations:row.observedRuns,notRunReason:row.notRunReason,discoveredVariants:row.discoveredVariants,discoveryJoin:row.variantJoinStatus}:result,
    executionEvidence:row.executionEvidence||row.runnerVariants||row.result,
    maintainedStatus:e2e?(original.file.endsWith('m5-ai-development.spec.ts')?'FROZEN EXCLUDED; NOT RUN':'MAINTAINED; collected, observed or specific NOT RUN restriction'): 'MAINTAINED ASSERTION; executed owner or supplemental runner; normal discovery gaps remain distinct',
    limitation:row.limitations||row.auditAssessment?.limits||row.globalSetup||'Exact assertion evidence only; full browser/owner/provider acceptance is not inferred',
  };
});
for(const id of joined.keys())if(!inventory.cases.some(c=>c.auditId===id))errors.push({type:'EXTRA',id});
const e2e=read('e2e-test-map.json');
const unresolvedE2E=e2e.cases.filter(c=>/PENDING/.test(c.variantJoinStatus));
const report={capturedAt:new Date().toISOString(),revision:inventory.revision||'f17b29a4b92633ead769db39529aaa4ffb2bb5ce',universe:{declarations:inventory.cases.length,files:new Set(inventory.cases.map(c=>c.file)).size,uniqueIds:joined.size,maps:summaries,e2eMaintainedResolvedVariants:e2e.maintainedResolvedVariants,e2eFrozenDeclarations:e2e.frozenDeclarations},reconciliation:{errors,unresolvedE2E:unresolvedE2E.map(c=>c.auditId),identityAndRawCallbackPreserved:errors.length===0,limit:'Complete ID/metadata join is not Audit Completion Gate PASS; semantic source review and explicit runtime/data/disposition evidence remain required.'},cases};
fs.writeFileSync(path.join(base,'audit-case-register.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({universe:report.universe,reconciliation:report.reconciliation}));
if(errors.length||unresolvedE2E.length)process.exitCode=1;
