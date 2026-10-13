import { Module } from '@nestjs/common';
import { AdminGuard } from '@lms/nestjs-common';
import { EventHistoryController } from './event-history.controller.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

@Module({
  controllers: [EventHistoryController],
  providers: [AdminGuard, ActiveAccountGuard],
})
export class EventHistoryModule {}
