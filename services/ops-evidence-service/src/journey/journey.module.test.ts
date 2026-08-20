import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { JourneyModule } from './journey.module.js';
import { JourneyProjectionService } from './journey-projection.service.js';

describe('JourneyModule', () => {
  it('registers the projection persistence boundary', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, JourneyModule)).toContain(JourneyProjectionService);
  });
});
