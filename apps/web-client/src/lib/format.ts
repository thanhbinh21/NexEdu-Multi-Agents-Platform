const VI_DATE = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const VI_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatVnd(
  value: unknown,
  options?: { freeLabel?: string; fallback?: string },
): string {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return options?.fallback ?? '—';
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return options?.fallback ?? '—';
  if (num === 0 && options?.freeLabel) return options.freeLabel;
  return `${Math.round(num).toLocaleString('vi-VN')} ₫`;
}

export function formatDateVi(value: unknown, fallback = '—'): string {
  if (!value) return fallback;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return fallback;
  return VI_DATE.format(date);
}

export function formatDateTimeVi(value: unknown, fallback = '—'): string {
  if (!value) return fallback;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return fallback;
  return VI_DATE_TIME.format(date);
}

export function formatPercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((100 * numerator) / denominator)));
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '—';
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}
