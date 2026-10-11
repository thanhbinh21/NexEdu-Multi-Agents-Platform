import { describe, expect, it } from 'vitest';
import {
  deriveCatalogModuleCoverage,
  deriveCatalogPathCoverage,
  validateCatalogGraph,
  type CatalogModuleReferenceInput,
} from '../src/learning-path-catalog.js';

const exactFoundationModule: CatalogModuleReferenceInput = {
  packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION',
  packVersion: 6,
  foundationOwned: true,
  unitKeys: ['WEB_HTTP_BOUNDARY', 'WEB_API_UI_STATES', 'WEB_API_REQUEST_RACE', 'WEB_REQUEST_RECOVERY'],
};

describe('learning path catalog coverage', () => {
  it('supports only the exact accepted Foundation v6 scope', () => {
    expect(deriveCatalogModuleCoverage(exactFoundationModule)).toBe('SUPPORTED_LIVE');
  });

  it('keeps other versions and incomplete Unit sets in exploration', () => {
    expect(deriveCatalogModuleCoverage({ ...exactFoundationModule, packVersion: 5 })).toBe('EXPLORATION');
    expect(deriveCatalogModuleCoverage({ ...exactFoundationModule, unitKeys: exactFoundationModule.unitKeys.slice(0, 3) })).toBe('EXPLORATION');
    expect(deriveCatalogModuleCoverage({ ...exactFoundationModule, foundationOwned: false })).toBe('EXPLORATION');
  });

  it('never promotes a wider path to supported-live because it includes the accepted module', () => {
    expect(deriveCatalogPathCoverage(['SUPPORTED_LIVE'])).toBe('SUPPORTED_LIVE');
    expect(deriveCatalogPathCoverage(['SUPPORTED_LIVE', 'EXPLORATION'])).toBe('PARTIAL');
    expect(deriveCatalogPathCoverage(['SUPPORTED_LIVE', 'SUPPORTED_LIVE'])).toBe('PARTIAL');
    expect(deriveCatalogPathCoverage(['EXPLORATION'])).toBe('EXPLORATION');
    expect(deriveCatalogPathCoverage([])).toBe('PLANNED');
  });

  it('rejects duplicate keys, unknown prerequisites and dependency cycles before publication', () => {
    const errors = validateCatalogGraph([
      {
        key: 'foundations',
        prerequisites: ['missing-section'],
        modules: [
          { key: 'http', prerequisites: ['api'] },
          { key: 'api', prerequisites: ['http'] },
        ],
      },
      { key: 'foundations', prerequisites: [], modules: [{ key: 'http', prerequisites: [] }] },
    ]);
    expect(errors).toEqual(expect.arrayContaining([
      'Duplicate section key: foundations',
      'Duplicate module key: http',
      'Unknown section prerequisite: missing-section',
    ]));
    const cycleErrors = validateCatalogGraph([{ key: 'foundations', prerequisites: [], modules: [
      { key: 'http', prerequisites: ['api'] },
      { key: 'api', prerequisites: ['http'] },
    ] }]);
    expect(cycleErrors).toContain('Module prerequisite cycle detected');
  });
});
