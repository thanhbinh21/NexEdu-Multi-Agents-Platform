import { Global, Module } from '@nestjs/common';
import { DrainModule } from '@lms/nestjs-common';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  imports: [DrainModule],
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
