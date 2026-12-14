// Dashboard estimates only. Provider accounting remains in the execution ledger.
export type CostBasis = 'PROVIDER_REPORTED' | 'ESTIMATED_CONFIGURED' | 'MIXED' | 'UNPRICED';

export function dashboardCostMicros(
  route: { provider: string | null; model: string | null; logicalModel: string | null },
  input: number,
  output: number,
): number {
  const provider = route.provider?.toLowerCase();
  const deepSeek = provider === 'deepseek' || (provider === 'openai-compatible'
    && /^deepseek(?:[-/]|$)/i.test(route.model || route.logicalModel || ''));
  return deepSeek ? (input * 14 + output * 28) / 100 : 0;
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
