export type AdminNavIconKey =
  | 'dashboard'
  | 'work'
  | 'users'
  | 'creator'
  | 'roadmaps'
  | 'skills'
  | 'archive'
  | 'courses'
  | 'faq'
  | 'reviews'
  | 'categories'
  | 'technology'
  | 'learning'
  | 'enrollments'
  | 'assets'
  | 'revenue'
  | 'orders'
  | 'transactions'
  | 'reconciliation'
  | 'payouts'
  | 'ai'
  | 'support'
  | 'notifications'
  | 'settings'
  | 'system'
  | 'dlq'
  | 'audit';

export interface AdminNavItem {
  id: string;
  label: string;
  href: string;
  icon: AdminNavIconKey;
  aliases?: string[];
}

export interface AdminNavGroup {
  id: string;
  label: string;
  items: AdminNavItem[];
}

export interface AdminBreadcrumbSegment {
  label: string;
  href?: string;
}

/**
 * Navigation registry for NexEdu Admin Workspace.
 * Only routes that currently have live page.tsx handlers are exposed as clickable links;
 * upcoming WP routes are added as their Work Packages land.
 */
export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: 'overview',
    label: 'Tổng quan',
    items: [
      { id: 'dashboard', label: 'Bảng điều khiển', href: '/admin', icon: 'dashboard' },
      { id: 'work-inbox', label: 'Việc cần xử lý', href: '/admin/work', icon: 'work' },
    ],
  },
  {
    id: 'people',
    label: 'Người dùng',
    items: [
      { id: 'users', label: 'Người dùng & Quyền', href: '/admin/users', icon: 'users' },
      { id: 'creator-apps', label: 'Quản lý Creator', href: '/admin/creator-applications', icon: 'creator' },
    ],
  },
  {
    id: 'knowledge',
    label: 'Tri thức chuẩn',
    items: [
      { id: 'roadmaps', label: 'Roadmap & Item', href: '/admin/roadmaps', icon: 'roadmaps' },
      { id: 'skill-requests', label: 'Yêu cầu kỹ năng', href: '/admin/skill-support-requests', icon: 'skills' },
      {
        id: 'archive',
        label: 'Lưu trữ & Tương thích',
        href: '/admin/archive',
        aliases: ['/admin/knowledge', '/admin/learning-foundation', '/admin/learning-path-catalog'],
        icon: 'archive',
      },
    ],
  },
  {
    id: 'content',
    label: 'Nội dung Creator',
    items: [
      {
        id: 'courses',
        label: 'Nội dung Creator',
        href: '/admin/courses',
        aliases: ['/admin/creator-learning-paths'],
        icon: 'courses',
      },
      { id: 'moderation', label: 'Kiểm duyệt & Q&A', href: '/admin/content/moderation', icon: 'faq' },
      { id: 'faq-reports', label: 'Báo cáo FAQ', href: '/admin/course-faq-reports', icon: 'faq' },
      { id: 'reviews', label: 'Đánh giá', href: '/admin/reviews', icon: 'reviews' },
      { id: 'categories', label: 'Danh mục', href: '/admin/categories', icon: 'categories' },
      { id: 'technology', label: 'Cập nhật công nghệ', href: '/admin/technology', icon: 'technology' },
    ],
  },
  {
    id: 'learning',
    label: 'Học tập',
    items: [
      { id: 'learning-overview', label: 'Hoạt động học', href: '/admin/learning', icon: 'learning' },
      { id: 'learning-enrollments', label: 'Ghi danh & Chứng chỉ', href: '/admin/learning/enrollments', icon: 'enrollments' },
      { id: 'learning-assets', label: 'Tài sản Media', href: '/admin/learning/assets', icon: 'assets' },
    ],
  },
  {
    id: 'finance',
    label: 'Tài chính',
    items: [
      { id: 'revenue', label: 'Doanh thu', href: '/admin/revenue', icon: 'revenue' },
      { id: 'orders', label: 'Đơn hàng', href: '/admin/orders', icon: 'orders' },
      { id: 'transactions', label: 'Giao dịch & Sổ cái', href: '/admin/transactions', icon: 'transactions' },
      { id: 'reconciliation', label: 'Đối soát', href: '/admin/reconciliation', icon: 'reconciliation' },
      { id: 'payouts', label: 'Rút tiền', href: '/admin/payouts', icon: 'payouts' },
    ],
  },
  {
    id: 'ai',
    label: 'AI & Agents',
    items: [
      { id: 'ai-overview', label: 'AI & Agents', href: '/admin/ai', icon: 'ai' },
    ],
  },
  {
    id: 'support',
    label: 'Hỗ trợ & Thông báo',
    items: [
      { id: 'support', label: 'Hỗ trợ', href: '/admin/support', aliases: ['/admin/community'], icon: 'support' },
      { id: 'notifications', label: 'Thông báo', href: '/admin/notifications', icon: 'notifications' },
    ],
  },
  {
    id: 'operations',
    label: 'Vận hành',
    items: [
      {
        id: 'settings',
        label: 'Cấu hình',
        href: '/admin/settings',
        aliases: ['/admin/system-config'],
        icon: 'settings',
      },
      { id: 'system', label: 'Hệ thống', href: '/admin/system', icon: 'system' },
      { id: 'dlq', label: 'Sự kiện lỗi (DLQ)', href: '/admin/dlq', icon: 'dlq' },
      { id: 'audit-log', label: 'Nhật ký quản trị', href: '/admin/audit-log', icon: 'audit' },
    ],
  },
];

export function normalizeAdminPath(path: string): string {
  const clean = path.split('?')[0].split('#')[0];
  if (clean.length > 1 && clean.endsWith('/')) return clean.slice(0, -1);
  return clean || '/admin';
}

export function isAdminNavItemActive(pathname: string, item: AdminNavItem): boolean {
  const current = normalizeAdminPath(pathname);
  const candidates = [item.href, ...(item.aliases ?? [])].map(normalizeAdminPath);
  return candidates.some((href) =>
    href === '/admin' ? current === '/admin' : current === href || current.startsWith(`${href}/`),
  );
}

const ROUTE_DETAIL_LABELS: Array<{ prefix: string; label: string }> = [
  { prefix: '/admin/users/', label: 'Chi tiết tài khoản' },
  { prefix: '/admin/orders/', label: 'Chi tiết đơn hàng' },
  { prefix: '/admin/creator-applications/', label: 'Chi tiết hồ sơ Creator' },
  { prefix: '/admin/courses/creator-paths/', label: 'Chi tiết lộ trình Creator' },
  { prefix: '/admin/courses/submissions/', label: 'Chi tiết phiên bản gửi duyệt' },
  { prefix: '/admin/knowledge/mappings', label: 'Mapping tri thức cũ' },
];

export function resolveAdminBreadcrumb(pathname: string): AdminBreadcrumbSegment[] {
  const normalized = normalizeAdminPath(pathname);
  const root: AdminBreadcrumbSegment = { label: 'Quản trị', href: '/admin' };
  if (normalized === '/admin') {
    return [root, { label: 'Tổng quan' }];
  }

  for (const group of ADMIN_NAV_GROUPS) {
    for (const item of group.items) {
      if (item.href === '/admin') continue;
      if (isAdminNavItemActive(normalized, item)) {
        const isExact =
          normalizeAdminPath(item.href) === normalized ||
          (item.aliases ?? []).some((alias) => normalizeAdminPath(alias) === normalized);
        if (isExact) {
          return [root, { label: group.label }, { label: item.label }];
        }
        const detail = ROUTE_DETAIL_LABELS.find((entry) => normalized.startsWith(entry.prefix));
        return [
          root,
          { label: group.label },
          { label: item.label, href: item.href },
          { label: detail ? detail.label : 'Chi tiết' },
        ];
      }
    }
  }

  return [root, { label: 'Vận hành' }];
}

/**
 * Routes quick entity ID lookups from the top workspace bar.
 * Supports prefixes: ord:/order:, user:, ticket:, path:, sub:, payout:, roadmap:, dlq: or direct search fallback.
 */
export function resolveQuickEntityJump(rawInput: string): string | null {
  const value = rawInput.trim();
  if (!value) return null;

  const lower = value.toLowerCase();
  if (lower.startsWith('ord:') || lower.startsWith('order:')) {
    const id = value.slice(value.indexOf(':') + 1).trim();
    return id ? `/admin/orders/${encodeURIComponent(id)}` : null;
  }
  if (lower.startsWith('user:')) {
    const query = value.slice(value.indexOf(':') + 1).trim();
    return query ? `/admin/users?search=${encodeURIComponent(query)}` : null;
  }
  if (lower.startsWith('ticket:')) {
    const id = value.slice(value.indexOf(':') + 1).trim();
    return id ? `/admin/support?ticketId=${encodeURIComponent(id)}` : null;
  }
  if (lower.startsWith('path:')) {
    const id = value.slice(value.indexOf(':') + 1).trim();
    return id ? `/admin/courses/creator-paths/${encodeURIComponent(id)}` : null;
  }
  if (lower.startsWith('sub:')) {
    const id = value.slice(value.indexOf(':') + 1).trim();
    return id ? `/admin/courses/submissions/${encodeURIComponent(id)}` : null;
  }
  if (lower.startsWith('payout:')) {
    const id = value.slice(value.indexOf(':') + 1).trim();
    return id ? `/admin/payouts?payoutId=${encodeURIComponent(id)}` : null;
  }
  if (lower.startsWith('roadmap:') || lower.startsWith('item:')) {
    const id = value.slice(value.indexOf(':') + 1).trim();
    return id ? `/admin/roadmaps?q=${encodeURIComponent(id)}` : null;
  }
  if (lower.startsWith('dlq:')) {
    const id = value.slice(value.indexOf(':') + 1).trim();
    return id ? `/admin/dlq?search=${encodeURIComponent(id)}` : null;
  }

  return `/admin/users?search=${encodeURIComponent(value)}`;
}
