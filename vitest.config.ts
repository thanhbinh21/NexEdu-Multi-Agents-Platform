import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));
const legacySchemaSpecifier = '../services/course-service/src/draft-assistance/draft-assistance.schema.ts';
const frozenM5Importers = new Map([
  [path.resolve(root, 'scripts/m5-benchmark.mjs'), path.resolve(root, 'services/catalog-service/src/draft-assistance/draft-assistance.schema.ts')],
  [path.resolve(root, 'scripts/m5-recovery.mjs'), path.resolve(root, 'services/catalog-service/src/draft-assistance/draft-assistance.schema.ts')],
]);

export default defineConfig({
  plugins: [{
    name: 'frozen-m5-schema-import-compatibility',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source !== legacySchemaSpecifier || !importer) return null;
      return frozenM5Importers.get(path.resolve(importer.split('?', 1)[0])) ?? null;
    },
  }],
});
