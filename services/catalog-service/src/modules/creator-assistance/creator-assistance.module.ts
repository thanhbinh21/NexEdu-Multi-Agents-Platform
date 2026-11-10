import { Module } from '@nestjs/common';
import { CourseMetadataAssistanceModule } from './course-metadata/course-metadata-assistance.module.js';
import { DraftAssistanceModule } from './draft-assistance/draft-assistance.module.js';

@Module({ imports: [DraftAssistanceModule, CourseMetadataAssistanceModule] })
export class CreatorAssistanceModule {}
