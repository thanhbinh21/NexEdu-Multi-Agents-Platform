'use client';

import { Check, ChevronDown } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

export type SoftSelectOption = {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
};

type SoftSelectProps = {
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  value: string;
  options: SoftSelectOption[];
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
};

type MenuPosition = { top: number; left: number; width: number; maxHeight: number };

export function SoftSelect({
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  value,
  options,
  onValueChange,
  placeholder = 'Chọn một mục',
  disabled = false,
  className,
  size = 'md',
}: SoftSelectProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const listboxId = `${controlId}-options`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const typeaheadRef = useRef('');
  const typeaheadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const isOpen = open && !disabled;

  const selectedIndex = options.findIndex((option) => option.value === value && !option.disabled);
  const selectedOption = options.find((option) => option.value === value);
  const groups = useMemo(() => {
    const result: { label?: string; options: { option: SoftSelectOption; index: number }[] }[] = [];

    options.forEach((option, index) => {
      const label = option.group || undefined;
      let group = result[result.length - 1];
      if (!group || group.label !== label) {
        group = { label, options: [] };
        result.push(group);
      }
      group.options.push({ option, index });
    });

    return result;
  }, [options]);

  const firstEnabledIndex = options.findIndex((option) => !option.disabled);
  const lastEnabledIndex = options.findLastIndex((option) => !option.disabled);

  const openMenu = useCallback((initialIndex = selectedIndex) => {
    if (disabled) return;
    const index = initialIndex >= 0 && !options[initialIndex]?.disabled ? initialIndex : firstEnabledIndex;
    setActiveIndex(index);
    setPosition(null);
    setOpen(true);
  }, [disabled, firstEnabledIndex, options, selectedIndex]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    setPosition(null);
    typeaheadRef.current = '';
  }, []);

  const selectOption = useCallback((option: SoftSelectOption) => {
    if (disabled || option.disabled) return;
    onValueChange(option.value);
    closeMenu();
    triggerRef.current?.focus();
  }, [closeMenu, disabled, onValueChange]);

  const moveActive = useCallback((direction: 1 | -1) => {
    if (!options.length) return;
    let index = activeIndex;
    for (let count = 0; count < options.length; count += 1) {
      index = (index + direction + options.length) % options.length;
      if (!options[index].disabled) {
        setActiveIndex(index);
        return;
      }
    }
  }, [activeIndex, options]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      if (!isOpen) {
        openMenu(selectedIndex >= 0 ? selectedIndex : direction === 1 ? firstEnabledIndex : lastEnabledIndex);
      } else {
        moveActive(direction);
      }
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setActiveIndex(event.key === 'Home' ? firstEnabledIndex : lastEnabledIndex);
      if (!isOpen) {
        setPosition(null);
        setOpen(true);
      }
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!isOpen) {
        openMenu();
      } else if (activeIndex >= 0) {
        selectOption(options[activeIndex]);
      }
      return;
    }

    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      closeMenu();
      return;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typeaheadRef.current += event.key.toLocaleLowerCase();
      if (typeaheadTimeoutRef.current) clearTimeout(typeaheadTimeoutRef.current);
      typeaheadTimeoutRef.current = setTimeout(() => { typeaheadRef.current = ''; }, 700);
      const startIndex = isOpen ? activeIndex : selectedIndex;
      const matches = options.map((option, index) => ({ option, index }))
        .filter(({ option }) => !option.disabled && option.label.toLocaleLowerCase().startsWith(typeaheadRef.current));
      const match = matches.find(({ index }) => index > startIndex) ?? matches[0];
      if (match) {
        event.preventDefault();
        setActiveIndex(match.index);
        if (!isOpen) {
          setPosition(null);
          setOpen(true);
        }
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || listboxRef.current?.contains(target)) return;
      closeMenu();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [closeMenu, isOpen]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    document.getElementById(`${listboxId}-option-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen, listboxId]);

  useEffect(() => () => {
    if (typeaheadTimeoutRef.current) clearTimeout(typeaheadTimeoutRef.current);
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const menu = listboxRef.current;
      if (!trigger || !menu) return;

      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const spaceAbove = rect.top - 8;
      const openAbove = spaceBelow < Math.min(menu.scrollHeight, 240) && spaceAbove > spaceBelow;
      const availableHeight = Math.max(96, openAbove ? spaceAbove : spaceBelow);
      const maxHeight = Math.min(320, availableHeight);
      const width = Math.min(rect.width, window.innerWidth - 16);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      const top = openAbove
        ? Math.max(8, rect.top - Math.min(menu.scrollHeight, maxHeight) - 6)
        : Math.min(rect.bottom + 6, window.innerHeight - maxHeight - 8);

      setPosition({ top, left, width, maxHeight });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  const menu = isOpen && typeof document !== 'undefined' ? createPortal(
    <div
      ref={listboxRef}
      id={listboxId}
      role="listbox"
      aria-labelledby={controlId}
      className="z-[100] overflow-y-auto overscroll-contain rounded-2xl border border-white/85 bg-white/95 p-1.5 text-foreground shadow-lg shadow-blue-950/10 ring-1 ring-blue-950/5 backdrop-blur-xl [scrollbar-width:thin]"
      style={{
        position: 'fixed',
        top: position?.top ?? 0,
        left: position?.left ?? 0,
        width: position?.width ?? 0,
        maxHeight: position?.maxHeight ?? 320,
        visibility: position ? 'visible' : 'hidden',
      }}
    >
      {groups.map((group, groupIndex) => (
        <div
          key={`${group.label ?? 'options'}-${groupIndex}`}
          role="group"
          aria-label={group.label}
          className="grid gap-0.5"
        >
          {group.label && <p aria-hidden="true" className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground first:pt-1">{group.label}</p>}
          {group.options.map(({ option, index }) => (
            <div
              key={option.value}
              id={`${listboxId}-option-${index}`}
              role="option"
              aria-selected={option.value === value}
              aria-disabled={option.disabled || undefined}
              title={option.label}
              onMouseDown={(event) => event.preventDefault()}
              onPointerMove={() => { if (!option.disabled) setActiveIndex(index); }}
              onClick={() => selectOption(option)}
              className={cn(
                'flex min-h-10 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm leading-5 transition-colors duration-150',
                index === activeIndex ? 'bg-primary/[0.08]' : 'hover:bg-primary/[0.06]',
                option.value === value && 'font-semibold text-primary',
                option.disabled && 'cursor-not-allowed opacity-50',
              )}
            >
              <span className="min-w-0 flex-1 whitespace-normal break-words">{option.label}</span>
              {option.value === value && <Check aria-hidden="true" className="size-4 shrink-0" />}
            </div>
          ))}
        </div>
      ))}
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={controlId}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={isOpen && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined}
        disabled={disabled}
        title={selectedOption?.label}
        onClick={() => isOpen ? closeMenu() : openMenu()}
        onKeyDown={handleKeyDown}
        onBlur={closeMenu}
        className={cn(
          'flex w-full items-center justify-between gap-3 border border-white/80 bg-white/75 px-3.5 text-left text-sm font-medium text-foreground shadow-sm shadow-blue-950/[0.03] transition-[background-color,border-color,box-shadow] duration-150 ease-out',
          'hover:border-primary/20 hover:bg-white/90',
          'focus-visible:border-primary/40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/10',
          'disabled:cursor-not-allowed disabled:opacity-50',
          size === 'sm' ? 'h-10 rounded-xl' : 'h-12 rounded-2xl',
          className,
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate', !selectedOption && 'text-muted-foreground')}>
          {selectedOption?.label ?? placeholder}
        </span>
        <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out', isOpen && 'rotate-180')} />
      </button>
      {menu}
    </>
  );
}
