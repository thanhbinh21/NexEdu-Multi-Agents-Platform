'use client';

import { useState } from 'react';
import { CalendarDays, Check, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  createAdminTimeFilter,
  createAdminTimeQuickFilter,
  getDefaultAdminTimeFilter,
  MAX_ADMIN_TIME_DATE,
  MIN_ADMIN_TIME_DATE,
  type AdminTimeFilterValue,
  type AdminTimePreset,
  type AdminTimeQuickPreset,
} from '@/lib/admin-time';

export interface AdminTimeFilterProps {
  value: AdminTimeFilterValue;
  onApply: (value: AdminTimeFilterValue) => void;
  onReset: () => void;
  disabled?: boolean;
  compact?: boolean;
}

const PRESET_OPTIONS: Array<{ value: AdminTimePreset; label: string }> = [
  { value: 'day', label: 'Ngày' },
  { value: 'month', label: 'Tháng' },
  { value: 'year', label: 'Năm' },
  { value: 'custom', label: 'Tùy chỉnh' },
];

const QUICK_PRESET_OPTIONS: Array<{ value: AdminTimeQuickPreset; label: string }> = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'last7Days', label: '7 ngày qua' },
  { value: 'thisMonth', label: 'Tháng này' },
  { value: 'thisYear', label: 'Năm nay' },
];

function monthValue(date: string): string {
  return date.slice(0, 7);
}

function yearValue(date: string): string {
  return date.slice(0, 4);
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return candidate.getUTCFullYear() === year
    && candidate.getUTCMonth() + 1 === month
    && candidate.getUTCDate() === day;
}

function isSupportedCustomDate(value: string): boolean {
  return isValidDate(value) && value >= MIN_ADMIN_TIME_DATE && value <= MAX_ADMIN_TIME_DATE;
}

export function AdminTimeFilter({ value, onApply, onReset, disabled = false, compact = false }: AdminTimeFilterProps) {
  const [draft, setDraft] = useState(value);
  const [previousValue, setPreviousValue] = useState(value);
  if (previousValue.preset !== value.preset || previousValue.startDate !== value.startDate || previousValue.endDate !== value.endDate) {
    setPreviousValue(value);
    setDraft(value);
  }

  const rangeIsInvalid = !isSupportedCustomDate(draft.startDate)
      || !isSupportedCustomDate(draft.endDate)
      || draft.startDate > draft.endDate;

  function changePreset(preset: AdminTimePreset) {
    setDraft(preset === 'custom'
      ? createAdminTimeFilter(preset, undefined, draft)
      : createAdminTimeFilter(preset));
  }

  function changeDay(date: string) {
    setDraft(createAdminTimeFilter('day', date, draft));
  }

  function changeMonth(month: string) {
    setDraft(createAdminTimeFilter('month', month, draft));
  }

  function changeYear(year: string) {
    setDraft(createAdminTimeFilter('year', year, draft));
  }

  function reset() {
    setDraft(getDefaultAdminTimeFilter());
    onReset();
  }

  function isQuickPresetSelected(preset: AdminTimeQuickPreset): boolean {
    const quickRange = createAdminTimeQuickFilter(preset);
    return draft.preset === quickRange.preset
      && draft.startDate === quickRange.startDate
      && draft.endDate === quickRange.endDate;
  }

  const actions = <div className="flex flex-wrap items-center justify-end gap-2">
    <Button type="button" variant={compact ? 'outline' : 'ghost'} size={compact ? 'sm' : 'default'} onClick={reset} disabled={disabled}>
      {compact && <RotateCcw aria-hidden="true" className="size-3.5" />} Tháng hiện tại
    </Button>
    <Button type="button" size={compact ? 'sm' : 'default'} onClick={() => onApply(draft)} disabled={disabled || rangeIsInvalid}>
      {compact && <Check aria-hidden="true" className="size-3.5" />} Áp dụng
    </Button>
  </div>;

  return (
    <Card className={compact ? 'min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm' : undefined}>
      <CardHeader className={compact ? 'gap-3 border-b border-border/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:space-y-0' : 'pb-4'}>
        {compact ? <div className="flex flex-wrap items-center gap-2"><CalendarDays aria-hidden="true" className="size-4 text-primary" /><CardTitle className="text-sm font-bold">Lọc theo thời gian</CardTitle><span className="text-xs text-muted-foreground">Giờ Việt Nam (UTC+7)</span></div> : <><CardTitle className="text-base">Lọc theo thời gian</CardTitle><CardDescription>Thời gian được tính theo múi giờ Việt Nam.</CardDescription></>}
        {compact && actions}
      </CardHeader>
      <CardContent className={compact ? 'grid min-w-0 gap-4 p-5 xl:grid-cols-3' : 'space-y-4'}>
        <div className={compact ? 'contents' : 'space-y-3'}>
          <div className={compact ? 'min-w-0 space-y-2' : undefined}>
            {compact && <p className="text-xs font-medium text-muted-foreground">Mốc nhanh</p>}
            <div className="overflow-x-auto pb-1">
            <div className={compact ? 'flex w-max min-w-full items-center gap-1 rounded-xl bg-muted/70 p-1' : 'flex w-max items-center gap-2'}>
              {QUICK_PRESET_OPTIONS.map((option) => {
                const selected = isQuickPresetSelected(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    disabled={disabled}
                    onClick={() => setDraft(createAdminTimeQuickFilter(option.value))}
                    className={`${compact ? 'h-9 flex-1 rounded-lg px-3 text-xs' : 'h-9 rounded-full px-3.5 text-sm'} shrink-0 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'bg-primary text-primary-foreground' : compact ? 'text-muted-foreground hover:bg-primary/10 hover:text-primary' : 'bg-foreground/5 text-foreground/70 hover:bg-foreground/10 hover:text-foreground'}`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            </div>
          </div>

          <fieldset className="min-w-0 space-y-2">
            <legend className={compact ? 'text-xs font-medium text-muted-foreground' : 'text-sm font-medium'}>Khoảng thời gian</legend>
            <div className="overflow-x-auto pb-1">
              <div className={compact ? 'flex w-max min-w-full items-center gap-1 rounded-xl bg-muted/70 p-1' : 'flex w-max items-center gap-2'}>
                {PRESET_OPTIONS.map((option) => {
                  const selected = draft.preset === option.value;
                  return (
                    <label key={option.value} className="relative shrink-0 cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
                      <input
                        type="radio"
                        name="admin-time-preset"
                        value={option.value}
                        checked={selected}
                        disabled={disabled}
                        onChange={() => changePreset(option.value)}
                        className="peer sr-only"
                      />
                      <span className={`${compact ? 'rounded-lg px-3 text-xs' : 'rounded-full px-3.5 text-sm'} inline-flex h-9 items-center font-medium transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${selected ? 'bg-primary text-primary-foreground' : compact ? 'text-muted-foreground hover:bg-primary/10 hover:text-primary' : 'bg-foreground/5 text-foreground/70 hover:bg-foreground/10 hover:text-foreground'}`}>
                        {option.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </fieldset>
        </div>

        {draft.preset === 'day' && (
          <div className={compact ? 'min-w-0 space-y-2' : 'max-w-xs space-y-1.5'}>
            <label htmlFor="admin-time-day" className="text-sm font-medium">Ngày</label>
            <Input
              id="admin-time-day"
              type="date"
              value={draft.startDate}
              onChange={(event) => changeDay(event.target.value)}
              disabled={disabled}
              min={MIN_ADMIN_TIME_DATE}
              max={MAX_ADMIN_TIME_DATE}
              className="h-11 min-w-0 md:h-10"
            />
          </div>
        )}

        {draft.preset === 'month' && (
          <div className={compact ? 'min-w-0 space-y-2' : 'max-w-xs space-y-1.5'}>
            <label htmlFor="admin-time-month" className="text-sm font-medium">Tháng</label>
            <Input
              id="admin-time-month"
              type="month"
              value={monthValue(draft.startDate)}
              onChange={(event) => changeMonth(event.target.value)}
              disabled={disabled}
              min={MIN_ADMIN_TIME_DATE.slice(0, 7)}
              max={MAX_ADMIN_TIME_DATE.slice(0, 7)}
              className="h-11 min-w-0 md:h-10"
            />
          </div>
        )}

        {draft.preset === 'year' && (
          <div className={compact ? 'min-w-0 space-y-2' : 'max-w-xs space-y-1.5'}>
            <label htmlFor="admin-time-year" className="text-sm font-medium">Năm</label>
            <Input
              id="admin-time-year"
              type="number"
              inputMode="numeric"
              min={MIN_ADMIN_TIME_DATE.slice(0, 4)}
              max={MAX_ADMIN_TIME_DATE.slice(0, 4)}
              value={yearValue(draft.startDate)}
              onChange={(event) => changeYear(event.target.value)}
              disabled={disabled}
              className="h-11 min-w-0 md:h-10"
            />
          </div>
        )}

        {draft.preset === 'custom' && (
          <div className={compact ? 'grid min-w-0 gap-3 xl:grid-cols-2' : 'grid gap-3 sm:grid-cols-2'}>
            <div className="space-y-1.5">
              <label htmlFor="admin-time-start" className="text-sm font-medium">Từ ngày</label>
              <Input
                id="admin-time-start"
                type="date"
                value={draft.startDate}
                onChange={(event) => setDraft((current) => ({ ...current, startDate: event.target.value }))}
                disabled={disabled}
                min={MIN_ADMIN_TIME_DATE}
                max={MAX_ADMIN_TIME_DATE}
                aria-invalid={rangeIsInvalid}
                className="h-11 min-w-0 md:h-10"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="admin-time-end" className="text-sm font-medium">Đến ngày</label>
              <Input
                id="admin-time-end"
                type="date"
                value={draft.endDate}
                onChange={(event) => setDraft((current) => ({ ...current, endDate: event.target.value }))}
                disabled={disabled}
                min={MIN_ADMIN_TIME_DATE}
                max={MAX_ADMIN_TIME_DATE}
                aria-invalid={rangeIsInvalid}
                className="h-11 min-w-0 md:h-10"
              />
            </div>
          </div>
        )}

        {rangeIsInvalid && (
          <p className={`text-sm text-destructive ${compact ? 'xl:col-span-3' : ''}`} role="alert">
            Hãy chọn khoảng ngày từ năm 1900 đến 2100, trong đó ngày bắt đầu không muộn hơn ngày kết thúc.
          </p>
        )}

        {!compact && <div className="border-t border-border pt-4">{actions}</div>}
      </CardContent>
    </Card>
  );
}
