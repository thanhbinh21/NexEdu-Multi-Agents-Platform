'use client';

import { useRouter } from 'next/navigation';
import { Select } from '@/components/ui/select';
import { parseRoadmapSort, ROADMAP_SORT_OPTIONS, type RoadmapSort } from './roadmap-discovery';

export function RoadmapSortSelect({
  value,
  hrefs,
}: {
  value: RoadmapSort;
  hrefs: Record<RoadmapSort, string>;
}) {
  const router = useRouter();

  return (
    <div className="flex flex-col gap-1.5 sm:w-52">
      <label htmlFor="roadmap-sort" className="text-xs font-semibold text-muted-foreground">
        Sắp xếp
      </label>
      <Select
        id="roadmap-sort"
        aria-label="Sắp xếp lộ trình"
        value={value}
        options={[...ROADMAP_SORT_OPTIONS]}
        onChange={(event) => {
          const nextSort = parseRoadmapSort(event.target.value);
          router.push(hrefs[nextSort]);
        }}
        className="h-11 rounded-xl border-border/80 bg-white/95"
      />
    </div>
  );
}
