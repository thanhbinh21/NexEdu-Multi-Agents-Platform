import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { InternalController } from './internal.controller.js';
import { EditorialMappingModule } from '../modules/editorial-mapping/editorial-mapping.module.js';
import { InternalCourseQueryService } from '../modules/internal/application/internal-course-query.service.js';
import { TranscriptionModule } from '../modules/transcription/transcription.module.js';
import { TechnologyModule } from '../modules/technology/technology.module.js';

@Module({
  imports: [EditorialMappingModule, TranscriptionModule, TechnologyModule],
  controllers: [InternalController],
  providers: [AuthGuard, InternalGuard, InternalCourseQueryService],
})
export class InternalModule {}
