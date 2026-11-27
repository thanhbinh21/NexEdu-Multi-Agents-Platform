'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export type StatusType =
  | 'ACTIVE'
  | 'PUBLISHED'
  | 'RESOLVED'
  | 'APPROVED'
  | 'PAID'
  | 'BANNED'
  | 'ARCHIVED'
  | 'IGNORED'
  | 'REJECTED'
  | 'SUSPENDED'
  | 'DRAFT'
  | 'PENDING'
  | 'RETRIED'
  | 'IN_PROGRESS'
  | 'OPEN'
  | 'CLOSED'
  | 'COMPLETED'
  | 'REVOKED'
  | 'STUDENT'
  | 'LEARNER'
  | 'CREATOR'
  | 'ADMIN'
  | (string & {});

const statusColorMap: Record<string, string> = {
  ACTIVE: 'bg-emerald-100/90 text-emerald-800 border-emerald-200/80',
  PUBLISHED: 'bg-emerald-100/90 text-emerald-800 border-emerald-200/80',
  RESOLVED: 'bg-emerald-100/90 text-emerald-800 border-emerald-200/80',
  APPROVED: 'bg-emerald-100/90 text-emerald-800 border-emerald-200/80',
  COMPLETED: 'bg-emerald-100/90 text-emerald-800 border-emerald-200/80',
  PAID: 'bg-cyan-100/90 text-cyan-800 border-cyan-200/80',
  BANNED: 'bg-rose-100/90 text-rose-800 border-rose-200/80',
  ARCHIVED: 'bg-slate-100/90 text-slate-700 border-slate-200/80',
  IGNORED: 'bg-slate-100/90 text-slate-700 border-slate-200/80',
  REJECTED: 'bg-rose-100/90 text-rose-800 border-rose-200/80',
  REVOKED: 'bg-rose-100/90 text-rose-800 border-rose-200/80',
  SUSPENDED: 'bg-amber-100/90 text-amber-800 border-amber-200/80',
  DRAFT: 'bg-amber-100/90 text-amber-800 border-amber-200/80',
  PENDING: 'bg-amber-100/90 text-amber-800 border-amber-200/80',
  OPEN: 'bg-amber-100/90 text-amber-800 border-amber-200/80',
  RETRIED: 'bg-blue-100/90 text-blue-800 border-blue-200/80',
  IN_PROGRESS: 'bg-blue-100/90 text-blue-800 border-blue-200/80',
  CLOSED: 'bg-zinc-100/90 text-zinc-700 border-zinc-200/80',
  CREATOR: 'bg-blue-100/90 text-blue-800 border-blue-200/80',
  ADMIN: 'bg-violet-100/90 text-violet-800 border-violet-200/80',
  STUDENT: 'bg-zinc-100/90 text-zinc-700 border-zinc-200/80',
  LEARNER: 'bg-zinc-100/90 text-zinc-700 border-zinc-200/80',
};

const statusLabelMap: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  BANNED: 'Bị cấm',
  SUSPENDED: 'Tạm khóa',
  STUDENT: 'Học viên',
  CREATOR: 'Creator',
  ADMIN: 'Admin',
  LEARNER: 'Học viên',
  DRAFT: 'Bản nháp',
  PUBLISHED: 'Đã xuất bản',
  ARCHIVED: 'Lưu trữ',
  PENDING: 'Chờ xử lý',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  PAID: 'Đã chi trả',
  RETRIED: 'Đã thử lại',
  RESOLVED: 'Đã xử lý',
  IGNORED: 'Bỏ qua',
  OPEN: 'Mới',
  IN_PROGRESS: 'Đang xử lý',
  CLOSED: 'Đã đóng',
  COMPLETED: 'Đã hoàn thành',
  REVOKED: 'Đã thu hồi',
  SUBMITTED: 'Đã nộp',
  CHANGES_REQUESTED: 'Cần chỉnh sửa',
  IN_REVIEW: 'Đang xét duyệt',
  FAILED: 'Thất bại',
  FAILED_AGAIN: 'Thử lại thất bại',
  EXPIRED: 'Hết hạn',
  REFUNDED: 'Đã hoàn tiền',
  RETIRED: 'Ngừng hoạt động',
  WITHDRAWN: 'Đã rút',
  CANCELLED: 'Đã hủy',
  PARTIAL: 'Một phần',
  HIDDEN: 'Đã ẩn',
  VISIBLE: 'Đang hiển thị',
  LOCKED: 'Đã khóa',
  HOLD: 'Tạm giữ',
  HELD: 'Đang tạm giữ',
  AVAILABLE: 'Khả dụng',
  PENDING_APPROVAL: 'Chờ phê duyệt',
  SUPERSEDED: 'Đã thay thế',
  WAITING_ADMIN: 'Chờ quản trị viên',
  FLAGGED: 'Đã gắn cờ',
  UNKNOWN: 'Chưa xác định',
  PASSED: 'Đạt',
  REPLAYED: 'Đã xử lý lại',
  UPLOADED: 'Đã tải lên',
  PROCESSED: 'Đã xử lý',
};

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: StatusType;
  customLabel?: string;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, customLabel, size = 'md', className, ...props }: StatusBadgeProps) {
  const normalized = (status || '').toUpperCase();
  const color = statusColorMap[normalized] || 'bg-zinc-100/90 text-zinc-700 border-zinc-200/80';
  const label = customLabel || statusLabelMap[normalized] || status || '-';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-bold uppercase tracking-wider shadow-xs backdrop-blur-xs',
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]',
        color,
        className
      )}
      {...props}
    >
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {label}
    </span>
  );
}
