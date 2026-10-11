import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { CurrentAccountGuard } from '../auth/current-account.guard';

@Global()
@Module({
  providers: [PrismaService, CurrentAccountGuard],
  exports: [PrismaService, CurrentAccountGuard],
})
export class PrismaModule {}
