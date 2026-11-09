import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { InternalController } from './internal.controller.js';
import { RoadmapModule } from '../roadmap/roadmap.module.js';

@Module({
  imports: [RoadmapModule],
  controllers: [InternalController],
  providers: [AuthGuard, InternalGuard],
})
export class InternalModule {}
