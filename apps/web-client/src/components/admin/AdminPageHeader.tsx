import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/page-header';

export interface AdminPageHeaderProps {
  eyebrow?: ReactNode;
  title: string;
  description: string;
  status?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  status,
  meta,
  actions,
}: AdminPageHeaderProps) {
  return (
    <div className="w-full space-y-2">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        status={status}
        actions={actions}
        variant="workspace"
        className="w-full py-1 md:py-2"
      />
      {meta && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{meta}</div>}
    </div>
  );
}
