'use client';

import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { SoftSelect, type SoftSelectOption } from '@/components/ui/soft-select';
import { cn } from '@/lib/utils';

export interface SelectOption {
  label: string;
  value: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options?: SelectOption[];
  error?: boolean;
}

const nativeSelectClassName =
  'w-full appearance-none rounded-xl border border-white/70 bg-white/70 px-3.5 py-2.5 pr-10 text-sm font-medium text-foreground backdrop-blur-sm transition-all focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50';

function getOptionText(children: React.ReactNode): string {
  return React.Children.toArray(children)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') return String(child);
      if (React.isValidElement<{ children?: React.ReactNode }>(child)) return getOptionText(child.props.children);
      return '';
    })
    .join('');
}

function getChildOptions(children: React.ReactNode): SoftSelectOption[] {
  const result: SoftSelectOption[] = [];

  const visit = (nodes: React.ReactNode, group?: string, groupDisabled = false) => {
    React.Children.forEach(nodes, (node) => {
      if (!React.isValidElement<{ children?: React.ReactNode; disabled?: boolean; label?: string; value?: string | number }>(node)) {
        return;
      }

      if (node.type === React.Fragment) {
        visit(node.props.children, group, groupDisabled);
        return;
      }

      if (node.type === 'optgroup') {
        visit(
          node.props.children,
          node.props.label ?? group,
          groupDisabled || Boolean(node.props.disabled),
        );
        return;
      }

      if (node.type !== 'option') return;

      const text = getOptionText(node.props.children);
      const value = node.props.value == null ? text : String(node.props.value);
      result.push({
        value,
        label: node.props.label ?? (text || value),
        group,
        disabled: groupDisabled || Boolean(node.props.disabled),
      });
    });
  };

  visit(children);
  return result;
}

function toSelectValue(value: string | number | readonly string[] | undefined): string {
  if (value == null) return '';
  return Array.isArray(value) ? value.map(String).join(',') : String(value);
}

function isInvalidAriaValue(value: React.AriaAttributes['aria-invalid']): boolean {
  return value === true || (typeof value === 'string' && value !== 'false');
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      children,
      options,
      error,
      disabled,
      id,
      value,
      defaultValue,
      multiple,
      size,
      required,
      autoFocus,
      tabIndex,
      title,
      style,
      onChange,
      onInput,
      onFocus,
      onBlur,
      onInvalid,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      'aria-invalid': ariaInvalid,
      ...nativeProps
    },
    forwardedRef,
  ) => {
    const nativeSelectRef = React.useRef<HTMLSelectElement | null>(null);
    const controlHostRef = React.useRef<HTMLDivElement | null>(null);
    const appliedTriggerAttributesRef = React.useRef<Set<string>>(new Set());
    const appliedTriggerStyleRef = React.useRef<string[]>([]);
    const hasAutoFocusedRef = React.useRef(false);
    const [uncontrolledValue, setUncontrolledValue] = React.useState(() =>
      toSelectValue(defaultValue as string | number | readonly string[] | undefined),
    );
    const [nativeInvalid, setNativeInvalid] = React.useState(false);

    const isControlled = value !== undefined;
    const isNativeListbox = Boolean(
      multiple || (typeof size === 'number' && size > 1) || Array.isArray(value) || Array.isArray(defaultValue),
    );
    const softOptions = React.useMemo(
      () => options?.map((option) => ({ ...option })) ?? getChildOptions(children),
      [children, options],
    );
    const selectedValue = isControlled ? toSelectValue(value) : uncontrolledValue;
    const effectiveAriaInvalid = error || nativeInvalid ? true : ariaInvalid;
    const hasError = Boolean(error || nativeInvalid || isInvalidAriaValue(effectiveAriaInvalid));

    const setNativeSelectRef = React.useCallback((node: HTMLSelectElement | null) => {
      nativeSelectRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    }, [forwardedRef]);

    const getTrigger = React.useCallback(
      () => controlHostRef.current?.querySelector<HTMLButtonElement>('button[role="combobox"]') ?? null,
      [],
    );

    React.useLayoutEffect(() => {
      if (isControlled || isNativeListbox) return;
      setUncontrolledValue(nativeSelectRef.current?.value ?? '');
    }, [children, defaultValue, isControlled, isNativeListbox, softOptions]);

    React.useEffect(() => {
      if (isControlled || isNativeListbox) return;
      const select = nativeSelectRef.current;
      const form = select?.form;
      if (!form || typeof window === 'undefined') return;

      const synchronizeReset = () => {
        window.setTimeout(() => setUncontrolledValue(select.value), 0);
      };

      form.addEventListener('reset', synchronizeReset);
      return () => form.removeEventListener('reset', synchronizeReset);
    }, [isControlled, isNativeListbox, nativeProps.form]);

    const triggerAttributes = React.useMemo(() => {
      const attributes: Record<string, unknown> = {};
      for (const [name, attributeValue] of Object.entries(nativeProps)) {
        if (!(name.startsWith('aria-') || name.startsWith('data-'))) continue;
        if (name === 'aria-haspopup' || name === 'aria-expanded' || name === 'aria-controls' || name === 'aria-activedescendant') continue;
        attributes[name] = attributeValue;
      }

      if (required) attributes['aria-required'] = true;
      if (effectiveAriaInvalid !== undefined) attributes['aria-invalid'] = effectiveAriaInvalid;
      return attributes;
    }, [effectiveAriaInvalid, nativeProps, required]);

    React.useLayoutEffect(() => {
      const trigger = getTrigger();
      if (!trigger) return;

      const nextAttributeNames = new Set(Object.keys(triggerAttributes));
      for (const previousName of appliedTriggerAttributesRef.current) {
        if (!nextAttributeNames.has(previousName)) trigger.removeAttribute(previousName);
      }
      for (const [name, attributeValue] of Object.entries(triggerAttributes)) {
        if (attributeValue == null) trigger.removeAttribute(name);
        else trigger.setAttribute(name, String(attributeValue));
      }
      appliedTriggerAttributesRef.current = nextAttributeNames;

      const nextStyleKeys = Object.keys(style ?? {});
      for (const previousKey of appliedTriggerStyleRef.current) {
        if (nextStyleKeys.includes(previousKey)) continue;
        const cssProperty = previousKey.startsWith('--')
          ? previousKey
          : previousKey.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`);
        trigger.style.removeProperty(cssProperty);
      }
      if (style) Object.assign(trigger.style, style);
      appliedTriggerStyleRef.current = nextStyleKeys;

      if (tabIndex === undefined) trigger.removeAttribute('tabindex');
      else trigger.tabIndex = tabIndex;
      if (title !== undefined) trigger.title = title ?? '';

      if (autoFocus && !hasAutoFocusedRef.current) {
        hasAutoFocusedRef.current = true;
        trigger.focus();
      }
    }, [autoFocus, getTrigger, style, tabIndex, title, triggerAttributes]);

    const handleNativeChange: React.ChangeEventHandler<HTMLSelectElement> = (event) => {
      if (!isControlled) setUncontrolledValue(event.currentTarget.value);
      setNativeInvalid(!event.currentTarget.validity.valid);
      onChange?.(event);
    };

    const handleNativeInvalid: React.FormEventHandler<HTMLSelectElement> = (event) => {
      setNativeInvalid(true);
      onInvalid?.(event);
      if (isNativeListbox || typeof window === 'undefined') return;
      window.requestAnimationFrame(() => getTrigger()?.focus());
    };

    const handleTriggerFocusCapture: React.FocusEventHandler<HTMLDivElement> = (event) => {
      if ((event.target as EventTarget) !== getTrigger() || !onFocus || typeof FocusEvent === 'undefined') return;
      nativeSelectRef.current?.dispatchEvent(
        new FocusEvent('focusin', { bubbles: true, relatedTarget: event.relatedTarget }),
      );
    };

    const handleTriggerBlurCapture: React.FocusEventHandler<HTMLDivElement> = (event) => {
      if ((event.target as EventTarget) !== getTrigger() || !onBlur || typeof FocusEvent === 'undefined') return;
      nativeSelectRef.current?.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: event.relatedTarget }),
      );
    };

    const handleValueChange = (nextValue: string) => {
      const select = nativeSelectRef.current;
      if (!select || disabled || select.value === nextValue) return;

      const nativeValueSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      if (nativeValueSetter) nativeValueSetter.call(select, nextValue);
      else select.value = nextValue;

      if (!isControlled) setUncontrolledValue(select.value);
      setNativeInvalid(!select.validity.valid);
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };

    const nativeOptions = options
      ? options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled} className="bg-white text-foreground">
            {option.label}
          </option>
        ))
      : children;

    const nativeSelect = (
      <select
        {...nativeProps}
        ref={setNativeSelectRef}
        id={isNativeListbox ? id : undefined}
        disabled={disabled}
        multiple={multiple}
        size={size}
        required={required}
        value={value}
        defaultValue={defaultValue}
        autoFocus={isNativeListbox ? autoFocus : undefined}
        tabIndex={isNativeListbox ? tabIndex : -1}
        title={title}
        style={isNativeListbox ? style : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-invalid={effectiveAriaInvalid}
        aria-hidden={isNativeListbox ? undefined : true}
        onChange={handleNativeChange}
        onInput={onInput}
        onFocus={onFocus}
        onBlur={onBlur}
        onInvalid={handleNativeInvalid}
        className={
          isNativeListbox
            ? cn(nativeSelectClassName, hasError && 'border-destructive/60 focus-visible:ring-destructive/20', className)
            : 'pointer-events-none absolute inset-0 z-0 h-full w-full opacity-0'
        }
      >
        {nativeOptions}
      </select>
    );

    if (isNativeListbox) {
      return (
        <div className="relative inline-block w-full">
          {nativeSelect}
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
            <ChevronDown className="size-4" />
          </span>
        </div>
      );
    }

    return (
      <div
        ref={controlHostRef}
        className="relative inline-block w-full"
        onFocusCapture={handleTriggerFocusCapture}
        onBlurCapture={handleTriggerBlurCapture}
      >
        <SoftSelect
          id={id}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          value={selectedValue}
          options={softOptions}
          onValueChange={handleValueChange}
          disabled={disabled}
          className={cn(className, hasError && 'border-destructive/60 focus-visible:ring-destructive/20')}
          size="sm"
        />
        {nativeSelect}
      </div>
    );
  },
);

Select.displayName = 'Select';

export { Select };
