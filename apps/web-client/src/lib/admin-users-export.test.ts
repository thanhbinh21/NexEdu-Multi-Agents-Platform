import { describe, expect, it } from 'vitest';
import type { AdminUserDto, PaginationDto } from '@/app/actions/admin/types';
import { buildAdminUsersCsv, collectAdminUsersForExport } from './admin-users-export';

const user = (id: string, name = 'Nguyễn Minh Anh'): AdminUserDto => ({
  id, name, email: `${id}@nexedu.test`, role: 'LEARNER', status: 'ACTIVE', createdAt: '2026-11-01T18:00:00.000Z',
});
const result = (users: AdminUserDto[], pagination: PaginationDto) => ({
  success: true, code: 200, message: '', trace_id: 'export-test', data: { users, pagination },
});

describe('Admin users CSV export', () => {
  it('preserves Vietnamese names, embedded quotes/newlines, and Vietnam-local creation dates', () => {
    const csv = buildAdminUsersCsv([user('one', 'Nguyễn "Minh", Anh\nDòng hai')]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Nguyễn ""Minh"", Anh\nDòng hai"');
    expect(csv).toContain('"02/11/2026"');
    expect(csv).toContain('"one@nexedu.test"');
  });

  it.each(['=1+1', ' +SUM(1,2)', '-1+1', '@SUM(1,2)', '\t=1+1'])('exports formula-like account text as text: %j', (name) => {
    expect(buildAdminUsersCsv([user('one', name)])).toContain(`"'${name}"`);
  });

  it('collects all filtered pages instead of exporting only the visible page', async () => {
    const users = await collectAdminUsersForExport(3, async (page) => result(
      page === 1 ? [user('one'), user('two')] : [user('three')],
      { page, limit: 2, total: 3, totalPages: 2 },
    ));
    expect(users.map(row => row.id)).toEqual(['one', 'two', 'three']);
  });

  it('rejects changed totals, duplicate rows, and failed or incomplete pages instead of exporting partial data', async () => {
    await expect(collectAdminUsersForExport(3, async (page) => result([user('one')], { page, limit: 2, total: 4, totalPages: 2 }))).rejects.toThrow();
    await expect(collectAdminUsersForExport(3, async (page) => result([user('one'), user('one')], { page, limit: 2, total: 3, totalPages: 2 }))).rejects.toThrow();
    await expect(collectAdminUsersForExport(3, async (page) => result([], { page, limit: 2, total: 3, totalPages: 2 }))).rejects.toThrow();
    await expect(collectAdminUsersForExport(3, async () => ({ success: false, code: 503, data: null, message: 'private service error', trace_id: '' }))).rejects.not.toThrow('private service error');
    await expect(collectAdminUsersForExport(3, async () => { throw new Error('private transport error'); })).rejects.not.toThrow('private transport error');
  });
});
