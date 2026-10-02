import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Flame,
  GitFork,
  Lightbulb,
  MessageSquare,
  Newspaper,
  ShieldAlert,
  Sparkles,
  Star,
} from 'lucide-react';
import type { Metadata } from 'next';
import { getTechnologyOpportunityAction } from '@/app/actions/technology';
import { getPublicGoalLearningPacksAction } from '@/app/actions/learning';
import { MappedLearningBridge } from '@/components/learning/mapped-learning-bridge';
import { flattenPublicLearningUnits } from '@/lib/learning-resource-bridge';
import { PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { normalizeReturnIntent, withNestedReturnIntent } from '@/lib/return-intent';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await getTechnologyOpportunityAction(slug);
  if (!result.success || !result.data) {
    return { title: 'Cập nhật công nghệ | NexEdu' };
  }
  return {
    title: `${result.data.title} | NexEdu Technology Radar`,
    description: result.data.summary.slice(0, 160),
  };
}

function getItemBadge(itemType?: string, contentType?: string) {
  switch (itemType) {
    case 'MODEL_RELEASE':
      return { label: 'Model AI mới', icon: Sparkles };
    case 'LIBRARY_RELEASE':
      return { label: 'Bản phát hành', icon: Sparkles };
    case 'REPOSITORY':
      return { label: 'Open Source Repository', icon: Flame };
    case 'PAPER':
      return { label: 'Nghiên cứu / Paper', icon: Newspaper };
    case 'TOOL':
      return { label: 'Công cụ Developer', icon: Sparkles };
    case 'ARTICLE':
    default:
      return contentType === 'INGESTED'
        ? { label: 'Tech News', icon: Newspaper }
        : { label: 'Learning Opportunity', icon: Lightbulb };
  }
}

export default async function TechnologyDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const requestedReturnTo = (await searchParams).returnTo;
  const returnTo = typeof requestedReturnTo === 'string' ? normalizeReturnIntent(requestedReturnTo) : null;
  const technologyListHref = withNestedReturnIntent('/technology', returnTo);
  const result = await getTechnologyOpportunityAction(slug);

  if (!result.success || !result.data) {
    notFound();
  }

  const item = result.data;
  const packsResult = item.contentType === 'EDITORIAL' ? await getPublicGoalLearningPacksAction() : null;
  const publicUnits = flattenPublicLearningUnits(packsResult?.success ? packsResult.data : null);
  const badge = getItemBadge(item.itemType, item.contentType);
  const BadgeIcon = badge.icon;
  const publishedDate = new Date(item.publishedAt).toLocaleDateString('vi-VN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const hasRepoMetrics = typeof item.stars === 'number' && item.stars > 0;

  return (
    <PublicPageShell mainClassName="max-w-4xl space-y-8 py-10">
      {/* Back button */}
      <div>
        <Button asChild variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground">
          <Link href={returnTo || technologyListHref}>
            <ArrowLeft className="size-4" />
            {returnTo ? 'Quay lại nhu cầu trước' : 'Quay lại Technology Radar'}
          </Link>
        </Button>
      </div>

      {/* Main card */}
      <article className="glass-panel space-y-8 rounded-3xl border-white/70 p-6 md:p-10 shadow-sm">
        {/* Header tags */}
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-semibold text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-primary">
              <BadgeIcon className="size-3.5" />
              {badge.label}
            </span>
            {item.vendor ? (
              <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
                {item.vendor}
              </span>
            ) : null}
            {item.sourceName ? (
              <span className="rounded-full border border-border/70 px-3 py-1">
                Nguồn: {item.sourceName}
              </span>
            ) : null}
          </div>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4" />
            {publishedDate}
          </span>
        </div>

        {/* Title */}
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {item.title}
        </h1>

        {/* Repository Stats if open source */}
        {hasRepoMetrics ? (
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border/60 bg-muted/40 p-4 text-sm font-medium">
            <span className="inline-flex items-center gap-1.5 font-bold text-foreground">
              <Star className="size-4 text-amber-500 fill-amber-500" />
              {(item.stars ?? 0).toLocaleString('vi-VN')} stars
            </span>
            {(item.starsDelta7d ?? 0) > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                +{(item.starsDelta7d ?? 0).toLocaleString('vi-VN')} tuần này
              </span>
            ) : (item.starsDelta24h ?? 0) > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                +{(item.starsDelta24h ?? 0).toLocaleString('vi-VN')} hôm nay
              </span>
            ) : null}
            {(item.forks ?? 0) > 0 ? (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <GitFork className="size-4" />
                {(item.forks ?? 0).toLocaleString('vi-VN')} forks
              </span>
            ) : null}
            {item.primaryLanguage ? (
              <span className="ml-auto rounded-full bg-background px-3 py-0.5 text-xs font-semibold border border-border/70">
                {item.primaryLanguage}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Section: Why Trending */}
        {item.whyTrending ? (
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm leading-relaxed">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <Flame className="size-4 fill-amber-500" />
              Tín hiệu tăng trưởng / Why Trending
            </p>
            <p className="mt-1 text-foreground font-medium">{item.whyTrending}</p>
          </div>
        ) : null}

        {/* Section: TL;DR */}
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 text-sm leading-relaxed">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">TL;DR — Nắm nhanh trong 30 giây</p>
          <p className="mt-2 text-base font-medium text-foreground">
            {item.whatItDoes || item.impactSummary || item.summary.slice(0, 240)}
          </p>
        </div>

        {item.contentType === 'EDITORIAL' && (item.affectedAudience || item.learningNeed) ? (
          <section className="space-y-3 rounded-2xl border border-border/70 bg-background/60 p-5" aria-labelledby="editorial-learning-context-title">
            <h2 id="editorial-learning-context-title" className="text-base font-bold tracking-tight text-foreground">Cập nhật này liên quan đến việc học thế nào?</h2>
            {item.affectedAudience ? <p className="text-sm leading-6 text-muted-foreground"><strong className="text-foreground">Phù hợp với:</strong> {item.affectedAudience}</p> : null}
            {item.learningNeed ? <p className="text-sm leading-6 text-muted-foreground"><strong className="text-foreground">Nhu cầu học tập:</strong> {item.learningNeed}</p> : null}
          </section>
        ) : null}

        {/* Section: Primary Finding (for Papers) */}
        {item.primaryFinding ? (
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 text-sm leading-relaxed">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Kết quả cốt lõi của nghiên cứu
            </p>
            <p className="mt-2 text-foreground font-medium">{item.primaryFinding}</p>
          </div>
        ) : null}

        {/* Section: Notable Changes (for Releases) */}
        {item.notableChanges && item.notableChanges.length > 0 ? (
          <section className="space-y-3 rounded-2xl bg-muted/30 p-5">
            <h2 className="text-base font-bold tracking-tight text-foreground">
              Điểm mới đáng chú ý trong phiên bản {item.releaseType ? `(${item.releaseType})` : ''}
            </h2>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {item.notableChanges.map((change, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 rounded-full bg-primary shrink-0" />
                  <span>{change}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Section: Key Features */}
        {item.keyFeatures && item.keyFeatures.length > 0 ? (
          <section className="space-y-3 rounded-2xl bg-muted/30 p-5">
            <h2 className="text-base font-bold tracking-tight text-foreground">Tính năng & Năng lực nổi bật</h2>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {item.keyFeatures.map((feat, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 rounded-full bg-primary shrink-0" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Section: What's New / Summary */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold tracking-tight text-foreground">Nội dung chi tiết</h2>
          <div className="prose prose-sm max-w-none text-muted-foreground leading-relaxed whitespace-pre-line">
            {item.summary}
          </div>
        </section>

        {/* Section: Use cases & Limitations */}
        {(item.useCases && item.useCases.length > 0) || (item.limitations && item.limitations.length > 0) ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {item.useCases && item.useCases.length > 0 ? (
              <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-4" />
                  Trường hợp ứng dụng
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
                  {item.useCases.map((uc, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1 size-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span>{uc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {item.limitations && item.limitations.length > 0 ? (
              <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  <ShieldAlert className="size-4" />
                  Lưu ý & Giới hạn
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
                  {item.limitations.map((lim, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1 size-1.5 rounded-full bg-amber-500 shrink-0" />
                      <span>{lim}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {item.contentType === 'EDITORIAL' && (item.learningUnitIds.length > 0 || item.conceptKeys.length > 0) ? (
          <MappedLearningBridge
            units={publicUnits}
            targetUnitIds={item.learningUnitIds}
            targetConceptKeys={item.conceptKeys}
            returnTo={`/technology/${encodeURIComponent(item.slug)}`}
            resourceLabel="bản cập nhật công nghệ này"
          />
        ) : null}

        {/* Section: Tags */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-6">
          <span className="text-xs font-semibold text-muted-foreground">Tags:</span>
          {item.technologyKeys.map((key) => (
            <span
              key={key}
              className="rounded-full border border-border/70 bg-muted/40 px-3 py-1 text-xs font-medium text-foreground"
            >
              {key}
            </span>
          ))}
        </div>

        {/* Actions bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-muted/30 p-4">
          <div className="flex flex-wrap items-center gap-2">
            {item.actionUrl ? (
              <Button asChild size="sm" variant="default" className="gap-2">
                <a href={item.actionUrl} target="_blank" rel="noreferrer">
                  {item.actionLabel || 'Mở nguồn chính thức'}
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
            ) : item.sourceUrl ? (
              <Button asChild size="sm" variant="default" className="gap-2">
                <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                  Xem nguồn
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
            ) : null}

            <Button asChild size="sm" variant="outline" className="gap-2">
              <Link href={withNestedReturnIntent(`/community?contextType=NEWS&contextId=${encodeURIComponent(item.id)}`, returnTo)}>
                <MessageSquare className="size-3.5" />
                Thảo luận trên Community
              </Link>
            </Button>
          </div>

          <Button asChild variant="ghost" size="sm">
            <Link href={technologyListHref}>
              <ArrowLeft className="size-3.5" /> Về danh sách
            </Link>
          </Button>
        </div>
      </article>
    </PublicPageShell>
  );
}
