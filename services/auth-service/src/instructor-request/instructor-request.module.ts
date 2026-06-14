import { Module } from '@nestjs/common';
import { InstructorRequestController } from './instructor-request.controller';
import { InstructorRequestService } from './instructor-request.service';

@Module({
  controllers: [InstructorRequestController],
  providers: [InstructorRequestService],
})
export class InstructorRequestModule {}
