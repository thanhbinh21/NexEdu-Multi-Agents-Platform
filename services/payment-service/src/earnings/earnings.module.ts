import { Module } from '@nestjs/common';
import { AuthGuard, CreatorGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { EarningsController } from './earnings.controller.js';

@Module({
  controllers: [EarningsController],
  providers: [AuthGuard, CreatorGuard, ActiveAccountGuard],
})
export class EarningsModule {}
