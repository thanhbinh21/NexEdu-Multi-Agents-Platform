import { Module } from '@nestjs/common';
import { CourseMetadataAssistanceModule } from './course-metadata/course-metadata-assistance.module.js';

@Module({ imports: [CourseMetadataAssistanceModule] })
export class CreatorAssistanceModule {}
