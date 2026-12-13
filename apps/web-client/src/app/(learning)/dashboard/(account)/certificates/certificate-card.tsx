import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Award, CalendarDays, UserRound } from 'lucide-react';
import type { MyCertificateSummary } from '@/app/actions/learning';

const statusLabels: Record<MyCertificateSummary['status'], string> = {
  ISSUED: 'Còn hiệu lực',
  REVOKED: 'Đã thu hồi',
  SUPERSEDED: 'Đã thay thế',
};

function issueDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

export function CertificateCard({ certificate }: { certificate: MyCertificateSummary }) {
  const title = certificate.courseTitle || certificate.course?.title || (certificate.certificateType === 'CREATOR_PATH' ? 'Lộ trình học tập' : 'Khóa học');
  const thumbnail = certificate.creatorPathThumbnailUrl || certificate.course?.thumbnail;
  const creator = certificate.authorName || 'Chưa cập nhật';
  const href = `/certificates/${encodeURIComponent(certificate.certificateNumber)}`;

  return (
    <Link
      href={href}
      aria-label={`Xem chứng chỉ ${title}`}
      className="group flex min-w-0 items-center gap-4 rounded-2xl border border-border/70 bg-card p-3 shadow-sm transition-colors hover:border-primary/35 hover:bg-primary/[0.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:p-4"
    >
      <div className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/5 text-primary sm:size-24">
        {thumbnail ? (
          <Image src={thumbnail} alt="" fill unoptimized sizes="96px" className="object-cover" />
        ) : (
          <Award className="size-8" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 text-base font-semibold leading-snug text-foreground">{title}</span>
          <span className={certificate.status === 'ISSUED'
            ? 'rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800'
            : 'rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground'}>
            {statusLabels[certificate.status]}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <UserRound className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Tác giả · {creator}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
            Cấp ngày {issueDate(certificate.issuedAt)}
          </span>
        </div>
      </div>
      <ArrowUpRight className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden="true" />
    </Link>
  );
}
