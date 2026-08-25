import { Module } from '@nestjs/common';
import { AdminGuard } from '@lms/nestjs-common';
import { ReplayPreviewController } from './replay-preview.controller.js';
import { ReplayPreviewService } from './replay-preview.service.js';

@Module({ controllers: [ReplayPreviewController], providers: [AdminGuard, ReplayPreviewService] })
export class ReplayModule {}
