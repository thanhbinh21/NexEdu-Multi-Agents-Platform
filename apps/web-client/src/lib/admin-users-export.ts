import type { AdminUserDto, PaginationDto } from '@/app/actions/admin/types';
import type { ApiResponse } from '@/lib/server/api-client';
import { DEFAULT_ADMIN_TIME_ZONE } from './admin-time';

type ExportPage = { users: AdminUserDto[]; pagination: PaginationDto };
const exportFailure = () => new Error('Danh sách đã thay đổi hoặc chưa tải đầy đủ. Hãy tải lại rồi xuất lại.');

/** Collect only complete, non-duplicated results for the filter captured by the caller. */
export async function collectAdminUsersForExport(
  expectedTotal: number,
  loadPage: (page: number) => Promise<ApiResponse<ExportPage>>,
): Promise<AdminUserDto[]> {
  if (!Number.isSafeInteger(expectedTotal) || expectedTotal < 0) throw exportFailure();
  const users: AdminUserDto[] = [];
  const ids = new Set<string>();
  for (let page = 1; users.length < expectedTotal; page += 1) {
    let response: ApiResponse<ExportPage>;
    try { response = await loadPage(page); }
    catch { throw exportFailure(); }
    const data = response.success ? response.data : null;
    if (!data || data.pagination.total !== expectedTotal || data.pagination.page !== page
      || page > data.pagination.totalPages || data.users.length === 0) throw exportFailure();
    for (const user of data.users) {
      if (!user.id || ids.has(user.id)) throw exportFailure();
      ids.add(user.id);
      users.push(user);
    }
    if (users.length > expectedTotal || (page === data.pagination.totalPages && users.length !== expectedTotal)) throw exportFailure();
  }
  return users;
}

function csvCell(value: string): string {
  // Quotes preserve commas/newlines; a leading apostrophe prevents spreadsheet
  // applications from interpreting account-controlled text as a formula.
  const literal = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${literal.replaceAll('"', '""')}"`;
}

export function buildAdminUsersCsv(users: readonly AdminUserDto[]): string {
  const date = new Intl.DateTimeFormat('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' });
  const formatDate = (value: string) => {
    const parts = Object.fromEntries(date.formatToParts(new Date(value)).map(part => [part.type, part.value]));
    return `${parts.day}/${parts.month}/${parts.year}`;
  };
  const roles: Record<string, string> = { LEARNER: 'Học viên', STUDENT: 'Học viên', CREATOR: 'Creator', ADMIN: 'Admin' };
  const statuses: Record<string, string> = { ACTIVE: 'Đang hoạt động', BANNED: 'Bị cấm', SUSPENDED: 'Tạm khóa' };
  const rows = [
    ['ID', 'Người dùng', 'Email', 'Vai trò', 'Trạng thái', 'Ngày tạo (giờ Việt Nam)'],
    ...users.map(user => [user.id, user.name || user.fullName || user.username || '', user.email,
      roles[user.role] ?? user.role, statuses[user.status] ?? user.status, formatDate(user.createdAt)]),
  ];
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
