import { Module } from '@nestjs/common';
import { AiTranscriptionController } from './ai-transcription.controller.js';
import { AiTranscriptionService } from './ai-transcription.service.js';
import { CapabilitiesModule } from '../capabilities/capabilities.module.js';

@Module({ imports: [CapabilitiesModule], controllers: [AiTranscriptionController], providers: [AiTranscriptionService] })
export class TranscriptionModule {}
