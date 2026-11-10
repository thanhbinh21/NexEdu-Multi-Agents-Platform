import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { TranscriptionController } from './transcription.controller.js';
import { TranscriptionService } from './transcription.service.js';
import { TranscriptionWorker } from './transcription.worker.js';
import { TranscriptQueryService } from './application/transcript-query.service.js';
import { PreviewAccessService } from './application/preview-access.service.js';
import { TranscriptCommandService } from './application/transcript-command.service.js';
@Module({
  imports: [PrismaModule],
  controllers: [TranscriptionController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard, TranscriptionService, TranscriptionWorker, TranscriptQueryService, TranscriptCommandService, PreviewAccessService],
  exports: [TranscriptQueryService, TranscriptCommandService, PreviewAccessService],
})
export class TranscriptionModule {}
