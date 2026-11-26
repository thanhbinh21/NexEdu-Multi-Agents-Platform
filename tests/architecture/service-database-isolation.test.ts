import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';

const rootDir = process.cwd();
const serviceNames = ['auth-service', 'learning-service'];
const importSourcePath = path.join(rootDir, 'services', 'auth-service', 'src', 'example.ts');

function getForeignPrismaImports(
  contents: string,
  sourcePath: string,
  service: string,
  services: string[],
): string[] {
  const sourceFile = ts.createSourceFile(sourcePath, contents, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const moduleSpecifiers: string[] = [];
  // shortcut: computed imports and @lms service barrel aliases are unresolved; extend if source starts using them.
  const addStringModule = (node: ts.Expression | undefined) => {
    if (node && ts.isStringLiteralLike(node)) moduleSpecifiers.push(node.text);
  };
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) addStringModule(node.moduleSpecifier);
    if (ts.isCallExpression(node)) {
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if ((isDynamicImport && node.arguments.length >= 1) || (isRequire && node.arguments.length === 1)) {
        addStringModule(node.arguments[0]);
      }
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) addStringModule(node.argument.literal);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  const getOwner = (modulePath: string): string | undefined => {
    const segments = modulePath.replace(/\\/g, '/').split('/');
    const servicesIndex = segments.lastIndexOf('services');
    const owner = segments[servicesIndex + 1];
    return servicesIndex >= 0 && services.includes(owner) && /prisma/i.test(segments.slice(servicesIndex + 2).join('/'))
      ? owner
      : undefined;
  };

  return moduleSpecifiers.filter((specifier) => {
    const candidates = [specifier];
    if (specifier.startsWith('.')) candidates.push(path.resolve(path.dirname(sourcePath), specifier));
    return candidates.some((candidate) => {
      const owner = getOwner(candidate);
      return owner !== undefined && owner !== service;
    });
  });
}

describe('foreign Prisma import matcher', () => {
  it.each([
    ['relative Prisma import', "import { PrismaClient } from '../../learning-service/src/generated/prisma/index.js';", true],
    ['relative lib/prisma import', "import prisma from '../../learning-service/src/lib/prisma.js';", true],
    ['relative re-export', "export { PrismaClient } from '../../learning-service/src/generated/prisma/index.js';", true],
    ['literal require', "const prisma = require('../../learning-service/src/generated/prisma/index.js');", true],
    ['literal dynamic import', "void import('../../learning-service/src/generated/prisma/index.js');", true],
    ['dynamic import with options', "void import('../../learning-service/src/generated/prisma/index.js', { with: { type: 'json' } });", true],
    ['type import query', "type RemotePrisma = import('../../learning-service/src/generated/prisma/index.js').Prisma;", true],
    ['lexical services path', "import prisma from 'F:/repo/services/learning-service/src/generated/prisma/index.js';", true],
    ['same-owner Prisma import', "import prisma from '../generated/prisma/index.js';", false],
    ['shared Prisma helper', "import { PrismaClient } from '@lms/db-prisma';", false],
    ['comment mentioning a foreign Prisma path', "// import prisma from 'services/learning-service/src/generated/prisma/index.js';", false],
    ['string mentioning a foreign Prisma path', "const example = \"import prisma from 'services/learning-service/src/generated/prisma/index.js'\";", false],
  ])('%s', (_name, contents, expected) => {
    expect(getForeignPrismaImports(contents, importSourcePath, 'auth-service', serviceNames).length > 0).toBe(expected);
  });
});

describe('service database boundary', () => {
  it('prevents a service from importing another service Prisma client or model', () => {
    const servicesDir = path.join(rootDir, 'services');
    const services = fs.readdirSync(servicesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    for (const service of services) {
      const srcDir = path.join(servicesDir, service, 'src');
      if (!fs.existsSync(srcDir)) continue;

      const visit = (directory: string) => {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
          const fullPath = path.join(directory, entry.name);
          if (entry.isDirectory()) {
            // Generated Prisma code belongs to its owner and is not authored imports.
            if (!['generated', 'node_modules', 'dist'].includes(entry.name)) visit(fullPath);
          } else if (entry.name.endsWith('.ts')) {
            const contents = fs.readFileSync(fullPath, 'utf8');
            if (!/prisma/i.test(contents)) continue;
            expect(getForeignPrismaImports(contents, fullPath, service, services), fullPath).toEqual([]);
          }
        }
      };

      visit(srcDir);
    }
  }, 30_000);
});
