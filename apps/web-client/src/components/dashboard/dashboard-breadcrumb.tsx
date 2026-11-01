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
  '/dashboard': 'Tổng quan học tập',
  '/dashboard/overview': 'Tổng quan học tập',
  '/dashboard/roadmaps': 'Khám phá lộ trình',
  '/dashboard/my-roadmaps': 'Lộ trình của tôi',
  '/dashboard/creator-paths': 'Lộ trình Creator đã mở khóa',
  '/dashboard/activity': 'Tiến trình & hoạt động',
  '/dashboard/certificates': 'Chứng chỉ của tôi',
  '/dashboard/qa': 'Hỏi đáp học tập',
  '/dashboard/orders': 'Lịch sử đơn hàng',
  '/dashboard/support': 'Hỗ trợ hệ thống',
};

export function DashboardBreadcrumb() {
  const pathname = usePathname();

  const isOverview = pathname === '/dashboard' || pathname === '/dashboard/overview';
  const currentLabel = ROUTE_LABELS[pathname] || (
    pathname.startsWith('/dashboard/roadmaps')
      ? 'Khám phá lộ trình'
      : pathname.startsWith('/dashboard/my-roadmaps')
      ? 'Lộ trình của tôi'
      : pathname.startsWith('/dashboard/creator-paths')
      ? 'Lộ trình Creator đã mở khóa'
      : pathname.startsWith('/dashboard/qa')
      ? 'Hỏi đáp học tập'
      : pathname.startsWith('/dashboard/support')
      ? 'Hỗ trợ hệ thống'
      : 'Dashboard'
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
                  Dashboard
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
