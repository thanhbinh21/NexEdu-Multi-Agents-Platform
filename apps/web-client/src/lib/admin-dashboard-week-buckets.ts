import { resolveAdminTimeRange, type AdminTimeBucket } from './admin-time';

const LOCAL_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
const LABEL_DATE = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit',
});

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function labelDate(time: number): string {
  const parts = Object.fromEntries(LABEL_DATE.formatToParts(time).map((part) => [part.type, part.value]));
  return `${parts.day}/${parts.month}`;
}

/** Monday keys match owner SQL; bounds and labels describe only the selected window. */
export function adminDashboardWeekBuckets(from: string, to: string): AdminTimeBucket[] {
  const fromMs = Date.parse(from);
  const toMs = Date.parse(to);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs > toMs) {
    throw new RangeError('Weekly chart requires a valid, ordered time range.');
  }
  if (fromMs === toMs) return [];
  const parts = Object.fromEntries(LOCAL_DATE.formatToParts(new Date(fromMs)).map((part) => [part.type, part.value]));
  const localDate = `${parts.year}-${parts.month}-${parts.day}`;
  const weekday = new Date(`${localDate}T00:00:00Z`).getUTCDay();
  let monday = addDays(localDate, -((weekday + 6) % 7));
  const buckets: AdminTimeBucket[] = [];

  while (true) {
    // Reuse the existing timezone-aware calendar resolver, including its
    // inclusive start and exclusive end semantics, rather than a fixed offset.
    const week = resolveAdminTimeRange({ preset: 'custom', startDate: monday, endDate: addDays(monday, 6) });
    const weekStart = Date.parse(week.from);
    const weekEnd = Date.parse(week.to);
    if (weekStart >= toMs) break;
    const start = Math.max(fromMs, weekStart);
    const end = Math.min(toMs, weekEnd);
    const partial = start !== weekStart || end !== weekEnd;
    buckets.push({
      key: monday,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      label: `${labelDate(start)}–${labelDate(end - 1)}${partial ? '*' : ''}`,
    });
    if (weekEnd >= toMs) break;
    monday = addDays(monday, 7);
  }
  return buckets;
}
