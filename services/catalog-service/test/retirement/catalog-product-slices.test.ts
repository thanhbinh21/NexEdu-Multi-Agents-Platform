import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { CourseModule } from '../../src/modules/course/course.module.js';
import { DiscoveryModule } from '../../src/modules/discovery/discovery.module.js';
import { CreatorPathModule } from '../../src/modules/creator-path/creator-path.module.js';
import { EditorialMappingModule } from '../../src/modules/editorial-mapping/editorial-mapping.module.js';
import { RoadmapCatalogModule } from '../../src/modules/roadmap-catalog/roadmap-catalog.module.js';

describe('Catalog product-slice composition', () => {
  it('keeps Course, Creator Path, canonical Roadmap, mapping and public discovery while unmounting retired slices', () => {
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule) as Function[];
    const names = imports.map((module) => module.name);

    expect(imports).toEqual(expect.arrayContaining([CourseModule, EditorialMappingModule, DiscoveryModule]));
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, CourseModule)).toContain(CreatorPathModule);
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, EditorialMappingModule)).toContain(RoadmapCatalogModule);
    expect(names).not.toEqual(expect.arrayContaining([
      'FoundationModule',
      'GoalPackModule',
      'CatalogModule',
      'KnowledgeModule',
      'TechnologyModule',
    ]));
  });
});
