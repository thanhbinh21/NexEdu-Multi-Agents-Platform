import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { CommunityController } from './routes/community.routes.js';
import { QaController } from './routes/qa.routes.js';
import { AuthGuard } from './common/guards/auth.guard.js';

@Module({
  controllers: [HealthController, CommunityController, QaController],
  providers: [AuthGuard],
})
export class AppModule {}
