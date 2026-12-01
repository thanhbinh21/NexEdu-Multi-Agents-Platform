import { internalHeaders } from '../governance';

const AUTH_SERVICE_URL = () => (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
const DEFAULT_TIMEOUT_MS = 5_000;
const CONFIG_CACHE_TTL_MS = 5_000;

interface CachedConfigEntry {
  value: unknown;
  found: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  expiresAtMs: number;
}

const runtimeConfigCache = new Map<string, CachedConfigEntry>();

export function clearRuntimeSystemConfigCache(key?: string): void {
  if (key) runtimeConfigCache.delete(key);
  else runtimeConfigCache.clear();
}

export interface AdminCapabilityCheckResult {
  allowed: boolean;
  code: number;
  message: string;
  grantId?: string | null;
}

/**
 * Verifies an active scoped Admin capability grant against Auth owner (fail-closed).
 */
export async function verifyAdminCapability(params: {
  caller: string;
  userId: string;
  capability: string;
  scope?: string;
  traceId?: string;
}): Promise<AdminCapabilityCheckResult> {
  const { caller, userId, capability, scope = 'GLOBAL', traceId = '' } = params;
  if (!userId || !capability) {
    return { allowed: false, code: 403, message: 'Thiếu thông tin xác nhận quyền thao tác.' };
  }
  try {
    const response = await fetch(`${AUTH_SERVICE_URL()}/internal/admin/grants/check`, {
      method: 'POST',
      headers: { ...internalHeaders(caller, traceId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, capability, scope }),
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
    const body = (await response.json().catch(() => null)) as {
      success?: boolean;
      code?: number;
      message?: string;
      data?: { allowed?: boolean; grantId?: string | null };
    } | null;
    if (response.status === 403) {
      return { allowed: false, code: 403, message: 'Tài khoản chưa được cấp quyền cho thao tác này.' };
    }
    if (!response.ok || !body?.success || !body.data) {
      return { allowed: false, code: 503, message: 'Không thể xác minh quyền quản trị vào lúc này.' };
    }
    if (!body.data.allowed) {
      return { allowed: false, code: 403, message: 'Quyền quản trị cho thao tác này không còn hiệu lực.' };
    }
    return { allowed: true, code: 200, message: 'OK', grantId: body.data.grantId ?? null };
  } catch {
    return { allowed: false, code: 503, message: 'Không thể kết nối tới dịch vụ phân quyền.' };
  }
}

export interface AdminReauthConsumeResult {
  valid: boolean;
  code: number;
  message: string;
  proofId?: string | null;
}

/**
 * Consumes a single-use fresh Admin re-authentication token bound to actor, operation, target and payloadHash.
 */
export async function consumeAdminReauthProof(params: {
  caller: string;
  actorId: string;
  operation: string;
  targetId: string;
  payloadHash: string;
  reauthToken: string;
  traceId?: string;
}): Promise<AdminReauthConsumeResult> {
  const { caller, actorId, operation, targetId, payloadHash, reauthToken, traceId = '' } = params;
  if (!reauthToken || typeof reauthToken !== 'string' || reauthToken.trim().length < 16) {
    return { valid: false, code: 403, message: 'Thao tác nhạy cảm yêu cầu xác thực lại mật khẩu quản trị.' };
  }
  try {
    const path = operation === 'ai.features.update' ? '/internal/admin/ai-reauth/consume' : '/internal/admin/reauth/consume';
    const response = await fetch(`${AUTH_SERVICE_URL()}${path}`, {
      method: 'POST',
      headers: { ...internalHeaders(caller, traceId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorId, operation, targetId, payloadHash, reauthToken: reauthToken.trim() }),
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
    const body = (await response.json().catch(() => null)) as {
      success?: boolean;
      code?: number;
      message?: string;
      data?: { valid?: boolean; proofId?: string | null };
    } | null;
    if (response.status === 403 || response.status === 409) {
      return {
        valid: false,
        code: response.status,
        message: 'Mã xác thực lại không hợp lệ, đã hết hạn hoặc không khớp thao tác.',
      };
    }
    if (response.ok && body?.success && body.data?.valid === false) {
      return {
        valid: false,
        code: 403,
        message: 'Mã xác thực lại không hợp lệ, đã hết hạn hoặc không khớp thao tác.',
      };
    }
    if (!response.ok || !body?.success || !body.data?.valid) {
      return { valid: false, code: 503, message: 'Không thể kiểm tra xác thực lại vào lúc này.' };
    }
    return { valid: true, code: 200, message: 'OK', proofId: body.data.proofId ?? null };
  } catch {
    return { valid: false, code: 503, message: 'Không thể kết nối tới dịch vụ xác thực.' };
  }
}

export interface RuntimeSystemConfigValue<T> {
  value: T;
  provenance: 'OWNER_DB' | 'FALLBACK_DEFAULT';
  updatedAt: string | null;
  updatedBy: string | null;
}

/**
 * Reads an owner-stored SystemConfig key from Auth with a 5s TTL cache and safe fallback.
 */
export async function readRuntimeSystemConfig<T>(params: {
  caller: string;
  key: string;
  fallback: T;
  validate?: (raw: unknown) => raw is T;
  traceId?: string;
  bypassCache?: boolean;
}): Promise<RuntimeSystemConfigValue<T>> {
  const { caller, key, fallback, validate, traceId = '', bypassCache = false } = params;
  const now = Date.now();
  const cached = !bypassCache ? runtimeConfigCache.get(key) : undefined;
  if (cached && cached.expiresAtMs > now) {
    if (cached.found && (!validate || validate(cached.value))) {
      return {
        value: cached.value as T,
        provenance: 'OWNER_DB',
        updatedAt: cached.updatedAt,
        updatedBy: cached.updatedBy,
      };
    }
    return { value: fallback, provenance: 'FALLBACK_DEFAULT', updatedAt: null, updatedBy: null };
  }

  try {
    const response = await fetch(`${AUTH_SERVICE_URL()}/internal/system-configs/${encodeURIComponent(key)}`, {
      method: 'GET',
      headers: internalHeaders(caller, traceId),
      signal: AbortSignal.timeout(2_500),
    });
    if (!response.ok) {
      return { value: fallback, provenance: 'FALLBACK_DEFAULT', updatedAt: null, updatedBy: null };
    }
    const body = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: { found?: boolean; value?: unknown; updatedAt?: string | null; updatedBy?: string | null };
    } | null;
    if (!body?.success || !body.data) {
      return { value: fallback, provenance: 'FALLBACK_DEFAULT', updatedAt: null, updatedBy: null };
    }
    const entry: CachedConfigEntry = {
      found: Boolean(body.data.found),
      value: body.data.value,
      updatedAt: body.data.updatedAt ?? null,
      updatedBy: body.data.updatedBy ?? null,
      expiresAtMs: now + CONFIG_CACHE_TTL_MS,
    };
    runtimeConfigCache.set(key, entry);
    if (entry.found && (!validate || validate(entry.value))) {
      return {
        value: entry.value as T,
        provenance: 'OWNER_DB',
        updatedAt: entry.updatedAt,
        updatedBy: entry.updatedBy,
      };
    }
    return { value: fallback, provenance: 'FALLBACK_DEFAULT', updatedAt: null, updatedBy: null };
  } catch {
    return { value: fallback, provenance: 'FALLBACK_DEFAULT', updatedAt: null, updatedBy: null };
  }
}

export async function readSupportTicketStatus(params: {
  caller: string;
  ticketId: string;
  traceId?: string;
}): Promise<{ found: boolean; status?: 'OPEN' | 'IN_PROGRESS' | 'CLOSED'; unavailable?: boolean }> {
  const { caller, ticketId, traceId = '' } = params;
  if (!ticketId) return { found: false };
  try {
    const response = await fetch(`${AUTH_SERVICE_URL()}/internal/support/tickets/${encodeURIComponent(ticketId)}/status`, {
      method: 'GET',
      headers: internalHeaders(caller, traceId),
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
    if (response.status === 404) return { found: false };
    if (!response.ok) return { found: false, unavailable: true };
    const body = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: { status?: 'OPEN' | 'IN_PROGRESS' | 'CLOSED' };
    } | null;
    if (!body?.success || !body.data?.status) return { found: false, unavailable: true };
    return { found: true, status: body.data.status };
  } catch {
    return { found: false, unavailable: true };
  }
}
