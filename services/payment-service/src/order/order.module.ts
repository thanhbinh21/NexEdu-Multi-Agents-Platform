import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard } from '@lms/nestjs-common';
import { OrderController } from './order.controller.js';

@Module({
  controllers: [OrderController],
  providers: [AuthGuard, AdminGuard],
})
export class OrderModule {}
