import { Module } from '@nestjs/common';
import { PublicDiscoveryController } from './public-discovery.controller.js';
import { PublicDiscoveryService } from './public-discovery.service.js';
import { PublicDiscoveryV2Service } from './public-discovery-v2.service.js';
import { CatalogModule } from '../catalog/catalog.module.js';

@Module({
  imports: [CatalogModule],
  controllers: [PublicDiscoveryController],
  providers: [PublicDiscoveryService, PublicDiscoveryV2Service],
})
export class PublicDiscoveryModule {}
