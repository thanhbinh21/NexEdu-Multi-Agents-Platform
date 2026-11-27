import { Module } from '@nestjs/common';
import { AdminGuard } from '@lms/nestjs-common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ReconciliationController } from './reconciliation.controller.js';
import { AdminTransactionsController } from './admin-transactions.controller.js';
import { ReconciliationService } from './reconciliation.service.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

@Module({
  imports: [PrismaModule],
  controllers: [ReconciliationController, AdminTransactionsController],
  providers: [AdminGuard, ActiveAccountGuard, ReconciliationService],
})
export class ReconciliationModule {}
