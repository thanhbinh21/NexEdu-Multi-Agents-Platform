import { Module } from '@nestjs/common';
import { PublicDiscoveryController } from './public-discovery.controller.js';
import { PublicDiscoveryService } from './public-discovery.service.js';

@Module({
  controllers: [PublicDiscoveryController],
  providers: [PublicDiscoveryService],
})
export class PublicDiscoveryModule {}
