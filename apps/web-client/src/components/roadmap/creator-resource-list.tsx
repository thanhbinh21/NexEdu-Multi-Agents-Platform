'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  BookmarkCheck,
  Layers,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { getCreatorResourceCardsAction } from '@/app/actions/creator-course';
import { useAppSelector } from '@/lib/redux/hooks';
import { Button } from '@/components/ui/button';
import type {
  RoadmapResource,
  RoadmapSource,
  RoadmapItemResourceMapping,
} from '@lms/types';

export interface ReturnContext {
  roadmapId?: string;
  itemId?: string;
  planId?: string;
  placementId?: string;
}

export interface CreatorResourceListProps {
  resources: (RoadmapResource & { courseSlug?: string })[];
  mappings: RoadmapItemResourceMapping[];
  sources: RoadmapSource[];
  outcomes?: Array<{ id: string; description: string }>;
  returnContext?: ReturnContext;
  isPersonalReader?: boolean;
  savedSelectionIds?: string[];
  onToggleSaveSelection?: (resourceId: string) => Promise<void> | void;
  savingSelectionId?: string | null;
}

export function CreatorResourceList({
  resources,
  mappings,
  sources,
  outcomes = [],
  returnContext,
  isPersonalReader,
  savedSelectionIds = [],
  onToggleSaveSelection,
  savingSelectionId,
}: CreatorResourceListProps) {
  const actorId = useAppSelector(state => state.auth.user?.id);
  const [cards, setCards] = useState<Awaited<ReturnType<typeof getCreatorResourceCardsAction>>>([]);
  const [retry, setRetry] = useState(0);
  const resourceKey = resources.filter(resource => resource.origin === 'CREATOR').map(resource => resource.id).join('\n');
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setCards([]);
      if (resourceKey) void getCreatorResourceCardsAction(resourceKey.split('\n')).then(result => { if (active) setCards(result); }).catch(() => { if (active) setCards([]); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [resourceKey, actorId, retry]);
  // Filter creator resources (origin === 'CREATOR' or has courseSlug)
  const creatorResources = resources.filter(
    (r) => r.origin === 'CREATOR' || Boolean(r.courseSlug),
  );

  if (creatorResources.length === 0) {
    return null;
  }

  const buildReturnUrl = (context?: ReturnContext): string | undefined => {
    if (!context) return undefined;
    if (context.planId && context.placementId) {
      return `/my-roadmaps/${encodeURIComponent(context.planId)}/items/${encodeURIComponent(context.placementId)}`;
    }
    if (context.roadmapId && context.itemId) {
      return `/roadmaps/${encodeURIComponent(context.roadmapId)}?item=${encodeURIComponent(context.itemId)}`;
    }
    if (context.roadmapId) {
      return `/roadmaps/${encodeURIComponent(context.roadmapId)}`;
    }
    return undefined;
  };

  const returnUrl = buildReturnUrl(returnContext);

  const renderResourceCard = (resource: RoadmapResource & { courseSlug?: string }) => {
    const mapping = mappings.find((m) => m.resourceId === resource.id);
    const source = sources.find((s) => s.id === resource.sourceId);
    const isSaved = savedSelectionIds.includes(resource.id);
    const isSaving = savingSelectionId === resource.id;

    const card = cards.find(value => value.id === resource.id);
    const decision = card?.access;
    const resolved = decision?.href;
    const targetUrl = resolved && returnUrl ? `${resolved}${resolved.includes('?') ? '&' : '?'}returnTo=${encodeURIComponent(returnUrl)}` : resolved;
    const labels: Record<string, string> = { READ_FREE: 'Đọc miễn phí', OPEN: 'Mở tài nguyên', OPEN_PINNED_VERSION: 'Mở phiên bản đã sở hữu', PURCHASE: 'Xem giá và mua', LOGIN: 'Đăng nhập để lưu hoặc mua', ENROLL_FREE: 'Đăng ký miễn phí', CONTACT_SUPPORT: 'Liên hệ hỗ trợ', RETRY: 'Thử lại', NONE: 'Không khả dụng' };
    const ctaLabel = decision ? labels[decision.action] || 'Xem chi tiết' : 'Đang kiểm tra quyền truy cập';
    return (
      <div
        key={resource.id}
        className="flex flex-col justify-between gap-3 rounded-xl border border-border/80 bg-card p-4 transition-all hover:border-primary/40 hover:shadow-xs"
      >
        <div className="space-y-2">
          {/* Header & Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="border-primary/40 text-primary text-[10px] font-bold">
                Creator
              </Badge>
              <Badge
                variant="secondary"
                className={
                  resource.access === 'FREE'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 text-[10px] font-semibold'
                    : 'bg-amber-50 text-amber-800 border-amber-200 text-[10px] font-semibold'
                }
              >
                {resource.access === 'FREE' ? 'Miễn phí' : 'Premium'}
              </Badge>
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                {resource.kind}
              </Badge>
              {resource.language && (
                <Badge variant="outline" className="text-[10px] text-muted-foreground">
                  {resource.language}
                </Badge>
              )}
            </div>

            {/* Save to My Roadmap button if in personal reader */}
            {isPersonalReader && onToggleSaveSelection && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 px-2 text-xs text-muted-foreground hover:text-primary"
                disabled={isSaving}
                onClick={() => onToggleSaveSelection(resource.id)}
                title={isSaved ? 'Đã lưu vào mục này' : 'Lưu tài nguyên vào mục này'}
              >
                {isSaved ? (
                  <>
                    <BookmarkCheck className="mr-1 size-3.5 text-emerald-600" />
                    <span className="font-semibold text-emerald-700">Đã lưu</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="mr-1 size-3.5" />
                    Lưu vào mục này
                  </>
                )}
              </Button>
            )}
          </div>

          {/* Title */}
          <h4 className="font-bold text-sm text-foreground">{resource.title}</h4>

          {/* Meta details */}
          <p className="text-xs text-muted-foreground">
            {source ? `${source.publisher} · ` : ''}
            {resource.level}
            {card?.resource?.accessTier === 'PREMIUM' && (
              <span className="ml-2 font-semibold text-foreground">
                · {card.resource.priceVnd.toLocaleString('vi-VN')} ₫
              </span>
            )}
          </p>

          {/* Mapping & Supported Outcomes */}
          {mapping && (
            <div className="rounded-lg bg-muted/30 p-2.5 text-xs text-foreground/90 border border-border/40">
              <p className="font-medium">{mapping.supports}</p>
              {mapping.outcomeIds && mapping.outcomeIds.length > 0 && (
                <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[11px] text-muted-foreground">
                  {outcomes
                    .filter((o) => mapping.outcomeIds.includes(o.id))
                    .map((o) => (
                      <li key={o.id}>{o.description}</li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Action Button */}
        <div className="pt-2">
          {targetUrl ? <Button asChild variant={resource.access === 'FREE' ? 'default' : 'outline'} className="min-h-11"><Link href={targetUrl}>{ctaLabel}</Link></Button> : <div className="flex flex-col gap-2"><p role="status" className="text-xs text-muted-foreground">{card?.message || (decision ? ctaLabel : 'Chưa kiểm chứng được quyền truy cập.')}</p><Button type="button" variant="outline" onClick={() => setRetry(value => value + 1)}>Thử lại</Button></div>}

        </div>
      </div>
    );
  };

  return (
    <section className="flex flex-col gap-5 border-t border-border/70 pt-8" aria-label="Tài nguyên bổ sung từ Creator">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-foreground font-bold">
          <Layers className="size-5 text-primary shrink-0" aria-hidden="true" />
          <h2 className="text-h2 font-bold tracking-tight">Tài nguyên bổ sung từ Creator</h2>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Nội dung mở rộng do Creator đóng góp độc lập. Toàn bộ kiến thức cốt lõi bên trên luôn miễn phí và không bắt buộc mua.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {creatorResources.map(renderResourceCard)}
      </div>
    </section>
  );
}
