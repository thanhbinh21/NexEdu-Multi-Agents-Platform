import { Module } from '@nestjs/common';
import { PublicDiscoveryController } from './api/public-discovery.controller.js';
import { PublicDiscoveryService } from './application/public-discovery.service.js';
import { PublicDiscoveryV2Service } from './application/public-discovery-v2.service.js';
import { CatalogModule } from '../legacy-compat/learning-path-catalog/catalog.module.js';

@Module({
  imports: [CatalogModule],
  controllers: [PublicDiscoveryController],
  providers: [PublicDiscoveryService, PublicDiscoveryV2Service],
})
export class DiscoveryModule {}
