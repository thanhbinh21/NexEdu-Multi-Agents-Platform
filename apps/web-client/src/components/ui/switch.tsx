'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SwitchProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
  description?: React.ReactNode;
}

const Switch = React.forwardRef<HTMLInputElement, SwitchProps>(
  ({ className, label, description, id, disabled, checked, defaultChecked, onChange, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <div className="flex items-center justify-between gap-3">
        {(label || description) && (
          <div className="grid gap-0.5">
            {label && (
              <label htmlFor={inputId} className="cursor-pointer text-sm font-semibold text-foreground">
                {label}
              </label>
            )}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
        )}
        <label className="relative inline-flex cursor-pointer items-center">
          <input
            type="checkbox"
            id={inputId}
            ref={ref}
            disabled={disabled}
            checked={checked}
            defaultChecked={defaultChecked}
            onChange={onChange}
            className="peer sr-only"
            {...props}
          />
          <div
            className={cn(
              'h-6 w-11 rounded-full border border-white/80 bg-slate-200/80 transition-all backdrop-blur-sm',
              'peer-checked:border-primary peer-checked:bg-primary',
              'peer-focus-visible:ring-2 peer-focus-visible:ring-primary/25 peer-focus-visible:ring-offset-1',
              'peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
              'after:absolute after:left-[2px] after:top-[2px] after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-all after:content-[""]',
              'peer-checked:after:translate-x-full',
              className
            )}
          />
        </label>
      </div>
    );
  }
);
Switch.displayName = 'Switch';

export { Switch };
