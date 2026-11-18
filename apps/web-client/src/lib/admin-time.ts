export const DEFAULT_ADMIN_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const MIN_ADMIN_TIME_DATE = '1900-01-01';
export const MAX_ADMIN_TIME_DATE = '2100-12-31';

export type AdminTimePreset = 'day' | 'month' | 'year' | 'custom';
export type AdminTimeQuickPreset = 'today' | 'last7Days' | 'thisMonth' | 'thisYear';
export type AdminTimeInterval = 'hour' | 'day' | 'month';

export interface AdminTimeFilterValue {
  preset: AdminTimePreset;
  startDate: string;
  endDate: string;
}

export interface AdminTimeBucket {
  key: string;
  start: string;
  end: string;
  label: string;
}

export interface ResolvedAdminTimeRange {
  from: string;
  to: string;
  interval: AdminTimeInterval;
  buckets: AdminTimeBucket[];
}

type SearchParamsReader = Pick<URLSearchParams, 'get'>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PRESETS = new Set<AdminTimePreset>(['day', 'month', 'year', 'custom']);
const DATE_FORMATTER_OPTIONS: Intl.DateTimeFormatOptions = {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
};

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

function dateString(year: number, month: number, day: number): string {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

function partsInTimeZone(value: Date): Record<string, number> {
  const parts = new Intl.DateTimeFormat('en-CA', DATE_FORMATTER_OPTIONS).formatToParts(value);
  return Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  );
}

function localDateParts(value: Date): { year: number; month: number; day: number } {
  const parts = partsInTimeZone(value);
  return { year: parts.year, month: parts.month, day: parts.day };
}

function localDateString(value: Date): string {
  const { year, month, day } = localDateParts(value);
  return dateString(year, month, day);
}

function isValidDateString(value: string | null | undefined): boolean {
  if (!value || !DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return candidate.getUTCFullYear() === year
    && candidate.getUTCMonth() + 1 === month
    && candidate.getUTCDate() === day;
}

function addCalendarDays(value: string, days: number): string {
  const [year, month, day] = value.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return dateString(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

function lastDateOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parseReferenceDate(value: string | undefined, now: Date): string {
  if (value && isValidDateString(value)) return value;
  if (value && /^\d{4}-\d{2}$/.test(value)) {
    const [year, month] = value.split('-').map(Number);
    if (month >= 1 && month <= 12) return dateString(year, month, 1);
  }
  if (value && /^\d{4}$/.test(value)) return `${value}-01-01`;
  return localDateString(now);
}

function compareDates(left: string, right: string): number {
  return left.localeCompare(right);
}

function calendarDayCount(startDate: string, endDate: string): number {
  const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
  const [endYear, endMonth, endDay] = endDate.split('-').map(Number);
  const start = Date.UTC(startYear, startMonth - 1, startDay);
  const end = Date.UTC(endYear, endMonth - 1, endDay);
  return Math.floor((end - start) / 86_400_000) + 1;
}

function localDateTimeToUtc(date: string, hour = 0): Date {
  const [year, month, day] = date.split('-').map(Number);
  const targetWallTime = Date.UTC(year, month - 1, day, hour);
  let candidate = targetWallTime;

  // Resolve a wall-clock time using the actual zone rules, rather than assuming
  // the machine running this code is in the admin's timezone.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = partsInTimeZone(new Date(candidate));
    const observedWallTime = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const correction = targetWallTime - observedWallTime;
    if (correction === 0) break;
    candidate += correction;
  }

  return new Date(candidate);
}

function localDateKey(value: Date): string {
  const { year, month, day } = localDateParts(value);
  return dateString(year, month, day);
}

function localHourKey(value: Date): string {
  const parts = partsInTimeZone(value);
  return `${dateString(parts.year, parts.month, parts.day)}T${pad(parts.hour)}`;
}

function localMonthKey(value: Date): string {
  const parts = localDateParts(value);
  return `${pad(parts.year, 4)}-${pad(parts.month)}`;
}

function formatBucketLabel(value: Date, interval: AdminTimeInterval): string {
  const options: Intl.DateTimeFormatOptions = interval === 'hour'
    ? { timeZone: DEFAULT_ADMIN_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
    : interval === 'day'
      ? { timeZone: DEFAULT_ADMIN_TIME_ZONE, day: '2-digit', month: '2-digit' }
      : { timeZone: DEFAULT_ADMIN_TIME_ZONE, month: 'short', year: 'numeric' };
  return new Intl.DateTimeFormat('vi-VN', options).format(value);
}

function toBucket(
  key: string,
  start: Date,
  end: Date,
  interval: AdminTimeInterval,
): AdminTimeBucket {
  return {
    key,
    start: start.toISOString(),
    end: end.toISOString(),
    label: formatBucketLabel(start, interval),
  };
}

function normalizePresetRange(value: AdminTimeFilterValue, now: Date): AdminTimeFilterValue {
  if (value.preset === 'custom') return value;

  const anchor = parseReferenceDate(value.startDate, now);
  const [year, month, day] = anchor.split('-').map(Number);

  if (value.preset === 'day') {
    return { preset: 'day', startDate: anchor, endDate: anchor };
  }
  if (value.preset === 'month') {
    const startDate = dateString(year, month, 1);
    const endDate = dateString(year, month, lastDateOfMonth(year, month));
    return { preset: 'month', startDate, endDate };
  }

  return {
    preset: 'year',
    startDate: `${pad(year, 4)}-01-01`,
    endDate: `${pad(year, 4)}-12-31`,
  };
}

export function getDefaultAdminTimeFilter(now = new Date()): AdminTimeFilterValue {
  const { year, month } = localDateParts(now);
  return {
    preset: 'month',
    startDate: dateString(year, month, 1),
    endDate: dateString(year, month, lastDateOfMonth(year, month)),
  };
}

export function createAdminTimeFilter(
  preset: AdminTimePreset,
  referenceDate?: string,
  currentValue?: AdminTimeFilterValue,
  now = new Date(),
): AdminTimeFilterValue {
  if (preset === 'custom') {
    const fallback = currentValue ?? getDefaultAdminTimeFilter(now);
    return { preset, startDate: fallback.startDate, endDate: fallback.endDate };
  }

  const anchor = parseReferenceDate(referenceDate ?? currentValue?.startDate, now);
  return normalizePresetRange({ preset, startDate: anchor, endDate: anchor }, now);
}

export function createAdminTimeQuickFilter(
  preset: AdminTimeQuickPreset,
  now = new Date(),
): AdminTimeFilterValue {
  const today = localDateString(now);
  if (preset === 'today') return createAdminTimeFilter('day', today, undefined, now);
  if (preset === 'last7Days') {
    return { preset: 'custom', startDate: addCalendarDays(today, -6), endDate: today };
  }
  if (preset === 'thisMonth') return createAdminTimeFilter('month', today, undefined, now);
  return createAdminTimeFilter('year', today, undefined, now);
}

export function parseAdminTimeFilter(
  searchParams: SearchParamsReader,
  now = new Date(),
): AdminTimeFilterValue {
  const fallback = getDefaultAdminTimeFilter(now);
  const rawPreset = searchParams.get('period');
  const preset = PRESETS.has(rawPreset as AdminTimePreset)
    ? rawPreset as AdminTimePreset
    : fallback.preset;
  const startDate = searchParams.get('start');
  const endDate = searchParams.get('end');

  if (preset === 'custom') {
    if (!startDate
      || !endDate
      || !isValidDateString(startDate)
      || !isValidDateString(endDate)
      || startDate < MIN_ADMIN_TIME_DATE
      || endDate > MAX_ADMIN_TIME_DATE
      || compareDates(startDate, endDate) > 0) {
      return fallback;
    }
    return { preset, startDate, endDate };
  }

  const validStartDate = startDate
    && isValidDateString(startDate)
    && startDate >= MIN_ADMIN_TIME_DATE
    && startDate <= MAX_ADMIN_TIME_DATE
    ? startDate
    : undefined;
  return createAdminTimeFilter(preset, validStartDate, undefined, now);
}

export function serializeAdminTimeFilter(
  value: AdminTimeFilterValue,
  currentSearchParams?: string | Pick<URLSearchParams, 'toString'>,
): URLSearchParams {
  const params = new URLSearchParams(
    typeof currentSearchParams === 'string' ? currentSearchParams : currentSearchParams?.toString(),
  );
  params.set('period', value.preset);
  params.set('start', value.startDate);
  params.set('end', value.endDate);
  return params;
}

export function resolveAdminTimeRange(
  value: AdminTimeFilterValue,
  now = new Date(),
): ResolvedAdminTimeRange {
  const normalized = normalizePresetRange(value, now);
  if (!isValidDateString(normalized.startDate)
    || !isValidDateString(normalized.endDate)
    || normalized.startDate < MIN_ADMIN_TIME_DATE
    || normalized.endDate > MAX_ADMIN_TIME_DATE
    || compareDates(normalized.startDate, normalized.endDate) > 0) {
    throw new RangeError('Admin time range must contain a valid start and end date.');
  }

  const dayCount = calendarDayCount(normalized.startDate, normalized.endDate);
  const interval: AdminTimeInterval = normalized.preset === 'day'
    ? 'hour'
    : normalized.preset === 'month'
      ? 'day'
      : normalized.preset === 'year'
        ? 'month'
        : dayCount === 1
          ? 'hour'
          : dayCount <= 90
            ? 'day'
            : 'month';

  const fromDate = localDateTimeToUtc(normalized.startDate);
  const toDate = localDateTimeToUtc(addCalendarDays(normalized.endDate, 1));
  const buckets: AdminTimeBucket[] = [];

  if (interval === 'hour') {
    const endMs = toDate.getTime();
    for (let startMs = fromDate.getTime(); startMs < endMs; startMs += 3_600_000) {
      const start = new Date(startMs);
      const end = new Date(Math.min(startMs + 3_600_000, endMs));
      buckets.push(toBucket(localHourKey(start), start, end, interval));
    }
  } else if (interval === 'day') {
    for (let date = normalized.startDate; compareDates(date, addCalendarDays(normalized.endDate, 1)) < 0; date = addCalendarDays(date, 1)) {
      const start = localDateTimeToUtc(date);
      const end = localDateTimeToUtc(addCalendarDays(date, 1));
      buckets.push(toBucket(localDateKey(start), start, end, interval));
    }
  } else {
    const [firstYear, firstMonth] = normalized.startDate.split('-').map(Number);
    const [lastYear, lastMonth] = normalized.endDate.split('-').map(Number);
    let year = firstYear;
    let month = firstMonth;

    while (year < lastYear || (year === lastYear && month <= lastMonth)) {
      const monthStartDate = dateString(year, month, 1);
      const nextMonthStartDate = month === 12
        ? dateString(year + 1, 1, 1)
        : dateString(year, month + 1, 1);
      const start = new Date(Math.max(fromDate.getTime(), localDateTimeToUtc(monthStartDate).getTime()));
      const end = new Date(Math.min(toDate.getTime(), localDateTimeToUtc(nextMonthStartDate).getTime()));
      buckets.push(toBucket(localMonthKey(start), start, end, interval));

      if (month === 12) {
        year += 1;
        month = 1;
      } else {
        month += 1;
      }
    }
  }

  return {
    from: fromDate.toISOString(),
    to: toDate.toISOString(),
    interval,
    buckets,
  };
}
