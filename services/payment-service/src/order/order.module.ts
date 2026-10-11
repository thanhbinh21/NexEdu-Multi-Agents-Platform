import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { OrderController } from './order.controller.js';

@Module({
  controllers: [OrderController],
  providers: [AuthGuard, AdminGuard, InternalGuard, ActiveAccountGuard],
})
export class OrderModule {}
