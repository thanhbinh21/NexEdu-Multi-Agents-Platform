const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const base = __dirname;
const root = path.resolve(base, '../../../..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));
const slash = (value) => value.replaceAll('\\', '/');
const map = readJson('learning-test-map.json');
const setup = readJson('test-setup-inventory.json');
const setupByFile = new Map(setup.map((row) => [slash(row.file), row]));
const rootPkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const packageDirs = ['packages', 'services', 'apps'];
const packages = new Map();
for (const parent of packageDirs) {
  const directory = path.join(root, parent);
  if (!fs.existsSync(directory)) continue;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(directory, entry.name, 'package.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (manifest.name) packages.set(manifest.name, { directory: path.dirname(manifestPath), manifest });
    } catch {}
  }
}

function sourceFile(file) {
  const absolute = path.join(root, file);
  return ts.createSourceFile(file, fs.readFileSync(absolute, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

function decorators(node) {
  return ts.canHaveDecorators(node) ? ts.getDecorators(node) || [] : [];
}

function decoratorCall(decorator) {
  const expr = decorator.expression;
  if (ts.isCallExpression(expr)) return { name: expr.expression.getText(), args: expr.arguments.map((arg) => arg.getText().replace(/^['"]|['"]$/g, '')) };
  return { name: expr.getText(), args: [] };
}

function literalPaths(call, name) {
  const found = [];
  for (const decorator of call) {
    const item = decoratorCall(decorator);
    if (item.name !== name) continue;
    for (const arg of item.args) {
      if (arg.startsWith('[')) {
        try { found.push(...JSON.parse(arg.replaceAll("'", '"'))); } catch { found.push(arg); }
      } else found.push(arg);
    }
  }
  return found;
}

function moduleCandidates(target) {
  const clean = target.replace(/\.(?:js|mjs|cjs|tsx?)$/, '');
  return [target, `${clean}.ts`, `${clean}.tsx`, `${clean}.mts`, `${clean}.cts`, `${clean}.js`, path.join(clean, 'index.ts'), path.join(clean, 'index.tsx')];
}

function resolveImport(fromFile, specifier, typeOnly = false) {
  if (specifier.startsWith('.')) {
    const target = path.resolve(root, path.dirname(fromFile), specifier);
    for (const candidate of moduleCandidates(target)) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return slash(path.relative(root, candidate));
    }
    return null;
  }
  const entry = packages.get(specifier);
  if (entry) {
    const exportRoot = entry.manifest.exports?.['.'];
    const chosen = typeof exportRoot === 'string' ? exportRoot : typeOnly ? exportRoot?.types || exportRoot?.import : exportRoot?.import || exportRoot?.default || exportRoot?.types;
    const fallback = entry.manifest.source || entry.manifest.module || entry.manifest.main;
    const roots = [chosen || fallback, fallback, 'src/index.ts', 'src/index.js', 'index.ts', 'index.js'].filter(Boolean);
    for (const item of roots) {
      const target = path.resolve(entry.directory, item);
      for (const candidate of moduleCandidates(target)) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return slash(path.relative(root, candidate));
      }
    }
  }
  return null;
}

function importEdges(file, includeDynamic = true) {
  const sf = sourceFile(file);
  const edges = [];
  function add(specifier, kind, node, typeOnly = false) {
    const entry = packages.get(specifier);
    const sourceResolved = entry ? resolveImport(file, specifier, true) : resolveImport(file, specifier, false);
    edges.push({ kind, specifier, resolved: resolveImport(file, specifier, typeOnly), sourceResolved, typeOnly, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1 });
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const spec = node.moduleSpecifier;
      if (spec && ts.isStringLiteral(spec)) {
        const typeOnly = ts.isImportDeclaration(node) && Boolean(node.importClause?.isTypeOnly);
        add(spec.text, typeOnly ? 'static-type-import' : ts.isImportDeclaration(node) ? 'static-import' : 're-export', node, typeOnly);
      }
    }
    if (ts.isCallExpression(node)) {
      if (includeDynamic && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0])) add(node.arguments[0].text, 'dynamic-import', node);
      const expr = node.expression.getText(sf);
      if (/^(?:vi|vitest)\.(?:mock|doMock|unmock|doUnmock)$/.test(expr) && node.arguments.length && ts.isStringLiteral(node.arguments[0])) add(node.arguments[0].text, 'test-mock', node);
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return edges;
}

function walkSourceEdges(start) {
  const seen = new Set();
  const queue = [start];
  while (queue.length) {
    const file = queue.shift();
    if (!file || seen.has(file) || !file.endsWith('.ts')) continue;
    seen.add(file);
    for (const edge of importEdges(file, false)) if (edge.sourceResolved && !seen.has(edge.sourceResolved)) queue.push(edge.sourceResolved);
  }
  return [...seen].sort();
}

function literalCallStrings(sf, namePattern) {
  const matches = [];
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(sf);
      if (namePattern.test(callee)) matches.push({ line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, callee, args: node.arguments.map((arg) => arg.getText(sf).slice(0, 500)) });
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return matches;
}

function testFileProfile(file) {
  const sf = sourceFile(file);
  const raw = fs.readFileSync(path.join(root, file), 'utf8');
  const info = setupByFile.get(file) || { imports: [], hooks: [], skipCalls: [], globalSetup: null };
  const directImports = importEdges(file).filter((edge) => edge.kind !== 'test-mock');
  const mockImports = importEdges(file).filter((edge) => edge.kind === 'test-mock');
  const closure = [...new Set(directImports.flatMap((edge) => edge.sourceResolved ? walkSourceEdges(edge.sourceResolved) : []))].sort();
  const hookEffects = info.hooks.map((hook) => ({ line: hook.line, name: hook.text.match(/^(beforeAll|beforeEach|afterAll|afterEach|before|after)/)?.[1] || 'hook', body: hook.text }));
  const testEffects = {
    processEnvMutation: /process\.env\.[A-Z0-9_]+\s*=|delete\s+process\.env\.|vi\.stubEnv\(/.test(raw),
    fetchStub: /vi\.(?:stubGlobal|spyOn)\(['"]fetch['"]|vi\.stubGlobal\(['"]fetch['"]/.test(raw),
    fetchCalls: literalCallStrings(sf, /^(?:globalThis\.)?fetch$/),
    databaseClientConstruction: /new\s+PrismaService\s*\(|new\s+PrismaClient\s*\(/.test(raw),
    databaseGate: /RUN_DATABASE_TESTS|verified development target|DATABASE_URL/.test(raw),
    filesystemWrites: /(?:writeFile|writeFileSync|appendFile|appendFileSync|mkdir|mkdtemp|openSync|unlink|rm\s*\()/.test(raw),
    childProcesses: /\b(?:execFile|execSync|spawn|fork)\s*\(/.test(raw),
    timers: /useFakeTimers|setTimeout|setInterval/.test(raw),
    topLevelLifecycleCalls: literalCallStrings(sf, /^(?:vi\.(?:mock|doMock|stubEnv|stubGlobal|spyOn|useFakeTimers)|describe\.skipIf)$/),
  };
  return { file, sourceLineCount: sf.endOfFileToken ? raw.split(/\r?\n/).length : null, imports: directImports, mocks: mockImports, transitiveResolvedModules: closure, hooks: hookEffects, skipCalls: info.skipCalls, globalSetup: info.globalSetup || null, setupEffects: testEffects, moduleSideEffects: 'Direct/transitive imports resolved where statically possible; imported module bodies were not recursively effect-classified by this profile.' };
}

function routeInventory() {
  const files = [];
  for (const owner of ['services/learning-service/src', 'services/notification-service/src']) {
    const absolute = path.join(root, owner);
    for (const entry of fs.readdirSync(absolute, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.controller.ts')) continue;
      // Recursive Dirent paths are relative to the supplied directory.
      const file = slash(path.join(owner, entry.parentPath ? path.relative(absolute, entry.parentPath) : '', entry.name));
      files.push(file);
    }
  }
  const routes = [];
  for (const file of files.sort()) {
    const sf = sourceFile(file);
    for (const cls of sf.statements.filter(ts.isClassDeclaration)) {
      const classDecs = decorators(cls);
      const basePaths = literalPaths(classDecs, 'Controller');
      const classGuards = literalPaths(classDecs, 'UseGuards');
      const classInterceptors = literalPaths(classDecs, 'UseInterceptors');
      const classScopes = literalPaths(classDecs, 'InternalScopes');
      const controller = cls.name?.text || '(anonymous)';
      for (const method of cls.members.filter(ts.isMethodDeclaration)) {
        const methodDecs = decorators(method);
        const methodPaths = ['Get','Post','Put','Patch','Delete','Options','Head','All'].flatMap((verb) => methodDecs.filter((decorator) => decoratorCall(decorator).name === verb).flatMap((decorator) => {
          const parsed = decoratorCall(decorator);
          return (parsed.args.length ? literalPaths([decorator], verb) : ['']).map((route) => ({ verb: verb.toUpperCase(), route }));
        }));
        for (const methodPath of methodPaths) {
          const guards = [...classGuards, ...literalPaths(methodDecs, 'UseGuards')];
          const interceptors = [...classInterceptors, ...literalPaths(methodDecs, 'UseInterceptors')];
          const scopes = [...classScopes, ...literalPaths(methodDecs, 'InternalScopes')];
          const baseList = basePaths.length ? basePaths : [''];
          for (const prefix of baseList) {
            const routePath = [prefix, methodPath.route].filter(Boolean).join('/').replace(/\/+/g, '/');
            routes.push({ owner:file.startsWith('services/learning-service/')?'learning':'notification', file, controller, method:method.name.getText(sf), line:sf.getLineAndCharacterOfPosition(method.getStart(sf)).line+1, verb:methodPath.verb, path:'/'+routePath.replace(/^\//,''), guards, interceptors, internalScopes:scopes, hasInternalGuard:guards.includes('InternalGuard'), hasAuthGuard:guards.includes('AuthGuard'), hasActiveAccountGuard:guards.includes('ActiveAccountGuard') });
          }
        }
      }
    }
  }
  return routes;
}

const testFiles = [...new Set(map.rows.map((row) => row.file))].sort();
const routes = routeInventory();
const moduleRoots = [...new Set(testFiles.flatMap((file) => importEdges(file).flatMap((edge) => edge.sourceResolved ? [edge.sourceResolved] : [])))].sort();
const testProfiles = testFiles.map(testFileProfile);
const noInternalGuard = routes.filter((route) => route.path.split('/').includes('internal') && !route.hasInternalGuard);
const doc = {
  generatedAt: new Date().toISOString(),
  scope: 'Source-backed controller route/decorator inventory and Learning/Notification/shared contract test import/setup trace. This does not itself prove runtime behavior.',
  owners: ['services/learning-service', 'services/notification-service', 'packages/types', 'packages/nestjs-common', 'packages/kafka-client', 'packages/env-validator'],
  routeCounts: { learning: routes.filter((x) => x.owner === 'learning').length, notification: routes.filter((x) => x.owner === 'notification').length, internalRoutes: routes.filter((x) => x.path.split('/').includes('internal')).length, internalWithoutInternalGuard: noInternalGuard.length },
  routeExceptions: noInternalGuard,
  routes,
  testFileCount: testProfiles.length,
  testImportCounts: { directStaticDynamicMockEdges: testProfiles.reduce((n, x) => n + x.imports.length + x.mocks.length, 0), uniqueResolvedSourceFiles: moduleRoots.length, transitiveResolvedModuleEdges: testProfiles.reduce((n, x) => n + x.transitiveResolvedModules.length, 0), hookCount: testProfiles.reduce((n, x) => n + x.hooks.length, 0), filesWithSkip: testProfiles.filter((x) => x.skipCalls.length).length },
  testFiles: testProfiles,
  limitations: [
    'Import resolution follows relative files and workspace package roots; computed/dynamic non-literal imports and path aliases not represented by package exports remain UNKNOWN.',
    'The route inventory resolves explicit controller/method decorators. Global middleware/guards and Kong composition must be checked separately; it does not substitute for reading handler ownership or runtime authorization.',
    'Hook and side-effect fields use source syntax scans and AST calls. Fixture strings are not classified as network calls, but imported module top-level side effects still require the section ledger/source inspection.',
    'No test, service, database or browser was run by this trace generator.'
  ]
};
fs.writeFileSync(path.join(base, 'learning-source-trace.json'), JSON.stringify(doc, null, 2) + '\n');
console.log(JSON.stringify({ output:'learning-source-trace.json', testFiles:doc.testFileCount, routes:doc.routes.length, routeCounts:doc.routeCounts, directEdges:doc.testImportCounts.directStaticDynamicMockEdges, uniqueResolvedSourceFiles:doc.testImportCounts.uniqueResolvedSourceFiles, hookCount:doc.testImportCounts.hookCount }, null, 2));
