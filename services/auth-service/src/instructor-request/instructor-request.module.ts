import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InstructorRequestController } from './instructor-request.controller';
import { InstructorRequestService } from './instructor-request.service';

@Module({
  imports: [AuthModule],
  controllers: [InstructorRequestController],
  providers: [InstructorRequestService],
})
export class InstructorRequestModule {}
