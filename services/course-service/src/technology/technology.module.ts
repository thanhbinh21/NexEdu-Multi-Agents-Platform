import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { TechnologyController } from './technology.controller.js';

@Module({
  controllers: [TechnologyController],
  providers: [AuthGuard, RoleGuard],
})
export class TechnologyModule {}
