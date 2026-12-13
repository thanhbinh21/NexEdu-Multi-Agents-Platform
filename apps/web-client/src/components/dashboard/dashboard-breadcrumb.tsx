'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

const ROUTE_LABELS: Record<string, string> = {
  '/dashboard': 'Tổng quan',
  '/dashboard/overview': 'Tổng quan',
  '/my-roadmaps': 'Lộ trình của tôi',
  '/dashboard/roadmaps': 'Khám phá lộ trình',
  '/dashboard/my-roadmaps': 'Lộ trình của tôi',
  '/dashboard/courses': 'Khóa học của tôi',
  '/dashboard/creator-paths': 'Lộ trình đã mở khóa',
  '/dashboard/activity': 'Hoạt động học tập',
  '/dashboard/certificates': 'Chứng chỉ của tôi',
  '/dashboard/qa': 'Hỏi đáp bài học',
  '/dashboard/orders': 'Đơn hàng',
  '/dashboard/support': 'Hỗ trợ nền tảng',
  '/profile': 'Hồ sơ & Cài đặt',
};

export function DashboardBreadcrumb() {
  const pathname = usePathname();

  const isOverview = pathname === '/dashboard' || pathname === '/dashboard/overview';
  const currentLabel = ROUTE_LABELS[pathname] || (
    pathname.startsWith('/dashboard/roadmaps')
      ? 'Khám phá lộ trình'
      : pathname.startsWith('/my-roadmaps') || pathname.startsWith('/dashboard/my-roadmaps')
      ? 'Lộ trình của tôi'
      : pathname.startsWith('/dashboard/creator-paths')
      ? 'Nội dung Creator'
      : pathname.startsWith('/dashboard/qa') || pathname.startsWith('/qa/')
      ? 'Hỏi đáp bài học'
      : pathname.startsWith('/dashboard/support')
      ? 'Hỗ trợ nền tảng'
      : pathname.startsWith('/profile')
      ? 'Hồ sơ & Cài đặt'
      : 'Không gian học tập'
  );

  return (
    <Breadcrumb aria-label="Đường dẫn điều hướng dashboard">
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href="/" className="hover:text-primary transition-colors">
              Trang chủ
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>

        <BreadcrumbSeparator />

        {isOverview ? (
          <BreadcrumbItem>
            <BreadcrumbPage>{currentLabel}</BreadcrumbPage>
          </BreadcrumbItem>
        ) : (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href="/dashboard" className="hover:text-primary transition-colors">
                  Không gian học tập
                </Link>
              </BreadcrumbLink>
            </BreadcrumbItem>

            <BreadcrumbSeparator />

            <BreadcrumbItem>
              <BreadcrumbPage>{currentLabel}</BreadcrumbPage>
            </BreadcrumbItem>
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
