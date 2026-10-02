import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { OrderController } from './order.controller.js';

@Module({
  controllers: [OrderController],
  providers: [AuthGuard, AdminGuard, InternalGuard],
})
export class OrderModule {}
