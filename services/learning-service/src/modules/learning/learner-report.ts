export const LEARNER_REPORT_STATUSES = ['all', 'in-progress', 'stalled', 'assessment-needed', 'completed', 'revoked'] as const;
export const LEARNER_REPORT_ATTENTION = ['all', 'stalled', 'assessment-needed'] as const;

export type LearnerReportStatus = typeof LEARNER_REPORT_STATUSES[number];
export type LearnerReportAttention = typeof LEARNER_REPORT_ATTENTION[number];
export type LearnerAttentionLabel = 'none' | 'stalled' | 'assessment-needed';

export type LearnerReportQuery = {
  page: number;
  pageSize: number;
  inactiveDays: number;
  search: string;
  status: LearnerReportStatus;
  attention: LearnerReportAttention;
};

export type LearnerReportRow = {
  userId: string;
  name: string;
  email: string;
  completionOutcome: string;
  revokedAt: Date | string | null;
  lastActivityAt: Date | string;
  passedAssessmentCount: number;
  requiredAssessmentCount: number;
};

function boundedNumber(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

export function normalizeLearnerReportQuery(query: Record<string, unknown>): LearnerReportQuery {
  const status = String(query.status || 'all').toLowerCase() as LearnerReportStatus;
  const attention = String(query.attention || 'all').toLowerCase() as LearnerReportAttention;
  return {
    page: boundedNumber(query.page, 1, 1, 10_000),
    pageSize: boundedNumber(query.pageSize, 20, 1, 100),
    inactiveDays: boundedNumber(query.inactiveDays, 14, 1, 90),
    search: String(query.search || '').trim().slice(0, 100),
    status: LEARNER_REPORT_STATUSES.includes(status) ? status : 'all',
    attention: LEARNER_REPORT_ATTENTION.includes(attention) ? attention : 'all',
  };
}

function isAssessmentNeeded(row: LearnerReportRow): boolean {
  return row.completionOutcome !== 'COMPLETED'
    && row.completionOutcome !== 'REVOKED'
    && row.passedAssessmentCount < row.requiredAssessmentCount;
}

function isStalled(row: LearnerReportRow, now: Date, inactiveDays: number): boolean {
  if (row.completionOutcome === 'COMPLETED' || row.completionOutcome === 'REVOKED') return false;
  const lastActivityAt = new Date(row.lastActivityAt).getTime();
  return Number.isFinite(lastActivityAt) && now.getTime() - lastActivityAt >= inactiveDays * 24 * 60 * 60 * 1000;
}

export function deriveLearnerReportStatus(row: LearnerReportRow, now: Date, inactiveDays = 14): Exclude<LearnerReportStatus, 'all' | 'assessment-needed'> {
  if (row.revokedAt || row.completionOutcome === 'REVOKED') return 'revoked';
  if (row.completionOutcome === 'COMPLETED') return 'completed';
  if (isStalled(row, now, inactiveDays)) return 'stalled';
  return 'in-progress';
}

export function matchesLearnerReportFilter(row: LearnerReportRow, query: LearnerReportQuery, now = new Date()): boolean {
  const normalizedSearch = query.search.toLowerCase();
  const matchesSearch = normalizedSearch.length === 0
    || [row.userId, row.name, row.email].some((value) => value.toLowerCase().includes(normalizedSearch));
  if (!matchesSearch) return false;

  const status = deriveLearnerReportStatus(row, now, query.inactiveDays);
  const assessmentNeeded = isAssessmentNeeded(row);
  const matchesStatus = query.status === 'all'
    || query.status === status
    || (query.status === 'assessment-needed' && assessmentNeeded);
  const matchesAttention = query.attention === 'all'
    || (query.attention === 'stalled' && status === 'stalled')
    || (query.attention === 'assessment-needed' && assessmentNeeded);
  return matchesStatus && matchesAttention;
}

export function getLearnerAttention(row: LearnerReportRow, now = new Date(), inactiveDays = 14): LearnerAttentionLabel {
  if (isAssessmentNeeded(row)) return 'assessment-needed';
  if (isStalled(row, now, inactiveDays)) return 'stalled';
  return 'none';
}
