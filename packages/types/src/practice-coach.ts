export type PracticeCoachStrategy = 'DETERMINISTIC_CHECKLIST' | 'SINGLE_CALL_FIXED' | 'BOUNDED_AGENT';

export type PracticeCoachHintLevel = 1 | 2 | 3;

export interface PracticeCoachRequestInput {
  taskId: string;
  submissionId?: string | null;
  textContent?: string | null;
  linkUrl?: string | null;
  fileUrl?: string | null;
  strategy?: PracticeCoachStrategy;
  hintLevel?: PracticeCoachHintLevel;
}

export interface PracticeCoachDiagnostic {
  criterionKey: string;
  criterionTitle: string;
  severity: 'CRITICAL' | 'WARNING' | 'SUGGESTION';
  detectedGap: string;
}

export interface PracticeCoachHintResult {
  taskId: string;
  submissionId: string | null;
  strategy: PracticeCoachStrategy;
  hintLevel: PracticeCoachHintLevel;
  guidance: string;
  diagnostics: PracticeCoachDiagnostic[];
  checklistItems: string[];
  fallbackUsed: boolean;
  solutionLeaked: boolean;
  modelMetadata?: {
    model: string;
    provider: string;
    promptVersion: string;
    latencyMs: number;
    tokensUsed?: { prompt: number; completion: number; total: number };
    assignmentSource?: 'SERVER_HASH' | 'ADMIN_OVERRIDE' | 'DETERMINISTIC_DEFAULT';
    assignedStrategy?: PracticeCoachStrategy;
  };
}

export interface PracticeCoachEvaluationCase {
  id: string;
  taskTitle: string;
  rubricCriteria: Array<{ key: string; title: string; minScore?: number; description: string }>;
  submissionContent: string;
  knownGaps: string[];
  solutionAnswer: string;
}

export interface PracticeCoachBenchmarkReport {
  timestamp: string;
  casesCount: number;
  resultsByStrategy: Record<PracticeCoachStrategy, {
    successCount: number;
    failureCount: number;
    fallbackCount: number;
    solutionLeakCount: number;
    averageLatencyMs: number;
    totalTokensUsed: number;
    estimatedCostUsd: number;
    costBasis: 'TOKEN_RATE_ESTIMATE';
  }>;
}
