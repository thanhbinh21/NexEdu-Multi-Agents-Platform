import { describe, expect, it } from 'vitest';
import { ADMIN_NAV_GROUPS, isAdminNavItemActive, resolveAdminUserRouteState, resolveQuickEntityJump } from './admin-navigation';

describe('admin navigation active item', () => {
  it('activates only the most specific item for nested routes', () => {
    const items = ADMIN_NAV_GROUPS.flatMap((group) => group.items);
    const activeItems = items.filter((item) => isAdminNavItemActive('/admin/learning/enrollments', item));

    expect(activeItems.map((item) => item.id)).toEqual(['learning-enrollments']);
  });

  it('keeps a parent active when a detail route has no dedicated item', () => {
    const items = ADMIN_NAV_GROUPS.flatMap((group) => group.items);
    const activeItems = items.filter((item) => isAdminNavItemActive('/admin/courses/creator-paths/path-1', item));

    expect(activeItems.map((item) => item.id)).toEqual(['courses']);
  });

  it('reads the current user search and resets the list tab when the URL changes', () => {
    expect(resolveAdminUserRouteState(new URLSearchParams('search=old&tab=roles'))).toEqual({
      search: 'old',
      tab: 'roles',
    });
    expect(resolveAdminUserRouteState(new URLSearchParams('search=new'))).toEqual({
      search: 'new',
      tab: 'list',
    });
  });

  it.each([
    ['ord:NEX0123456789ABCDEF0123456789ABCD', '/admin/orders?search=NEX0123456789ABCDEF0123456789ABCD'],
    ['NEX0123456789ABCDEF0123456789ABCD', '/admin/orders?search=NEX0123456789ABCDEF0123456789ABCD'],
    ['ord:ORDER-1', '/admin/orders/ORDER-1'],
    ['user:alex@example.test', '/admin/users?search=alex%40example.test'],
    ['7D2642F7-73E7-40F6-8ED5-5B3480BC7BDA', '/admin/users?search=7D2642F7-73E7-40F6-8ED5-5B3480BC7BDA'],
    ['ticket:123', '/admin/support?ticketId=123'],
    ['path:PATH-1', '/admin/courses/creator-paths/PATH-1'],
    ['sub:SUB-1', '/admin/courses/submissions/SUB-1'],
    ['payout:PAYOUT-1', '/admin/payouts?payoutId=PAYOUT-1'],
    ['roadmap:BACKEND', '/admin/roadmaps?q=BACKEND'],
    ['item:ITEM-1', '/admin/roadmaps?q=ITEM-1'],
    ['dlq:EVENT-1', '/admin/dlq?search=EVENT-1'],
  ])('routes %s to its matching Admin record', (query, destination) => {
    expect(resolveQuickEntityJump(query)).toBe(destination);
  });
});
