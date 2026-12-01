export interface CreatorBreadcrumbSegment {
  label: string;
  href?: string;
}

const STUDIO_ROOT = '/creator/studio';
const ROOT_BREADCRUMB: CreatorBreadcrumbSegment = {
  label: 'Creator Studio',
  href: STUDIO_ROOT,
};

const SIMPLE_ROUTES: Record<string, { group: string; page: string; href: string }> = {
  contents: { group: 'Nội dung Creator', page: 'Content', href: `${STUDIO_ROOT}/contents` },
  'learning-paths': { group: 'Nội dung Creator', page: 'Lộ trình Creator', href: `${STUDIO_ROOT}/learning-paths` },
  qa: { group: 'Nội dung Creator', page: 'Hỏi & Đáp (Q&A)', href: `${STUDIO_ROOT}/qa` },
  'learning-analytics': { group: 'Nội dung Creator', page: 'Học viên', href: `${STUDIO_ROOT}/learning-analytics` },
  support: { group: 'Nội dung Creator', page: 'Hỗ trợ', href: `${STUDIO_ROOT}/support` },
  analytics: { group: 'Doanh thu & thanh toán', page: 'Phân tích', href: `${STUDIO_ROOT}/analytics` },
  settings: { group: 'Doanh thu & thanh toán', page: 'Kênh thanh toán', href: `${STUDIO_ROOT}/settings` },
  profile: { group: 'Hồ sơ Creator', page: 'Hồ sơ công khai', href: `${STUDIO_ROOT}/profile` },
};

function normalizePath(pathname: string) {
  const pathOnly = pathname.split(/[?#]/, 1)[0] || STUDIO_ROOT;
  return pathOnly.length > 1 ? pathOnly.replace(/\/+$/, '') : pathOnly;
}

function breadcrumb(group: string, page: string, href?: string): CreatorBreadcrumbSegment[] {
  return [ROOT_BREADCRUMB, { label: group, ...(href && group !== 'Tổng quan' ? { href } : {}) }, { label: page }];
}

function resolveContentBreadcrumb(pathSegments: string[], section: 'contents' | 'courses' | 'skills') {
  const [, ...rest] = pathSegments;
  const contentHref = `${STUDIO_ROOT}/contents`;
  if (rest.length === 0) {
    const page = section === 'skills' ? 'Kỹ năng' : 'Content';
    return breadcrumb('Nội dung Creator', page, contentHref);
  }

  const [resourceOrAction, detail] = rest;
  if (section === 'skills' && (resourceOrAction === 'create' || resourceOrAction === 'new')) {
    return breadcrumb('Nội dung Creator', 'Tạo kỹ năng', contentHref);
  }
  if (section === 'courses' && (resourceOrAction === 'create' || resourceOrAction === 'new')) {
    return breadcrumb('Nội dung Creator', 'Tạo khóa học', contentHref);
  }
  if (resourceOrAction === 'create' || resourceOrAction === 'new') {
    return breadcrumb('Nội dung Creator', 'Tạo Content', contentHref);
  }

  if (section === 'skills') {
    const page = detail === 'detail' ? 'Chi tiết kỹ năng' : 'Biên tập kỹ năng';
    return breadcrumb('Nội dung Creator', page, contentHref);
  }

  const detailLabels: Record<string, string> = {
    detail: 'Chi tiết Content',
    curriculum: 'Chương trình học',
    learners: 'Học viên',
    faqs: 'Hỏi & Đáp',
    'single-video': 'Video đơn',
  };
  const page = detail ? detailLabels[detail] || 'Chi tiết Content' : 'Biên tập Content';
  return breadcrumb('Nội dung Creator', page, contentHref);
}

/** Resolves Creator Studio breadcrumbs without exposing dynamic resource IDs. */
export function resolveCreatorBreadcrumb(pathname: string): CreatorBreadcrumbSegment[] {
  const path = normalizePath(pathname);
  if (path !== STUDIO_ROOT && !path.startsWith(`${STUDIO_ROOT}/`)) return [ROOT_BREADCRUMB];

  const pathSegments = path.slice(STUDIO_ROOT.length).split('/').filter(Boolean);
  const [section] = pathSegments;
  if (!section) return breadcrumb('Tổng quan', 'Bảng điều khiển', STUDIO_ROOT);

  if (section === 'contents' || section === 'courses' || section === 'skills') {
    return resolveContentBreadcrumb(pathSegments, section);
  }

  if (section === 'learning-paths' && pathSegments.length > 1) {
    return breadcrumb('Nội dung Creator', 'Chi tiết lộ trình', `${STUDIO_ROOT}/learning-paths`);
  }

  const route = SIMPLE_ROUTES[section];
  return route
    ? breadcrumb(route.group, route.page, route.href)
    : breadcrumb('Nội dung Creator', 'Chi tiết Creator', `${STUDIO_ROOT}/contents`);
}

/** Matches the visible Content navigation item on nested and legacy content routes. */
export function isCreatorStudioNavItemActive(pathname: string, href: string) {
  const path = normalizePath(pathname);
  const normalizedHref = normalizePath(href);
  if (normalizedHref === STUDIO_ROOT) return path === STUDIO_ROOT;

  const contentAliases = [`${STUDIO_ROOT}/courses`, `${STUDIO_ROOT}/skills`];
  if (normalizedHref === `${STUDIO_ROOT}/contents`) {
    return [normalizedHref, ...contentAliases].some((base) => path === base || path.startsWith(`${base}/`));
  }

  return path === normalizedHref || path.startsWith(`${normalizedHref}/`);
}
