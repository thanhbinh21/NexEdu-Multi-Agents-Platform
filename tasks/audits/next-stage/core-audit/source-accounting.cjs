// Audit-only static accounting. Never imports product modules or executes source.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const ts = require('typescript');
const base = __dirname;
const original = JSON.parse(fs.readFileSync(path.join(base, 'file-inventory.json'), 'utf8'));
const tracked = cp.execFileSync('git', ['-c', 'safe.directory=F:/khoaluan_final/nexedu', 'ls-files'], {encoding:'utf8'}).trim().split(/\r?\n/);
const extra = tracked.filter(f => /\.(sql|css|ya?ml|toml|ps1|sh|jsonl|mts)$/.test(f) || /(^|\/)Dockerfile[^/]*$/.test(f) || /^[^/]+\.(json|mjs|cjs|ts)$/.test(f) || /(^|\/)(\.dockerignore|\.gitignore|\.nvmrc|\.npmrc|\.env(?:\.production)?\.example)$/.test(f) || /scripts\/fixtures\/.*\.(txt|claimed)$/.test(f));
const universe = [...new Set([...original.files.map(f=>f.file), ...extra])].sort();
const graph = [], routes = [], supplement = [];
const allNames = new Map();
for (const file of universe) {
  const raw = fs.readFileSync(file,'utf8');
  if (!original.files.some(f=>f.file===file)) supplement.push({file,sha256:crypto.createHash('sha256').update(raw).digest('hex'),lines:raw.split(/\r?\n/).length,reviewStatus:'STATIC ACCOUNTED; exact diff/migration/template review only where register cites file, otherwise semantic review UNKNOWN'});
  if (!/\.(tsx?|mjs|cjs|js)$/.test(file)) continue;
  const source = ts.createSourceFile(file,raw,ts.ScriptTarget.Latest,true,file.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  const line = n => source.getLineAndCharacterOfPosition(n.getStart(source)).line+1;
  const item = {file,imports:[],exports:[],topLevelCalls:[],scheduled:[],apiPathLiterals:[],limit:'Static source accounting; import resolution does not establish registration, policy, dynamic/external usage or full semantic review'};
  const resolve = spec => {
    let p;
    if(spec.startsWith('.'))p=path.posix.normalize(path.posix.join(path.posix.dirname(file),spec));
    else if(spec.startsWith('@/')&&file.startsWith('apps/web-client/'))p='apps/web-client/src/'+spec.slice(2);
    else if(spec.startsWith('@lms/')) {const name=spec.slice(5).split('/')[0];if(universe.some(f=>f.startsWith('packages/'+name+'/')))p='packages/'+name+'/src/index';}
    if(!p)return null;
    const bare=p.replace(/\.(js|mjs|cjs)$/,'');
    return [p,bare+'.ts',bare+'.tsx',bare+'.mjs',bare+'.cjs',bare+'/index.ts',bare+'/index.tsx'].find(x=>universe.includes(x))||'UNRESOLVED:'+p;
  };
  for(const stmt of source.statements) {
    if(ts.isImportDeclaration(stmt)||ts.isExportDeclaration(stmt)){
      const spec=stmt.moduleSpecifier&&ts.isStringLiteral(stmt.moduleSpecifier)?stmt.moduleSpecifier.text:null;
      if(spec)item.imports.push({line:line(stmt),specifier:spec,resolved:resolve(spec),kind:ts.isExportDeclaration(stmt)?'REEXPORT':'IMPORT'});
    }
    if(stmt.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)){
      const names=stmt.name?[stmt.name.getText(source)]:ts.isVariableStatement(stmt)?stmt.declarationList.declarations.map(d=>d.name.getText(source)):[];
      for(const name of names)item.exports.push({name,line:line(stmt),default:stmt.modifiers.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword)});
    }
    // Top-level direct calls are execution-risk evidence, not proof a guarded branch runs.
    const inspectTop=n=>{if(ts.isFunctionLike(n)||ts.isClassDeclaration(n))return;if(ts.isCallExpression(n)||ts.isNewExpression(n))item.topLevelCalls.push({line:line(n),callee:n.expression.getText(source)});ts.forEachChild(n,inspectTop);};
    inspectTop(stmt);
  }
  const visit=n=>{
    if(ts.isIdentifier(n))allNames.set(n.text,(allNames.get(n.text)||0)+1);
    if(ts.isStringLiteral(n)&&/^(?:\/)?(?:api|internal|course\/api|auth\/|learning\/api|payment\/api|media\/api|notification\/api)\//.test(n.text))item.apiPathLiterals.push({line:line(n),path:n.text});
    if(ts.isMethodDeclaration(n)&&ts.canHaveDecorators(n)){
      const dec=ts.getDecorators(n)||[];
      const d=dec.filter(x=>ts.isCallExpression(x.expression)).map(x=>({name:x.expression.expression.getText(source),args:x.expression.arguments.map(a=>a.getText(source))}));
      const route=d.find(x=>/^(Get|Post|Put|Patch|Delete|Options|Head)$/.test(x.name));
      if(route){const cls=n.parent;const cd=ts.canHaveDecorators(cls)?(ts.getDecorators(cls)||[]):[];routes.push({file,line:line(n),symbol:n.name.getText(source),method:route.name.toUpperCase(),path:route.args[0]||"''",methodDecorators:d,classDecorators:cd.map(x=>x.expression.getText(source)),policyVerdict:'DECLARED BOUNDARY ONLY; body/service checks and module/global registration must be traced, current status unknown unless capability/register supplies evidence'});}
      if(d.some(x=>/Cron|Interval|Timeout/.test(x.name)))item.scheduled.push({line:line(n),symbol:n.name.getText(source),decorators:d.filter(x=>/Cron|Interval|Timeout/.test(x.name))});
    }
    ts.forEachChild(n,visit);
  };visit(source);graph.push(item);
}
const candidates=graph.flatMap(g=>g.exports.filter(e=>!e.default&&(allNames.get(e.name)||0)<=1).map(e=>({file:g.file,...e,disposition:'UNKNOWN CANDIDATE ONLY; exported interface/type, package/external consumer, string/dynamic/route registration and tooling calls require proof before removal'})));
const output={capturedAt:new Date().toISOString(),mode:'READ ALL listed authored files; parse without importing; no product execution',originalFiles:original.files.length,supplementalFiles:supplement.length,accountedFiles:universe.length,supplement,sourceGraph:graph,declaredRoutes:routes,unusedExportCandidates:candidates,limitations:['Static scan is not full semantic file review.','Generated files/node_modules/dist/.next excluded; private ENV/rendered local Kong secrets never read.','API literals are only explicit static paths; templates/external/dynamic dispatch remain bounded evidence gaps.','Export text occurrence is a candidate search aid, never consumer absence proof.']};
fs.writeFileSync(path.join(base,'source-accounting.json'),JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({accountedFiles:universe.length,supplementalFiles:supplement.length,parsedSourceFiles:graph.length,declaredRoutes:routes.length,unusedExportCandidates:candidates.length}));
