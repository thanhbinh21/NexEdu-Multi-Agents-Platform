'use client';

import { useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import type { RoadmapDataset } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { searchCareerCatalog, type CareerCatalogSearchResult } from './personal-career-catalog-search';

export function PersonalCareerCatalogPicker({
  dataset,
  disabled,
  onAdd,
}: {
  dataset: RoadmapDataset | null;
  disabled?: boolean;
  onAdd: (result: CareerCatalogSearchResult) => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<CareerCatalogSearchResult | null>(null);
  const results = useMemo(() => dataset ? searchCareerCatalog(dataset, query) : [], [dataset, query]);

  function addSelected() {
    if (!selected || disabled) return;
    onAdd(selected);
    setQuery('');
    setSelected(null);
  }

  return (
    <section aria-labelledby="career-catalog-title" className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3">
        <h3 id="career-catalog-title" className="text-sm font-semibold text-foreground">Thêm kỹ năng từ catalog NexEdu</h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Tìm và chọn một lộ trình kỹ năng hoặc chủ đề đã có. NexEdu sẽ xác định phạm vi được hỗ trợ ở bước xem trước.
        </p>
      </div>
      <label htmlFor="career-catalog-search" className="sr-only">Tìm trong catalog NexEdu</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="career-catalog-search"
            data-testid="career-catalog-search"
            aria-controls="career-catalog-results"
            autoComplete="off"
            maxLength={100}
            value={query}
            disabled={disabled || !dataset}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(null);
            }}
            placeholder="Tìm kỹ năng, ví dụ SQL hoặc Docker"
            className="pl-9"
          />
        </div>
        <Button type="button" disabled={!selected || disabled} onClick={addSelected} className="shrink-0">
          <Plus aria-hidden="true" data-icon="inline-start" /> Thêm vào danh sách
        </Button>
      </div>

      {query.trim().length > 0 && (
        <ul id="career-catalog-results" aria-label="Kết quả catalog NexEdu" className="mt-3 flex flex-col gap-2">
          {results.length ? results.map((result) => {
            const isSelected = selected?.kind === result.kind && selected.id === result.id;
            return (
              <li key={`${result.kind}:${result.id}`}>
                <button
                  type="button"
                  data-testid={`career-catalog-result-${result.id}`}
                  aria-pressed={isSelected}
                  disabled={disabled}
                  onClick={() => setSelected(result)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isSelected ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40 hover:bg-muted/30'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-foreground">{result.label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{result.detail}</span>
                  </span>
                  {isSelected && <Check aria-hidden="true" className="size-4 shrink-0 text-primary" />}
                </button>
              </li>
            );
          }) : (
            <li className="rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
              Không tìm thấy kết quả phù hợp trong catalog NexEdu. Chỉ kỹ năng đã có trong catalog mới được thêm vào danh sách.
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
