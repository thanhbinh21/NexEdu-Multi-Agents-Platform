import { Module } from '@nestjs/common';
import { AiTranscriptionController } from './ai-transcription.controller.js';
import { AiTranscriptionService } from './ai-transcription.service.js';

@Module({ controllers: [AiTranscriptionController], providers: [AiTranscriptionService] })
export class TranscriptionModule {}
