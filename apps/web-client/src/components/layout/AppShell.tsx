'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { SharedNavbar } from '@/components/shared/shared-navbar';
import { SharedFooter } from '@/components/shared/shared-footer';

export interface AppShellProps {
  variant?: 'public' | 'workspace';
  publicPresentation?: 'default' | 'discovery';
  fullBleed?: boolean;
  children?: React.ReactNode;
  sidebar?: React.ReactNode;
  header?: React.ReactNode;
  topHeader?: React.ReactNode;
  breadcrumb?: React.ReactNode;
  pageHeader?: React.ReactNode;
  bottomActions?: React.ReactNode;
  withFooter?: boolean;
  constrainedViewport?: boolean;
  className?: string;
  mainClassName?: string;
}

export function AppShell({
  variant = 'public',
  publicPresentation = 'default',
  fullBleed = false,
  children,
  sidebar,
  header,
  topHeader,
  breadcrumb,
  pageHeader,
  bottomActions,
  withFooter = true,
  constrainedViewport = false,
  className,
  mainClassName,
}: AppShellProps) {
  if (variant === 'workspace') {
    return (
      <div className={cn('workspace-surface flex min-h-screen flex-col text-foreground', className)}>
        {topHeader}
        <div className="flex flex-1">
          {sidebar}
          <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
            {header}
            <main className={cn('learner-workspace-main flex-1 pb-16 pt-14 md:pt-6', mainClassName)}>
              <div className="relative z-10 w-full space-y-5">
                {breadcrumb && <div className="mb-2">{breadcrumb}</div>}
                {pageHeader && <div className="mb-4">{pageHeader}</div>}
                {children}
                {bottomActions && <div className="mt-8 border-t border-slate-200/80 pt-4">{bottomActions}</div>}
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  const effectivePresentation = !constrainedViewport && publicPresentation === 'discovery' ? 'discovery' : 'default';

  return (
    <div
      className={cn(
        'glass-page flex flex-col overflow-x-clip text-foreground',
        constrainedViewport ? 'h-dvh max-h-dvh overflow-hidden' : 'min-h-dvh',
        className,
      )}
    >
      <SharedNavbar presentation={effectivePresentation} />
      <main
        className={cn(
          'relative z-10 mx-auto w-full flex-1',
          constrainedViewport
            ? 'flex min-h-0 max-w-full flex-col overflow-hidden px-2 py-2 sm:px-3 sm:py-3'
            : effectivePresentation === 'discovery'
              ? fullBleed
                ? 'max-w-none'
                : 'max-w-[1400px] px-4 py-6 sm:px-6 md:py-10 lg:px-10'
              : 'max-w-7xl px-4 py-8 md:px-8',
          mainClassName,
        )}
      >
        {breadcrumb && <div className="mb-4">{breadcrumb}</div>}
        {pageHeader && <div className="mb-6">{pageHeader}</div>}
        {children}
        {bottomActions && !constrainedViewport && <div className="mt-8 border-t border-white/50 pt-4">{bottomActions}</div>}
      </main>
      {withFooter && !constrainedViewport ? <SharedFooter presentation={effectivePresentation} /> : null}
    </div>
  );
}
