'use client';

import * as React from 'react';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  indeterminate?: boolean;
}

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, description, id, disabled, checked, defaultChecked, onChange, indeterminate = false, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const inputRef = React.useRef<HTMLInputElement>(null);

    React.useEffect(() => {
      if (inputRef.current) inputRef.current.indeterminate = indeterminate;
    }, [indeterminate]);

    return (
      <div className="flex items-start gap-2.5">
        <div className="relative flex items-center pt-0.5">
          <input
            type="checkbox"
            id={inputId}
            ref={(element) => {
              inputRef.current = element;
              if (typeof ref === 'function') ref(element);
              else if (ref) ref.current = element;
            }}
            disabled={disabled}
            checked={checked}
            defaultChecked={defaultChecked}
            onChange={onChange}
            aria-checked={indeterminate ? 'mixed' : undefined}
            data-state={indeterminate ? 'indeterminate' : undefined}
            className="peer absolute inset-0 z-10 size-5 cursor-pointer opacity-0 disabled:cursor-not-allowed"
            {...props}
          />
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none flex size-5 items-center justify-center rounded-md border border-input bg-background shadow-sm transition-all',
              'peer-focus-visible:ring-2 peer-focus-visible:ring-primary/25 peer-focus-visible:ring-offset-1',
              'peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-checked:[&>svg]:opacity-100',
              'peer-data-[state=indeterminate]:border-primary peer-data-[state=indeterminate]:bg-primary peer-data-[state=indeterminate]:text-primary-foreground',
              'peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
              className
            )}
          >
            <Check className="size-3.5 stroke-[2.5] opacity-0 transition-opacity" />
            <Minus className={cn('absolute size-3.5 stroke-[2.5] opacity-0 transition-opacity', indeterminate && 'opacity-100')} />
          </div>
        </div>
        {(label || description) && (
          <div className="grid gap-0.5 leading-none">
            {label && (
              <label htmlFor={inputId} className="cursor-pointer text-sm font-semibold text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                {label}
              </label>
            )}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
        )}
      </div>
    );
  }
);
Checkbox.displayName = 'Checkbox';

export { Checkbox };
