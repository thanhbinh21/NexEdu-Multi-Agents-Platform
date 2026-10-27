'use client';
import { useEffect, useRef, useState } from 'react';
import type { PersonalRoadmapItemView, PersonalRoadmapView, RoadmapItem } from '@lms/types';
import { Button } from '@/components/ui/button';
import { PersonalRoadmapReview } from './personal-roadmap-review';
import { personalApi } from '../personal-client';
import { invalidatePersonalReviewCache, personalReviewPlacements, personalReviewScope } from './personal-learning';

/** Historical custom plans may reference published Items outside today's visible catalog roadmaps. */
export function PersonalReviewContent({ view, items, actorId, mode, initialNode }: { view: PersonalRoadmapView; items: RoadmapItem[]; actorId: string; mode: 'questions' | 'knowledge'; initialNode?: string }) {
  const [extra, setExtra] = useState<RoadmapItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState(false);
  const [retry, setRetry] = useState(0);
  const [scopeValue, setScopeValue] = useState(initialNode ? `node:${initialNode}` : 'current');
  const cache = useRef(new Map<string, RoadmapItem>());
  const catalogItems = useRef(items);
  useEffect(() => {
    let active = true;
    const invalidated = invalidatePersonalReviewCache(cache.current, items, catalogItems.current !== items);
    catalogItems.current = items;
    if (invalidated) setExtra([...cache.current.values()]);
    const timer = window.setTimeout(async () => {
      setLoading(true); setFailure(false);
      const known = new Set([...items.map(item => item.id), ...cache.current.keys()]);
      const available = new Set(view.resolutions.filter(r => r.state === 'AVAILABLE').map(r => r.itemId));
      const missing = personalReviewPlacements(view, personalReviewScope(scopeValue)).filter(p => p.ref.kind === 'CANONICAL' && available.has(p.ref.itemId) && !known.has(p.ref.itemId));
      let index = 0;
      let failed = false;
      await Promise.all(Array.from({ length: Math.min(4, missing.length) }, async () => {
        while (active && index < missing.length) {
          const placement = missing[index++];
          const result = await personalApi<PersonalRoadmapItemView>(`/api/my-roadmaps/${encodeURIComponent(view.id)}/items/${encodeURIComponent(placement.id)}`, undefined, actorId);
          if (!active) return;
          if (result.success && result.data?.kind === 'CANONICAL') { cache.current.set(result.data.view.item.id, result.data.view.item); setExtra([...cache.current.values()]); }
          else failed = true;
        }
      }));
      if (active) { setFailure(failed); setLoading(false); }
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [actorId, items, retry, view, scopeValue]);
  return <>
    {failure && <p role="status" className="rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950">Một số Item chưa tải được hoặc không còn publish. Bản ôn tập hiện chỉ chứa nội dung khả dụng. <Button size="sm" variant="outline" onClick={() => setRetry(value => value + 1)}>Thử tải lại Item</Button></p>}
    {loading && <p role="status" className="text-sm text-muted-foreground">Đang kiểm tra nội dung Item trong phạm vi đã chọn…</p>}
    <PersonalRoadmapReview view={view} items={[...items, ...extra]} mode={mode} initialNode={initialNode} onScopeChange={setScopeValue} contentLoading={loading} />
  </>;
}
