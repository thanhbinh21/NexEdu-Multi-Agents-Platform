import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailVerificationService } from './email-verification.service';
import { CreatorAccessController, AdminCreatorAccessController } from './creator-access.controller';
import { CreatorAccessService } from './creator-access.service';

@Module({
  controllers: [AuthController, CreatorAccessController, AdminCreatorAccessController],
  providers: [AuthService, EmailVerificationService, CreatorAccessService],
  exports: [AuthService, CreatorAccessService],
})
export class AuthModule {}
