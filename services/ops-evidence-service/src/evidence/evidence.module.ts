import { Module } from '@nestjs/common';
import { InternalGuard } from '@lms/nestjs-common';
import { JourneyModule } from '../journey/journey.module.js';
import { AnomalyModule } from '../anomaly/anomaly.module.js';
import { EvidenceController } from './evidence.controller.js';
import { EvidenceKafkaConsumer } from './evidence-kafka.consumer.js';
import { EvidenceIngestionService } from './evidence-ingestion.service.js';
import { KafkaQuarantineService } from './kafka-quarantine.service.js';
import { QuarantineExpiryWorker } from './quarantine-expiry.worker.js';

@Module({ imports: [JourneyModule, AnomalyModule], controllers: [EvidenceController], providers: [EvidenceIngestionService, EvidenceKafkaConsumer, KafkaQuarantineService, QuarantineExpiryWorker, InternalGuard] })
export class EvidenceModule {}
