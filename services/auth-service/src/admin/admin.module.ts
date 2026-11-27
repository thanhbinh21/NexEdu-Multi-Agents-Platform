import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminGrantsService } from './admin-grants.service';
import { SupportModule } from '../support/support.module';

@Module({
  imports: [SupportModule],
  controllers: [AdminController],
  providers: [AdminService, AdminGrantsService],
  exports: [AdminGrantsService],
})
export class AdminModule {}
