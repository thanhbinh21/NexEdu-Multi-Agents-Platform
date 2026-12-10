/**
 * Configurable USD cost estimation and safe operator error summaries for Admin AI operations.
 * Estimates NEVER alter CPM quota enforcement, Redis reservations, or provider billing truth.
 */

export type CostBasis = 'PROVIDER_REPORTED' | 'ESTIMATED_CONFIGURED' | 'MIXED' | 'UNPRICED';

export type ModelUnitPricingMicros = {
  inputMicrosPerMillion: number;
  outputMicrosPerMillion: number;
};

/**
 * Default USD-micro per 1M token estimation rates for configured DeepSeek/Groq models.
 * Note: Gateway `api.xah.io/v1/models` currently reports vendor prices in `VND` without
 * an explicit USD unit FX scalar, so DeepSeek USD figures here are configurable reference estimates
 * (explicitly labeled as estimated in Admin UI, overrideable via `NEXEDU_AI_ESTIMATED_PRICING_JSON`).
 */
const DEFAULT_ESTIMATED_PRICING: Readonly<Record<string, ModelUnitPricingMicros>> = {
  'deepseek-v4.1-flash': { inputMicrosPerMillion: 140_000, outputMicrosPerMillion: 280_000 },
  'deepseek-v4-flash': { inputMicrosPerMillion: 140_000, outputMicrosPerMillion: 280_000 },
  'deepseek-chat': { inputMicrosPerMillion: 140_000, outputMicrosPerMillion: 280_000 },
  'deepseek-reasoner': { inputMicrosPerMillion: 550_000, outputMicrosPerMillion: 2_190_000 },
};

function parsePositiveFinite(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return value;
}

export function loadConfiguredUsagePricing(env: NodeJS.ProcessEnv = process.env): Map<string, ModelUnitPricingMicros> {
  const rates = new Map<string, ModelUnitPricingMicros>(Object.entries(DEFAULT_ESTIMATED_PRICING));
  const raw = env.NEXEDU_AI_ESTIMATED_PRICING_JSON?.trim();
  if (!raw) return rates;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return rates;
    for (const [key, entry] of Object.entries(parsed)) {
      const normalizedKey = key.trim().toLowerCase();
      if (!normalizedKey || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const obj = entry as Record<string, unknown>;
      const inMicros = parsePositiveFinite(obj.inputMicrosPerMillion)
        ?? (parsePositiveFinite(obj.inputUsdPerMillion) !== null ? Math.round(Number(obj.inputUsdPerMillion) * 1_000_000) : null);
      const outMicros = parsePositiveFinite(obj.outputMicrosPerMillion)
        ?? (parsePositiveFinite(obj.outputUsdPerMillion) !== null ? Math.round(Number(obj.outputUsdPerMillion) * 1_000_000) : null);
      if (inMicros !== null && outMicros !== null) {
        rates.set(normalizedKey, { inputMicrosPerMillion: inMicros, outputMicrosPerMillion: outMicros });
      }
    }
  } catch {
    // Ignore malformed optional override env so operational dashboard stays available.
  }
  return rates;
}

export function resolveConfiguredModelPricing(
  model: string | null | undefined,
  logicalModel: string | null | undefined,
  pricing: ReadonlyMap<string, ModelUnitPricingMicros>,
): ModelUnitPricingMicros | null {
  for (const candidate of [logicalModel, model]) {
    const normalized = candidate?.trim().toLowerCase();
    if (normalized && pricing.has(normalized)) {
      return pricing.get(normalized)!;
    }
  }
  return null;
}

export function computeConfiguredTokenUsdMicros(
  inputTokens: number,
  outputTokens: number,
  rate: ModelUnitPricingMicros,
): number {
  return Math.round((inputTokens * rate.inputMicrosPerMillion + outputTokens * rate.outputMicrosPerMillion) / 1_000_000);
}

export function estimateAttemptCostUsdMicros(
  attempt: {
    provider?: string | null;
    model?: string | null;
    logicalModel?: string | null;
    observedInputTokens: number | null;
    observedOutputTokens: number | null;
    observedUsdMicros?: bigint | number | null;
  },
  pricing: ReadonlyMap<string, ModelUnitPricingMicros>,
): { costUsdMicros: number | null; basis: Exclude<CostBasis, 'MIXED'> } {
  const observed = attempt.observedUsdMicros != null ? Number(attempt.observedUsdMicros) : null;
  if (observed !== null && Number.isFinite(observed) && observed > 0) {
    return { costUsdMicros: observed, basis: 'PROVIDER_REPORTED' };
  }
  if (attempt.observedInputTokens === null || attempt.observedOutputTokens === null) {
    return { costUsdMicros: null, basis: 'UNPRICED' };
  }
  if (observed === 0) {
    return { costUsdMicros: 0, basis: 'PROVIDER_REPORTED' };
  }
  const rate = resolveConfiguredModelPricing(attempt.model, attempt.logicalModel, pricing);
  if (!rate) {
    return { costUsdMicros: null, basis: 'UNPRICED' };
  }
  return {
    costUsdMicros: computeConfiguredTokenUsdMicros(attempt.observedInputTokens, attempt.observedOutputTokens, rate),
    basis: 'ESTIMATED_CONFIGURED',
  };
}

/**
 * Produces a concise, non-sensitive operator summary from curated reason/diagnostic tokens only.
 * Never exposes raw provider messages, stack traces, SQL errors, URLs, or internal keys.
 */
export function summarizeSafeAiRequestError(
  rawStatus: string,
  result: unknown,
  outcomes: readonly (string | null | undefined)[],
): string | null {
  if (['SETTLED', 'COMPLETED', 'THUMBNAIL_SETTLED'].includes(rawStatus)) return null;
  if (!['FAILED', 'CANCELLED', 'EXPIRED', 'THUMBNAIL_REJECTED', 'THUMBNAIL_QUOTA', 'UNKNOWN', 'THUMBNAIL_UNKNOWN'].includes(rawStatus)) {
    return null;
  }

  const joinedOutcomes = outcomes.filter((item): item is string => typeof item === 'string').join(' | ');
  if (joinedOutcomes.includes('DIAG=FINISH_LENGTH')) {
    return 'Vượt giới hạn độ dài phản hồi';
  }
  if (joinedOutcomes.includes('DIAG=JSON_VALIDATION_FAILED') || joinedOutcomes.includes('BAD_REQUEST_HTTP_400')) {
    return 'Nhà cung cấp từ chối cấu trúc yêu cầu';
  }
  if (joinedOutcomes.includes('DIAG=INVALID_UNIFIED_RESULT') || joinedOutcomes.includes('DIAG=INVALID_JSON')) {
    return 'Phản hồi JSON từ mô hình không hợp lệ';
  }
  if (joinedOutcomes.includes('HTTP_429') || joinedOutcomes.includes('RATE_LIMIT')) {
    return 'Giới hạn tần suất từ nhà cung cấp';
  }
  if (joinedOutcomes.includes('HTTP_401') || joinedOutcomes.includes('HTTP_403')) {
    return 'Lỗi xác thực khóa/quyền với nhà cung cấp';
  }
  if (joinedOutcomes.includes('HTTP_413')) {
    return 'Ngữ cảnh vượt kích thước tối đa của mô hình';
  }
  if (joinedOutcomes.includes('HTTP_5') || joinedOutcomes.includes('BAD_GATEWAY') || joinedOutcomes.includes('UNAVAILABLE')) {
    return 'Nhà cung cấp tạm thời gián đoạn';
  }
  if (joinedOutcomes.includes('CALLER_ABORTED') || joinedOutcomes.includes('TIMEOUT') || rawStatus === 'EXPIRED') {
    return 'Hết thời gian chờ hoặc bị hủy giữa chừng';
  }

  const reason = result && typeof result === 'object' && !Array.isArray(result)
    ? String((result as Record<string, unknown>).reason ?? '')
    : '';
  if (reason === 'PROVIDER_RESPONSE_INVALID') return 'Phản hồi từ mô hình không hợp lệ';
  if (reason === 'UNKNOWN_OUTCOME') return 'Chưa xác định kết quả do timeout hoặc ngắt kết nối';
  if (reason === 'RATE_LIMITED') return 'Giới hạn tần suất từ nhà cung cấp';
  if (reason === 'BUDGET_EXCEEDED' || rawStatus === 'THUMBNAIL_QUOTA') return 'Vượt hạn mức chi phí/lượt gọi';
  if (rawStatus === 'UNKNOWN' || rawStatus === 'THUMBNAIL_UNKNOWN') {
    return 'Chưa xác nhận được kết quả từ nhà cung cấp';
  }
  return 'Yêu cầu xử lý không thành công';
}
