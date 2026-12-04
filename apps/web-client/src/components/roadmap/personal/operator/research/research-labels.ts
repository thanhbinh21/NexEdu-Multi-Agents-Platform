import {
  RESEARCH_BOUNDS,
  type ProjectConstraintsV1,
  type ResearchCapabilityViewV1,
  type ResearchModeV1,
  type ResearchViewV1,
} from '@lms/types';

export const PHASE_LABELS: Record<ResearchViewV1['phase'], string> = {
  QUEUED: 'Đang xếp hàng',
  PLANNING: 'Đang lập kế hoạch tìm kiếm',
  COLLECTING: 'Đang đọc nguồn chính thức & Catalog',
  VERIFYING: 'Đang đối chiếu bằng chứng & phiên bản',
  SYNTHESIZING: 'Đang tổng hợp báo cáo có trích dẫn',
  TERMINAL: 'Hoàn tất',
};

export const STATUS_LABELS: Record<ResearchViewV1['status'], string> = {
  QUEUED: 'Đang chờ',
  PLANNING: 'Lập kế hoạch',
  COLLECTING: 'Đọc nguồn',
  VERIFYING: 'Xác minh',
  SYNTHESIZING: 'Tổng hợp',
  COMPLETED: 'Hoàn thành',
  PARTIAL: 'Kết quả một phần',
  CANCELLED: 'Đã dừng',
  EXPIRED: 'Hết thời gian',
  FAILED: 'Chưa hoàn tất',
};

export const RESEARCH_MODE_LABELS: Record<ResearchModeV1, string> = {
  APP_BLUEPRINT: 'Tư vấn xây App',
  TECH_DECISION: 'So sánh công nghệ',
  PROJECT_TO_SKILL: 'Kỹ năng dự án',
  GENERAL_RESEARCH: 'Nghiên cứu công nghệ',
};

export const RESULT_STATUS_LABELS: Record<'COMPLETE' | 'PARTIAL' | 'INSUFFICIENT_EVIDENCE', string> = {
  COMPLETE: 'Đầy đủ bằng chứng',
  PARTIAL: 'Hoàn thành một phần',
  INSUFFICIENT_EVIDENCE: 'Chưa đủ dữ liệu xác minh',
};

export function getResearchStatusLabel(task: Pick<ResearchViewV1, 'status' | 'result'>): string {
  if (task.status === 'PARTIAL') {
    return task.result?.status === 'INSUFFICIENT_EVIDENCE' ? 'Chưa đủ tài liệu' : STATUS_LABELS.PARTIAL;
  }
  if (task.status === 'COMPLETED' && task.result?.status === 'PARTIAL') return STATUS_LABELS.PARTIAL;
  if (task.status === 'COMPLETED' && task.result?.status === 'INSUFFICIENT_EVIDENCE') {
    return 'Chưa đủ tài liệu';
  }
  return STATUS_LABELS[task.status];
}

export const FINDING_STATUS_LABELS: Record<
  'SUPPORTED' | 'CONFLICTING' | 'INSUFFICIENT',
  { label: string; badgeClass: string }
> = {
  SUPPORTED: { label: 'Đã xác nhận', badgeClass: 'bg-emerald-500/15 text-emerald-800' },
  CONFLICTING: { label: 'Mâu thuẫn', badgeClass: 'bg-rose-500/15 text-rose-800' },
  INSUFFICIENT: { label: 'Chưa đủ dữ liệu', badgeClass: 'bg-amber-500/15 text-amber-800' },
};

export const COMPARISON_RATING_LABELS: Record<
  'STRONG' | 'MODERATE' | 'WEAK' | 'UNKNOWN',
  { label: string; badgeClass: string }
> = {
  STRONG: { label: 'Mạnh', badgeClass: 'bg-emerald-500/15 text-emerald-800' },
  MODERATE: { label: 'Trung bình', badgeClass: 'bg-sky-500/15 text-sky-800' },
  WEAK: { label: 'Hạn chế', badgeClass: 'bg-amber-500/15 text-amber-800' },
  UNKNOWN: { label: 'Chưa rõ', badgeClass: 'bg-muted text-muted-foreground' },
};

export const MODE_OPTIONS: ReadonlyArray<{
  value: Exclude<ResearchModeV1, 'GENERAL_RESEARCH'>;
  label: string;
  placeholder: string;
}> = [
  {
    value: 'APP_BLUEPRINT',
    label: 'Tư vấn xây App',
    placeholder:
      'Ví dụ: Nhóm 2 sinh viên làm web đặt lịch phòng khám trong 6 tuần, ngân sách 0đ Free Tier, cần đăng nhập an toàn theo OWASP và lưu lịch hẹn PostgreSQL...',
  },
  {
    value: 'TECH_DECISION',
    label: 'So sánh công nghệ',
    placeholder:
      'Ví dụ: So sánh hỗ trợ logical replication từ standby giữa PostgreSQL 16 và 17, hoặc chọn HttpOnly Session vs Stateless JWT theo OWASP...',
  },
  {
    value: 'PROJECT_TO_SKILL',
    label: 'Kỹ năng dự án',
    placeholder:
      'Ví dụ: Tôi muốn xây dựng hệ thống Backend quản lý đơn hàng và dữ liệu bằng PostgreSQL 16. Cần học những kỹ năng nào trên NexEdu?',
  },
];

export const STACK_LAYER_LABELS: Record<string, string> = {
  FRONTEND: 'Frontend / UI',
  BACKEND: 'Backend / API',
  DATABASE: 'Cơ sở dữ liệu',
  AUTH_SECURITY: 'Xác thực & Bảo mật',
  API_REALTIME: 'API / Realtime',
  AI_INTEGRATION: 'Tích hợp AI',
  DEVOPS_HOSTING: 'Triển khai & Hosting',
  TESTING_MONITORING: 'Kiểm thử & Giám sát',
};

export const SKILL_PRIORITY_LABELS: Record<'CORE' | 'RECOMMENDED' | 'OPTIONAL', { label: string; badgeClass: string }> = {
  CORE: { label: 'Cốt lõi', badgeClass: 'bg-primary/15 text-primary' },
  RECOMMENDED: { label: 'Nên học', badgeClass: 'bg-sky-500/15 text-sky-800' },
  OPTIONAL: { label: 'Mở rộng', badgeClass: 'bg-muted text-muted-foreground' },
};

export const CATALOG_STATUS_LABELS: Record<
  'SUPPORTED' | 'PREVIEW' | 'EXTERNAL_ONLY',
  { label: string; badgeClass: string }
> = {
  SUPPORTED: { label: 'Có trên NexEdu', badgeClass: 'bg-emerald-500/15 text-emerald-800' },
  PREVIEW: { label: 'NexEdu Preview', badgeClass: 'bg-amber-500/15 text-amber-800' },
  EXTERNAL_ONLY: { label: 'Tài liệu ngoài', badgeClass: 'bg-muted text-muted-foreground' },
};

export const PROGRESS_STEPS: readonly Exclude<ResearchViewV1['phase'], 'TERMINAL'>[] = [
  'QUEUED',
  'PLANNING',
  'COLLECTING',
  'VERIFYING',
  'SYNTHESIZING',
];

const PUBLISHER_FRIENDLY_NAMES: Record<string, string> = {
  'postgresql-docs': 'Tài liệu PostgreSQL',
  'w3c-standards': 'Tiêu chuẩn W3C',
  'nodejs-docs': 'Tài liệu Node.js',
  'react-docs': 'Tài liệu React',
  'owasp-cheatsheets': 'OWASP Cheat Sheet Series',
  'ietf-rfc': 'Chuẩn kỹ thuật IETF RFC',
  'nexedu-public-catalog': 'Catalog lộ trình NexEdu',
  'github-oss': 'Tài liệu mã nguồn mở GitHub',
  'python-docs': 'Tài liệu Python',
  'fastapi-docs': 'Tài liệu FastAPI',
  'sqlite-docs': 'Tài liệu SQLite',
  'docker-docs': 'Tài liệu Docker',
  'kubernetes-docs': 'Tài liệu Kubernetes',
  'mdn-docs': 'MDN Web Docs',
  'nextjs-docs': 'Tài liệu Next.js',
  'nestjs-docs': 'Tài liệu NestJS',
  'nexedu-catalog': 'Catalog lộ trình NexEdu',
};

export function formatPublisherLabel(
  publisherKey: string,
  capabilities?: ResearchCapabilityViewV1 | null,
): string {
  const fromCap = capabilities?.approvedPublishers.find((p) => p.publisherKey === publisherKey);
  if (fromCap) return fromCap.label;
  return PUBLISHER_FRIENDLY_NAMES[publisherKey] ?? 'Tài liệu kỹ thuật chính thức';
}

export function formatTerminalReasonMessage(task: ResearchViewV1): string | null {
  if (task.status === 'COMPLETED') return null;
  if (task.status === 'CANCELLED') {
    return 'Yêu cầu nghiên cứu đã được dừng theo lựa chọn của bạn.';
  }
  if (task.status === 'EXPIRED') {
    return 'Yêu cầu đã quá thời hạn xử lý. Bạn có thể thử lại với cùng cấu hình.';
  }
  if (task.status === 'PARTIAL') {
    if (task.reason === 'PROVIDER_TEMPORARILY_UNAVAILABLE' || task.reason === 'PROVIDER_QUOTA_EXHAUSTED') {
      return 'Đã lưu các nguồn đã xác minh. Trợ lý AI hiện đang bận. Vui lòng thử lại sau.';
    }
    return 'Hệ thống đã tổng hợp được một phần kết quả có bằng chứng xác minh. Bạn có thể xem phần đã hoàn tất hoặc thử lại.';
  }
  if (task.status === 'FAILED') {
    if (task.reason === 'RESEARCH_OUTPUT_INVALID') {
      return 'Chưa thể tạo báo cáo nghiên cứu hoàn chỉnh. Bạn có thể thử lại hoặc điều chỉnh yêu cầu.';
    }
    if (task.reason === 'PROVIDER_TEMPORARILY_UNAVAILABLE' || task.reason === 'PROVIDER_QUOTA_EXHAUSTED') {
      return 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.';
    }
    return 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.';
  }
  return null;
}

export type ResearchCustomFieldDraft = {
  label: string;
  value: string;
};

export type ResearchRetryDraft = {
  additionalContext?: string;
  key: number;
  researchMode: Exclude<ResearchModeV1, 'GENERAL_RESEARCH'>;
  goal: string;
  appType: string;
  teamSize: string;
  skillLevel: '' | NonNullable<ProjectConstraintsV1['skillLevel']>;
  timeline: string;
  budget: string;
  scaleOrCompliance: string;
  versionConstraint: string;
  customFields: ResearchCustomFieldDraft[];
  seeds: string[];
  language: 'vi' | 'en';
};

export function buildRetryDraftFromTask(task: ResearchViewV1, key: number): ResearchRetryDraft {
  const snap = task.inputSnapshot;
  const mode =
    snap?.researchMode && snap.researchMode !== 'GENERAL_RESEARCH'
      ? snap.researchMode
      : 'APP_BLUEPRINT';
  const c = snap?.constraints;
  return {
    key,
    researchMode: mode,
    goal: task.goal,
    additionalContext: snap?.additionalContext,
    appType: c?.appType ?? '',
    teamSize: c?.teamSize ?? '',
    skillLevel: c?.skillLevel ?? '',
    timeline: c?.timeline ?? '',
    budget: c?.budget ?? '',
    scaleOrCompliance: c?.scaleOrCompliance ?? '',
    versionConstraint: snap?.versionConstraint ?? '',
    customFields: (c?.customFields ?? []).map((f) => ({ label: f.label, value: f.value })),
    seeds: [...(snap?.seeds ?? [])],
    language: task.language,
  };
}

export type ResearchFormValidationResult = {
  valid: boolean;
  goalError?: string;
  customFieldErrors: Record<number, string>;
  customFieldsGlobalError?: string;
  seedErrors: Record<number, string>;
  seedsGlobalError?: string;
  consentError?: string;
};

export function validateResearchFormDraft(input: {
  goal: string;
  customFields: ResearchCustomFieldDraft[];
  seeds: string[];
  consentAccepted: boolean;
}): ResearchFormValidationResult {
  const customFieldErrors: Record<number, string> = {};
  const seedErrors: Record<number, string> = {};
  let goalError: string | undefined;
  let customFieldsGlobalError: string | undefined;
  let seedsGlobalError: string | undefined;
  let consentError: string | undefined;

  const trimmedGoal = input.goal.trim();
  if (trimmedGoal.length < 5) {
    goalError = 'Vui lòng nhập mục tiêu nghiên cứu tối thiểu 5 ký tự.';
  } else if (trimmedGoal.length > RESEARCH_BOUNDS.maxGoalLength) {
    goalError = `Mục tiêu nghiên cứu không được vượt quá ${RESEARCH_BOUNDS.maxGoalLength} ký tự.`;
  }

  if (input.customFields.length > RESEARCH_BOUNDS.maxCustomFields) {
    customFieldsGlobalError = `Chỉ hỗ trợ tối đa ${RESEARCH_BOUNDS.maxCustomFields} trường tùy chỉnh.`;
  }

  const seenLabels = new Set<string>();
  input.customFields.forEach((field, idx) => {
    const label = field.label.trim();
    const value = field.value.trim();
    if (!label && !value) {
      customFieldErrors[idx] = 'Vui lòng nhập tên trường và giá trị hoặc xóa dòng trống.';
      return;
    }
    if (!label) {
      customFieldErrors[idx] = 'Tên trường không được để trống.';
      return;
    }
    if (!value) {
      customFieldErrors[idx] = 'Giá trị trường không được để trống.';
      return;
    }
    if (label.length > RESEARCH_BOUNDS.maxCustomFieldLabelLength) {
      customFieldErrors[idx] = `Tên trường tối đa ${RESEARCH_BOUNDS.maxCustomFieldLabelLength} ký tự.`;
      return;
    }
    if (value.length > RESEARCH_BOUNDS.maxCustomFieldValueLength) {
      customFieldErrors[idx] = `Giá trị tối đa ${RESEARCH_BOUNDS.maxCustomFieldValueLength} ký tự.`;
      return;
    }
    const normalized = label.toLocaleLowerCase('vi-VN');
    if (seenLabels.has(normalized)) {
      customFieldErrors[idx] = 'Tên trường bị trùng lặp. Vui lòng đặt tên khác.';
      return;
    }
    seenLabels.add(normalized);
  });

  if (input.seeds.length > RESEARCH_BOUNDS.maxSeeds) {
    seedsGlobalError = `Chỉ hỗ trợ tối đa ${RESEARCH_BOUNDS.maxSeeds} URL tham khảo.`;
  }

  input.seeds.forEach((rawUrl, idx) => {
    const url = rawUrl.trim();
    if (!url) {
      seedErrors[idx] = 'Vui lòng nhập URL hợp lệ hoặc xóa dòng trống.';
      return;
    }
    if (!url.startsWith('https://')) {
      seedErrors[idx] = 'URL tham khảo phải bắt đầu bằng https://';
      return;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || !parsed.hostname) {
        seedErrors[idx] = 'Định dạng URL HTTPS không hợp lệ.';
      }
    } catch {
      seedErrors[idx] = 'Định dạng URL HTTPS không hợp lệ.';
    }
  });

  if (!input.consentAccepted) {
    consentError = 'Vui lòng xác nhận đồng ý trước khi bắt đầu nghiên cứu.';
  }

  const valid =
    !goalError &&
    !customFieldsGlobalError &&
    !seedsGlobalError &&
    !consentError &&
    Object.keys(customFieldErrors).length === 0 &&
    Object.keys(seedErrors).length === 0;

  return {
    valid,
    goalError,
    customFieldErrors,
    customFieldsGlobalError,
    seedErrors,
    seedsGlobalError,
    consentError,
  };
}
