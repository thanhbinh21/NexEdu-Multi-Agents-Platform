import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { InternalController } from './internal.controller.js';
import { EditorialMappingModule } from '../modules/editorial-mapping/editorial-mapping.module.js';
import { InternalCourseQueryService } from '../modules/internal/application/internal-course-query.service.js';

@Module({
  imports: [EditorialMappingModule],
  controllers: [InternalController],
  providers: [AuthGuard, InternalGuard, InternalCourseQueryService],
})
export class InternalModule {}
