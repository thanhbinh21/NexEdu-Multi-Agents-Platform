import { Module } from '@nestjs/common';
import { InternalGuard } from '@lms/nestjs-common';
import { DlqReplayController } from './dlq-replay.controller.js';

@Module({ controllers: [DlqReplayController], providers: [InternalGuard] })
export class DlqReplayModule {}
