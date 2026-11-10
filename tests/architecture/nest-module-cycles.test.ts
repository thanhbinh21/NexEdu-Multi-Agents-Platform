import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';

const rootDir = process.cwd();

describe('Nest module cycle guard helpers', () => {
  it('accepts a directed acyclic module graph', () => {
    expect(findCycles(new Map([
      ['a', ['b', 'c']],
      ['b', ['d']],
      ['c', ['d']],
      ['d', []],
    ]))).toEqual([]);
  });

  it('reports a directed module cycle', () => {
    expect(findCycles(new Map([
      ['a', ['b']],
      ['b', ['c']],
      ['c', ['a']],
    ]))).toEqual([['a', 'b', 'c', 'a']]);
  });

  it('reports a module importing itself', () => {
    expect(findCycles(new Map([['a', ['a']]]))).toEqual([['a', 'a']]);
  });

  it('ignores type-only imports and re-exports', () => {
    const source = `
      import type { TypeOnly } from './type-only.module.js';
      import { type AlsoTypeOnly } from './also-type-only.module.js';
      import { Value } from './value.module.js';
      export type { TypeExport } from './type-export.module.js';
      export { type AlsoTypeExport } from './also-type-export.module.js';
      export * from './value-export.module.js';
      import './side-effect.module.js';
    `;

    expect(getStaticModuleSpecifiers(source, 'source.module.ts')).toEqual([
      './value.module.js',
      './value-export.module.js',
      './side-effect.module.js',
    ]);
  });
});

describe('Catalog controller DI metadata', () => {
  it('emits concrete service tokens for constructor defaults', () => {
    const cases = [
      ['course/course.controller.ts', ['CourseQueryService', 'CourseManagementService']],
      ['admin/admin.controller.ts', ['AdminModerationService']],
      ['curriculum/api/chapter.controller.ts', ['ChapterService']],
      ['curriculum/api/lesson.controller.ts', ['LessonService']],
    ] as const;
    for (const [file, tokens] of cases) {
      const source = fs.readFileSync(path.join(rootDir, 'services/catalog-service/src/modules', file), 'utf8');
      const emitted = ts.transpileModule(source, { compilerOptions: {
        target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
        experimentalDecorators: true, emitDecoratorMetadata: true,
      } }).outputText;
      const constructor = [...emitted.matchAll(/__metadata\("design:paramtypes", \[([^\]]*)\]\)/gu)].at(-1)?.[1];
      expect(constructor, file).toBeDefined();
      for (const token of tokens) expect(constructor, file).toMatch(new RegExp(`\\b${token}\\b`, 'u'));
    }
  });
});

describe('Nest module graph', () => {
  it('keeps static value imports and re-exports between module files acyclic', () => {
    const graph = getNestModuleGraph(path.join(rootDir, 'services'));
    const cycles = findCycles(graph);

    expect(graph.size).toBeGreaterThan(0);
    expect([...graph.values()].flat().length).toBeGreaterThan(0);
    expect(cycles, cycles.map((cycle) => cycle.join(' -> ')).join('\n')).toEqual([]);
  });
});

function findCycles(graph: Map<string, string[]>): string[][] {
  const visiting = new Map<string, number>();
  const visited = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  const visit = (node: string) => {
    const cycleStart = visiting.get(node);
    if (cycleStart !== undefined) {
      cycles.push([...stack.slice(cycleStart), node]);
      return;
    }
    if (visited.has(node)) return;

    visiting.set(node, stack.length);
    stack.push(node);
    for (const dependency of graph.get(node) ?? []) visit(dependency);
    stack.pop();
    visiting.delete(node);
    visited.add(node);
  };

  for (const node of graph.keys()) visit(node);
  return cycles;
}

function getStaticModuleSpecifiers(source: string, sourcePath: string): string[] {
  const sourceFile = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const specifiers: string[] = [];
  for (const statement of sourceFile.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteralLike(statement.moduleSpecifier)) {
      const clause = statement.importClause;
      const onlyNamedTypes = clause
        && !clause.name
        && clause.namedBindings
        && ts.isNamedImports(clause.namedBindings)
        && clause.namedBindings.elements.length > 0
        && clause.namedBindings.elements.every((element) => element.isTypeOnly);
      if (!clause || (!clause.isTypeOnly && !onlyNamedTypes)) specifiers.push(statement.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(statement) && ts.isStringLiteralLike(statement.moduleSpecifier)) {
      const onlyNamedTypes = statement.exportClause
        && ts.isNamedExports(statement.exportClause)
        && statement.exportClause.elements.length > 0
        && statement.exportClause.elements.every((element) => element.isTypeOnly);
      if (!statement.isTypeOnly && !onlyNamedTypes) specifiers.push(statement.moduleSpecifier.text);
    } else if (ts.isImportEqualsDeclaration(statement)
      && !statement.isTypeOnly
      && ts.isExternalModuleReference(statement.moduleReference)
      && statement.moduleReference.expression
      && ts.isStringLiteralLike(statement.moduleReference.expression)) {
      specifiers.push(statement.moduleReference.expression.text);
    }
  }
  return specifiers;
}

function getNestModuleGraph(servicesDir: string): Map<string, string[]> {
  const moduleFiles: string[] = [];
  const collect = (directory: string) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!['generated', 'dist', 'node_modules'].includes(entry.name)) collect(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.module.ts')) {
        moduleFiles.push(fullPath);
      }
    }
  };
  collect(servicesDir);
  moduleFiles.sort();

  const configPath = path.join(rootDir, 'tsconfig.json');
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) {
    throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
  }
  const compilerOptions = ts.parseJsonConfigFileContent(config.config, ts.sys, rootDir).options;
  const fileByKey = new Map(moduleFiles.map((file) => [fileKey(file), file]));
  return new Map(moduleFiles.map((file) => {
    const source = fs.readFileSync(file, 'utf8');
    const dependencies = getStaticModuleSpecifiers(source, file).flatMap((specifier) => {
      const resolved = ts.resolveModuleName(specifier, file, compilerOptions, ts.sys).resolvedModule?.resolvedFileName;
      const moduleFile = resolved && fileByKey.get(fileKey(resolved));
      return moduleFile ? [moduleFile] : [];
    });
    return [file, dependencies];
  }));
}

function fileKey(file: string): string {
  const resolved = path.resolve(file);
  return ts.sys.useCaseSensitiveFileNames ? resolved : resolved.toLowerCase();
}
