import { MODULE_METADATA } from '@nestjs/common/constants';
import { InternalGuard } from '@lms/nestjs-common';
import { describe, expect, it } from 'vitest';
import { EvidenceModule } from './evidence.module.js';

describe('EvidenceModule', () => {
  it('registers InternalGuard for the protected ingestion route', () => {
    const providers = Reflect.getMetadata(MODULE_METADATA.PROVIDERS, EvidenceModule) as unknown[];
    expect(providers).toContain(InternalGuard);
  });
});
