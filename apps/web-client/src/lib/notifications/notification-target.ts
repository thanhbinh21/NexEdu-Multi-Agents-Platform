import { isSupportTicketId } from '../support/support-ticket';

type NotificationTargetInput = {
  type: string;
  metadata: unknown;
};

const APP_ORIGIN = 'https://nexedu.invalid';
const ALLOWED_ROUTE_ROOTS = [
  '/dashboard',
  '/learn',
  '/creator/studio',
  '/admin',
  '/qa',
  '/support',
  '/courses',
  '/creator-paths',
  '/certificates',
];
const ALLOWED_EXACT_ROUTES = ['/contribute', '/contribute/status', '/creator/application', '/creator/apply', '/creator/status'];

function fallbackRouteByRole(role?: string) {
  const normalizedRole = role?.toUpperCase();
  if (normalizedRole === 'ADMIN') return '/admin';
  if (normalizedRole === 'CREATOR') return '/creator';
  return '/dashboard';
}

function recordMetadata(metadata: unknown): Record<string, unknown> | null {
  return metadata !== null && typeof metadata === 'object' && !Array.isArray(metadata)
    ? metadata as Record<string, unknown>
    : null;
}

function isKnownRelativeRoute(value: string, role?: string): boolean {
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return false;

  let url: URL;
  try {
    url = new URL(value, APP_ORIGIN);
  } catch {
    return false;
  }
  if (url.origin !== APP_ORIGIN || url.username || url.password) return false;

  const rawPath = value.split(/[?#]/, 1)[0];
  const segments = rawPath.split('/').slice(1);
  for (const rawSegment of segments) {
    if (!rawSegment) continue;
    let segment: string;
    try {
      segment = decodeURIComponent(rawSegment);
    } catch {
      return false;
    }
    if (segment === '.' || segment === '..' || /[\/\\\u0000-\u001f\u007f]/.test(segment)) return false;
  }

  const pathname = url.pathname;
  if (pathname.startsWith('/support/') || pathname.startsWith('/admin/support/')) return false;
  if (ALLOWED_EXACT_ROUTES.includes(pathname)) return true;
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return role?.toUpperCase() === 'ADMIN';
  return ALLOWED_ROUTE_ROOTS.some((root) => root !== '/admin' && (pathname === root || (root !== '/support' && pathname.startsWith(`${root}/`))));
}

export function resolveNotificationTarget(notification: NotificationTargetInput, role?: string): string {
  const metadata = recordMetadata(notification.metadata);

  if (notification.type === 'QA_QUESTION_CREATED' || notification.type === 'QA_FOLLOW_UP_CREATED') {
    const normalizedRole = role?.toUpperCase();
    if (normalizedRole !== 'CREATOR') return fallbackRouteByRole(role);

    const safeId = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(value) ? value : '';
    const courseId = safeId(metadata?.courseId);
    const questionId = safeId(metadata?.questionId);
    const params = new URLSearchParams();
    if (courseId) params.set('courseId', courseId);
    if (questionId) params.set('questionId', questionId);
    for (const key of ['courseVersionId', 'creatorPathId', 'lessonId']) {
      const value = safeId(metadata?.[key]);
      if (value) params.set(key, value);
    }
    const pathRevision = metadata?.creatorPathRevision;
    if (typeof pathRevision === 'number' && Number.isSafeInteger(pathRevision) && pathRevision >= 0) params.set('creatorPathRevision', String(pathRevision));
    const query = params.toString();
    return `/creator/studio/qa${query ? `?${query}` : ''}`;
  }

  const routeValue = typeof metadata?.route === 'string'
    ? metadata.route
    : typeof metadata?.href === 'string'
      ? metadata.href
      : '';
  const metadataRoute = routeValue.trim();

  const userSupportMatch = /^\/support\/([^/?#]+)$/.exec(metadataRoute);
  if (userSupportMatch && isSupportTicketId(userSupportMatch[1])) {
    if (role?.toUpperCase() === 'CREATOR') {
      return `/creator/studio/support?ticketId=${encodeURIComponent(userSupportMatch[1])}`;
    }
    return `/dashboard/support?ticketId=${encodeURIComponent(userSupportMatch[1])}`;
  }

  const adminSupportMatch = /^\/admin\/support\/([^/?#]+)$/.exec(metadataRoute);
  if (adminSupportMatch && isSupportTicketId(adminSupportMatch[1])) {
    return role?.toUpperCase() === 'ADMIN'
      ? `/admin/support?ticketId=${encodeURIComponent(adminSupportMatch[1])}`
      : fallbackRouteByRole(role);
  }

  if (isKnownRelativeRoute(metadataRoute, role)) return metadataRoute;

  const courseId = typeof metadata?.courseId === 'string' ? metadata.courseId : '';
  const orderId = typeof metadata?.orderId === 'string' ? metadata.orderId : '';

  if (notification.type === 'PAYMENT_SUCCESS') return '/dashboard/orders';
  const certificateNumber = typeof metadata?.certificateNumber === 'string' ? metadata.certificateNumber : '';
  if (notification.type === 'CERTIFICATE_ISSUED' && certificateNumber) return `/certificates/${encodeURIComponent(certificateNumber)}`;
  if (notification.type === 'CERTIFICATE_ISSUED') return '/dashboard/certificates';
  if (notification.type === 'ENROLLMENT_CREATED' && courseId) return `/learn/${encodeURIComponent(courseId)}`;
  if (notification.type === 'ENROLLMENT_CREATED') return '/dashboard/creator-paths';
  if ((notification.type === 'COURSE_COMPLETED' || notification.type === 'LESSON_COMPLETED') && courseId) {
    return `/learn/${encodeURIComponent(courseId)}`;
  }
  if (orderId) return '/dashboard/orders';

  return fallbackRouteByRole(role);
}
