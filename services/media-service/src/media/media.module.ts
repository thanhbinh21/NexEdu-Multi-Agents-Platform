import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RolesGuard } from '@lms/nestjs-common';
import { LocalUploadRoutesGuard } from '../common/guards/local-upload.guard.js';
import { UploadController } from '../upload/upload.controller.js';
import { MediaController } from './media.controller.js';
import { CourseAttachmentAuthorizationService } from './course-attachment-authorization.service.js';

@Module({
  controllers: [MediaController, UploadController],
  providers: [AuthGuard, InternalGuard, RolesGuard, LocalUploadRoutesGuard, CourseAttachmentAuthorizationService],
})
export class MediaModule {}
