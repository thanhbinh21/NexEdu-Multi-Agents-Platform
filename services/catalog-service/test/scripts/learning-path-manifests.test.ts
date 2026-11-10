import { describe, expect, it } from 'vitest';
import { validateCatalogInput, learningPathCatalogInputSchema } from '../../src/modules/legacy-compat/learning-path-catalog/learning-path-catalog.validation.js';
import { javaBackendUnits } from '../../src/scripts/data/java-backend-foundation.js';
import { learningPathManifests, resolveManifestReferences } from '../../src/scripts/data/learning-path-manifests.js';

const webUnits = new Set(['WEB_HTTP_BOUNDARY', 'WEB_API_UI_STATES', 'WEB_API_REQUEST_RACE', 'WEB_REQUEST_RECOVERY']);
const versions = new Map([
  ['GOAL_PUBLIC_WEB_API_FOUNDATION', { id: '0b4a8f5d-b0c4-4abc-a481-3574fe930b5b', version: 6, isFoundation: true, units: webUnits }],
  ['JAVA_BACKEND_FOUNDATION', { id: 'java-backend-v1', version: 1, isFoundation: true, units: new Set(javaBackendUnits.map((unit) => unit.key)) }],
]);

describe('Learning Path population manifests', () => {
  it('resolves ten metadata manifests only against exact published Foundation versions', () => {
    expect(learningPathManifests).toHaveLength(10);
    const inputs = resolveManifestReferences(learningPathManifests, versions);
    expect(inputs).toHaveLength(10);
    for (const input of inputs) {
      const parsed = learningPathCatalogInputSchema.safeParse(input);
      expect(parsed.success, `${input.key}: ${parsed.success ? '' : JSON.stringify(parsed.error.issues)}`).toBe(true);
      if (parsed.success) expect(validateCatalogInput(parsed.data), input.key).toEqual([]);
    }
  });

  it('keeps the accepted v6 Web/API scope grouped as one exact four-Unit module', () => {
    const path = resolveManifestReferences(learningPathManifests, versions).find(({ key }) => key === 'http-api-fundamentals')!;
    const modules = path.sections.flatMap(({ modules: sectionModules }) => sectionModules);
    expect(modules.filter(({ references }) => references.length > 0)).toHaveLength(1);
    expect(modules.find(({ references }) => references.length > 0)!.references.map(({ unitKey }) => unitKey).sort()).toEqual([...webUnits].sort());
  });

  it('exposes the Java Backend subset in a usable prerequisite order', () => {
    const path = learningPathManifests.find(({ key }) => key === 'java-backend-with-spring')!;
    const modules = path.sections.flatMap((section) => section.modules);
    expect(modules.map(({ key }) => key)).toEqual([
      'java-core', 'http-api', 'database-sql', 'spring-boot-rest', 'validation-errors',
      'persistence', 'testing', 'security-basics', 'deployment-basics',
    ]);
    expect(modules.flatMap(({ foundationRefs }) => foundationRefs.map(({ unitKey }) => unitKey))).toEqual([
      'JAVA_TYPES_CONTROL', 'JAVA_OBJECT_COLLECTIONS', 'JAVA_EXCEPTIONS',
      'JAVA_HTTP_API', 'JAVA_SQL_RELATIONAL', 'JAVA_SQL_JOINS_TRANSACTIONS',
      'JAVA_SPRING_DI_CONFIG', 'JAVA_SPRING_REST', 'JAVA_VALIDATION_ERRORS', 'JAVA_JPA_PERSISTENCE',
      'JAVA_TESTING', 'JAVA_SECURITY', 'JAVA_DOCKER_DEPLOY', 'JAVA_BACKEND_OPERATIONS',
    ]);
  });
});
