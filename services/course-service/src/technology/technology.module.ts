import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { TechnologyController } from './technology.controller.js';
import { TechnologyIngestionService } from './technology-ingestion.service.js';

@Module({
  controllers: [TechnologyController],
  providers: [AuthGuard, RoleGuard, TechnologyIngestionService],
  exports: [TechnologyIngestionService],
})
export class TechnologyModule {}
