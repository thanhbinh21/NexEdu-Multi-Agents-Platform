import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { TranscriptionController } from './transcription.controller.js';
import { TranscriptionService } from './transcription.service.js';
import { TranscriptionWorker } from './transcription.worker.js';
@Module({ imports: [PrismaModule], controllers: [TranscriptionController], providers: [AuthGuard, RoleGuard, ActiveAccountGuard, TranscriptionService, TranscriptionWorker] })
export class TranscriptionModule {}
