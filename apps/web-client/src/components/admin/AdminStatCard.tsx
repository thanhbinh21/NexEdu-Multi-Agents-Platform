import type { ReactNode } from 'react';
import { MetricCard } from '@/components/ui/metric-card';

export interface AdminStatCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'default' | 'warning' | 'danger' | 'success';
}

export function AdminStatCard({ label, value, hint, icon, tone = 'default' }: AdminStatCardProps) {
  return (
    <MetricCard
      label={label}
      value={value}
      hint={hint}
      icon={icon}
      tone={tone}
    />
  );
}
