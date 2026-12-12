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
  work: { group: 'Tổng quan', page: 'Việc cần xử lý', href: `${STUDIO_ROOT}/work` },
  courses: { group: 'Nội dung Creator', page: 'Khóa học', href: `${STUDIO_ROOT}/courses` },
  contents: { group: 'Nội dung Creator', page: 'Nội dung của tôi', href: `${STUDIO_ROOT}/contents` },
  qa: { group: 'Học viên & hỗ trợ', page: 'Hỏi & Đáp (Q&A)', href: `${STUDIO_ROOT}/qa` },
  learners: { group: 'Học viên & hỗ trợ', page: 'Học viên', href: `${STUDIO_ROOT}/learners` },
  'learning-analytics': { group: 'Học viên & hỗ trợ', page: 'Học viên', href: `${STUDIO_ROOT}/learners` },
  reviews: { group: 'Học viên & hỗ trợ', page: 'Bài thực hành cần chấm', href: `${STUDIO_ROOT}/reviews` },
  support: { group: 'Học viên & hỗ trợ', page: 'Hỗ trợ', href: `${STUDIO_ROOT}/support` },
  analytics: { group: 'Thu nhập', page: 'Phân tích', href: `${STUDIO_ROOT}/analytics` },
  orders: { group: 'Thu nhập', page: 'Đơn hàng', href: `${STUDIO_ROOT}/orders` },
  settings: { group: 'Thu nhập', page: 'Nhận tiền', href: `${STUDIO_ROOT}/settings` },
  profile: { group: 'Hồ sơ Creator', page: 'Hồ sơ công khai', href: `${STUDIO_ROOT}/profile` },
};

function normalizePath(pathname: string) {
  const pathOnly = pathname.split(/[?#]/, 1)[0] || STUDIO_ROOT;
  return pathOnly.length > 1 ? pathOnly.replace(/\/+$/, '') : pathOnly;
}

function isPathFaqEditor(path: string) {
  return /^\/creator\/studio\/learning-paths\/[^/]+\/faqs$/.test(path);
}

function breadcrumb(group: string, page: string, href?: string): CreatorBreadcrumbSegment[] {
  return [ROOT_BREADCRUMB, { label: group, ...(href && group !== 'Tổng quan' ? { href } : {}) }, { label: page }];
}

function resolveContentBreadcrumb(pathSegments: string[], section: 'contents' | 'courses' | 'skills') {
  const [, ...rest] = pathSegments;
  const sectionHref = section === 'skills' ? `${STUDIO_ROOT}/contents` : `${STUDIO_ROOT}/${section}`;
  if (rest.length === 0) {
    const page = section === 'skills' ? 'Kỹ năng lịch sử' : section === 'courses' ? 'Khóa học' : 'Nội dung của tôi';
    return breadcrumb('Nội dung Creator', page, sectionHref);
  }

  const [resourceOrAction, detail] = rest;
  if (section === 'skills' && (resourceOrAction === 'create' || resourceOrAction === 'new')) {
    return breadcrumb('Nội dung Creator', 'Tạo kỹ năng', sectionHref);
  }
  if (section === 'courses' && (resourceOrAction === 'create' || resourceOrAction === 'new')) {
    return breadcrumb('Nội dung Creator', 'Tạo khóa học', sectionHref);
  }
  if (resourceOrAction === 'create' || resourceOrAction === 'new') {
    return breadcrumb('Nội dung Creator', 'Tạo nội dung', sectionHref);
  }

  if (section === 'skills') {
    const page = detail === 'detail' ? 'Chi tiết kỹ năng lịch sử' : 'Mở kỹ năng lịch sử';
    return breadcrumb('Nội dung Creator', page, sectionHref);
  }

  const resourceLabel = section === 'courses' ? 'khóa học' : 'nội dung';
  const detailLabels: Record<string, string> = {
    detail: `Chi tiết ${resourceLabel}`,
    curriculum: 'Chương trình học',
    learners: 'Học viên',
    faqs: 'Hỏi & Đáp',
    'single-video': 'Video đơn',
  };
  const page = detail ? detailLabels[detail] || `Chi tiết ${resourceLabel}` : `Biên tập ${resourceLabel}`;
  return breadcrumb('Nội dung Creator', page, sectionHref);
}

/** Resolves Creator Studio breadcrumbs without exposing dynamic resource IDs. */
export function resolveCreatorBreadcrumb(pathname: string): CreatorBreadcrumbSegment[] {
  const path = normalizePath(pathname);
  if (path !== STUDIO_ROOT && !path.startsWith(`${STUDIO_ROOT}/`)) return [ROOT_BREADCRUMB];

  const pathSegments = path.slice(STUDIO_ROOT.length).split('/').filter(Boolean);
  const [section] = pathSegments;
  if (!section) return breadcrumb('Tổng quan', 'Bảng điều khiển', STUDIO_ROOT);

  if (isPathFaqEditor(path)) {
    return [ROOT_BREADCRUMB,
      { label: 'Hỏi & Đáp (Q&A)', href: `${STUDIO_ROOT}/qa` },
      { label: 'Kho FAQ', href: `${STUDIO_ROOT}/qa/faqs` },
      { label: 'Biên tập FAQ' },
    ];
  }
  if (path === `${STUDIO_ROOT}/qa/faqs`) {
    return [ROOT_BREADCRUMB, { label: 'Hỏi & Đáp (Q&A)', href: `${STUDIO_ROOT}/qa` }, { label: 'Kho FAQ' }];
  }

  if (section === 'contents' || section === 'courses' || section === 'skills') {
    return resolveContentBreadcrumb(pathSegments, section);
  }

  if (section === 'learning-paths') {
    const page = pathSegments.length > 1 ? 'Chi tiết lộ trình' : 'Lộ trình Creator';
    return breadcrumb('Nội dung Creator', page, `${STUDIO_ROOT}/learning-paths`);
  }

  const route = SIMPLE_ROUTES[section];
  return route
    ? breadcrumb(route.group, route.page, route.href)
    : breadcrumb('Nội dung Creator', 'Chi tiết Creator', `${STUDIO_ROOT}/contents`);
}

/** Matches the visible course-first navigation items, including retained learner history routes. */
export function isCreatorStudioNavItemActive(pathname: string, href: string) {
  const path = normalizePath(pathname);
  const normalizedHref = normalizePath(href);
  if (normalizedHref === STUDIO_ROOT) return path === STUDIO_ROOT;
  if (isPathFaqEditor(path)) return normalizedHref === `${STUDIO_ROOT}/qa`;

  if (normalizedHref === `${STUDIO_ROOT}/learners`) {
    const learnerRoutes = [normalizedHref, `${STUDIO_ROOT}/learning-analytics`];
    return learnerRoutes.some((base) => path === base || path.startsWith(`${base}/`));
  }

  return path === normalizedHref || path.startsWith(`${normalizedHref}/`);
}
