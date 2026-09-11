export type MeasurementPopulationClass = 'FIXTURE' | 'FORMATIVE' | 'MAIN_STUDY' | 'UNCLASSIFIED';

export type MeasurementOutcomeState =
  | 'OBSERVED_VALID'
  | 'WINDOW_NOT_OPEN'
  | 'WINDOW_INCOMPLETE'
  | 'MISSING_AFTER_WINDOW'
  | 'INVALID_PROVENANCE'
  | 'CONTAMINATED'
  | 'NOT_INSTRUMENTED';

export type MeasurementMetricStatus = 'AVAILABLE' | 'NOT_AVAILABLE' | 'NOT_INSTRUMENTED' | 'INVALID';

export interface MeasurementRunManifest {
  runId: string;
  environmentAlias: string;
  sourceRevision: string;
  sourceDiffHash?: string;
  contentVersion: string;
  policyVersion: string;
  measurementDefinitionVersion: string;
  cutoffAt: string;
  createdAt: string;
}

export interface MeasurementPopulationSubject {
  subjectId: string;
  userId: string;
  populationClass: MeasurementPopulationClass;
  goalPlanIds: string[];
  /** Optional when a legacy manifest predates pinned requirement context. */
  requirementVersion?: string;
  notes?: string;
}

export interface MeasurementPublicPopulationSubject {
  subjectId: string;
  populationClass: MeasurementPopulationClass;
  goalPlanIds: string[];
  requirementVersion?: string;
}

export interface MeasurementPopulationManifest {
  manifestVersion: string;
  runId: string;
  subjects: MeasurementPopulationSubject[];
}

export interface MeasurementPublicPopulationManifest {
  manifestVersion: string;
  runId: string;
  subjects: MeasurementPublicPopulationSubject[];
}

export interface MeasurementEvidenceRecord {
  evidenceId: string;
  subjectId: string;
  goalPlanId?: string | null;
  requirementVersion?: string | null;
  exclusionReason?: string | null;
  producer: 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL' | 'EFFORT_TRACKER' | 'JOURNEY';
  purpose: 'TRAINING' | 'PERSONAL' | 'DELAYED_RECALL' | 'OUTCOME' | 'DIAGNOSTIC' | 'JOURNEY_PROGRESS';
  claimOrCriterionKey: string;
  definitionVersion: string;
  observedAt: string;
  scoreEarned?: number | null;
  totalPoints?: number | null;
  isPassed?: boolean | null;
  provenance: {
    sourceId: string;
    sourceType: string;
    version: string;
    graderOrSchedulerVersion?: string;
    dueAtSnapshot?: string | null;
    supersededBy?: string | null;
    supersedesId?: string | null;
    isCorrection?: boolean;
  };
}

export interface MeasurementEffortInterval {
  intervalId: string;
  subjectId: string;
  actorRole: 'LEARNER' | 'REVIEWER';
  targetType: 'UNIT' | 'PRACTICAL_TASK' | 'RETRIEVAL' | 'PRACTICAL_REVIEW';
  targetId: string;
  goalPlanId?: string;
  startTime: string;
  endTime: string;
  estimatedActiveSeconds: number;
  visibilityVerified: boolean;
  interactionVerified: boolean;
}

export interface MeasurementOutcomeSpecification {
  specificationId: string;
  claimKey: string;
  targetItemOrTaskKey: string;
  rubricOrItemVersion: string;
  purpose: 'DELAYED_RECALL' | 'OUTCOME';
  eligibilityRules: {
    minWindowDays: number;
    maxWindowDays?: number;
    requiresDemonstratedPrior: boolean;
  };
}

export interface MeasurementOutcomeObservation {
  subjectId: string;
  goalPlanId: string;
  claimKey: string;
  specificationId: string;
  status: MeasurementOutcomeState;
  observationId?: string;
  observedAt?: string;
  isPassed?: boolean | null;
  score?: number | null;
  reason?: string;
}

export interface MeasurementMetricResult {
  key: string;
  name: string;
  definitionVersion: string;
  status: MeasurementMetricStatus;
  value: number | null;
  numerator: number | null;
  denominator: number;
  excludedCount: number;
  missingCount: number;
  missingBreakdown: Record<MeasurementOutcomeState, number>;
  unit: string;
  interpretationBoundary: string;
}

export interface MeasurementCaptureBundle {
  manifest: MeasurementRunManifest;
  population: MeasurementPopulationManifest;
  dataDictionaryVersion: string;
  records: {
    goalPlansCount: number;
    evidenceRecordsCount: number;
    effortIntervalsCount: number;
    outcomeObservationsCount: number;
  };
  hashes: {
    manifestHash: string;
    populationHash: string;
    recordsHash: string;
  };
}
