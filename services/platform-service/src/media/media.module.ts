import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RolesGuard } from '@lms/nestjs-common';
import { LocalUploadRoutesGuard } from '../common/guards/local-upload.guard.js';
import { UploadController } from '../upload/upload.controller.js';
import { MediaController } from './media.controller.js';
import { CourseAttachmentAuthorizationService } from './course-attachment-authorization.service.js';
import { CompanionAttachmentService } from './companion-attachment.service.js';
import { CompanionAttachmentAuthorizationService } from './companion-attachment-authorization.service.js';
import { CompanionAttachmentController } from './companion-attachment.controller.js';
import { MuxPlaybackService } from './mux-playback.service.js';
import { UploadService } from '../upload/upload.service.js';
import { MediaService } from './media.service.js';
import { PrivateDeliveryService } from './private-delivery.service.js';

@Module({
  controllers: [MediaController, UploadController, CompanionAttachmentController],
  providers: [AuthGuard, InternalGuard, RolesGuard, LocalUploadRoutesGuard, CourseAttachmentAuthorizationService, CompanionAttachmentService, CompanionAttachmentAuthorizationService, MuxPlaybackService, UploadService, MediaService, PrivateDeliveryService],
  exports: [CompanionAttachmentService],
})
export class MediaModule {}
