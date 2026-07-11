import { Module } from '@nestjs/common';
import { AdminGuard } from '@lms/nestjs-common';
import { EventHistoryController } from './event-history.controller.js';

@Module({
  controllers: [EventHistoryController],
  providers: [AdminGuard],
})
export class EventHistoryModule {}
