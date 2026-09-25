import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/page-header';

export interface AdminPageHeaderProps {
  eyebrow?: ReactNode;
  title: string;
  description: string;
  actions?: ReactNode;
}

export function AdminPageHeader({ eyebrow, title, description, actions }: AdminPageHeaderProps) {
  return (
    <PageHeader
      eyebrow={eyebrow}
      title={title}
      description={description}
      actions={actions}
      variant="workspace"
    />
  );
}
