import { Module } from '@nestjs/common';
import { InternalGuard } from '@lms/nestjs-common';
import { EvidenceController } from './evidence.controller.js';
import { EvidenceIngestionService } from './evidence-ingestion.service.js';

@Module({ controllers: [EvidenceController], providers: [EvidenceIngestionService, InternalGuard] })
export class EvidenceModule {}
