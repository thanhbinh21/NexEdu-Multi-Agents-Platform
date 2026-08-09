import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { InternalController } from './internal.controller.js';

@Module({
  controllers: [InternalController],
  providers: [AuthGuard, InternalGuard],
})
export class InternalModule {}
