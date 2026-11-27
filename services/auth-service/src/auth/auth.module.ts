import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailVerificationService } from './email-verification.service';
import { CreatorAccessController, AdminCreatorAccessController } from './creator-access.controller';
import { CreatorAccessService } from './creator-access.service';
import { AccountProfileService } from './account-profile.service';
import { AuthSessionService } from './session.service';
import { GoogleOAuthService } from './google-oauth.service';
import { AdminSyncService } from './admin-sync.service';

@Module({
  controllers: [AuthController, CreatorAccessController, AdminCreatorAccessController],
  providers: [AuthService, EmailVerificationService, CreatorAccessService, AccountProfileService, AuthSessionService, GoogleOAuthService, AdminSyncService],
  exports: [AuthService, AuthSessionService, CreatorAccessService, AdminSyncService],
})
export class AuthModule {}
