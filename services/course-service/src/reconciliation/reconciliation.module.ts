import { Module } from '@nestjs/common';
import { InternalGuard } from '@lms/nestjs-common';
import { ReconciliationController } from './reconciliation.controller.js';

@Module({
  controllers: [ReconciliationController],
  providers: [InternalGuard],
})
export class ReconciliationModule {}
