import * as React from 'react';
import { cn } from '@/lib/utils';

export interface FormFieldProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  htmlFor?: string;
}

export function FormField({
  label,
  description,
  error,
  required,
  htmlFor,
  children,
  className,
  ...props
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)} {...props}>
      {label && (
        <label htmlFor={htmlFor} className="block text-sm font-semibold text-foreground">
          {label}
          {required && <span className="ml-1 text-destructive">*</span>}
        </label>
      )}
      {children}
      {description && !error && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}
      {error && (
        <p className="text-xs font-medium text-destructive">{error}</p>
      )}
    </div>
  );
}

export interface FormSectionProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}

export function FormSection({
  title,
  description,
  actions,
  children,
  className,
  ...props
}: FormSectionProps) {
  return (
    <section className={cn('glass-panel rounded-2xl border-white/70 p-6 md:p-8 space-y-6', className)} {...props}>
      {(title || description || actions) && (
        <div className="flex flex-col gap-2 border-b border-white/50 pb-5 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1">
            {title && <h3 className="text-lg font-bold text-foreground">{title}</h3>}
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export interface FormActionsProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: 'left' | 'right' | 'between';
}

export function FormActions({ align = 'right', children, className, ...props }: FormActionsProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 pt-4 border-t border-white/40',
        align === 'right' && 'justify-end',
        align === 'left' && 'justify-start',
        align === 'between' && 'justify-between',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
