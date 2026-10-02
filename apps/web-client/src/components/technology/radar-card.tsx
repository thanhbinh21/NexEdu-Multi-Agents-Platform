import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  Code2,
  Flame,
  Newspaper,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import type { TechnologyOpportunityDto } from '@/app/actions/technology';
import { Button } from '@/components/ui/button';
import { withNestedReturnIntent } from '@/lib/return-intent';

type TechnologyCardProps = { item: TechnologyOpportunityDto; featured?: boolean; returnTo?: string | null };

function detailHref(slug: string, returnTo?: string | null) {
  return withNestedReturnIntent(`/technology/${encodeURIComponent(slug)}`, returnTo);
}

export function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffHours = Math.round((now.getTime() - date.getTime()) / 3_600_000);
  if (diffHours < 1) return 'Vừa xong';
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) return `${diffDays} ngày trước`;
  return date.toLocaleDateString('vi-VN');
}

export function formatCompactNumber(num?: number): string {
  if (!num || num <= 0) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
  return num.toString();
}

export function RadarCard({ item, featured = false, returnTo }: TechnologyCardProps) {
  const itemType = item.itemType || 'ARTICLE';

  switch (itemType) {
    case 'REPOSITORY':
      return <RepositoryCard item={item} featured={featured} returnTo={returnTo} />;
    case 'LIBRARY_RELEASE':
      return <ReleaseCard item={item} featured={featured} returnTo={returnTo} />;
    case 'MODEL_RELEASE':
      return <ModelReleaseCard item={item} featured={featured} returnTo={returnTo} />;
    case 'PAPER':
      return <ResearchCard item={item} featured={featured} returnTo={returnTo} />;
    case 'ARTICLE':
    case 'TOOL':
    default:
      return <GenericArticleCard item={item} featured={featured} returnTo={returnTo} />;
  }
}

// 1. REPOSITORY CARD
function RepositoryCard({ item, featured, returnTo }: TechnologyCardProps) {
  const starsTotal = formatCompactNumber(item.stars);
  const starsDelta = item.starsDelta7d && item.starsDelta7d > 0
    ? `↑ +${formatCompactNumber(item.starsDelta7d)} tuần này`
    : item.starsDelta24h && item.starsDelta24h > 0
      ? `↑ +${formatCompactNumber(item.starsDelta24h)} hôm nay`
      : null;

  const headline = item.displayTitle || item.title;

  return (
    <article
      className={`glass-panel flex h-full flex-col rounded-3xl border-white/70 p-6 shadow-sm transition-all hover:shadow-md ${
        featured ? 'ring-2 ring-primary/20 bg-gradient-to-b from-primary/[0.04] to-transparent' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3 text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-amber-600 dark:text-amber-400">
          <Flame className="size-3.5 fill-amber-500 text-amber-500" /> Trending Repository
        </span>
        <span className="text-muted-foreground">{formatRelativeTime(item.publishedAt)}</span>
      </div>

      <div className="mt-3">
        {/* Primary Semantic Headline */}
        <h3 className="text-base font-bold tracking-tight text-foreground transition-colors hover:text-primary sm:text-lg">
          <Link href={detailHref(item.slug, returnTo)}>
            {headline}
          </Link>
        </h3>

        {/* Repository Metadata line */}
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="font-semibold text-foreground/80">{item.repository || item.vendor}</span>
          <span>·</span>
          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
            <Star className="size-3 fill-amber-500 text-amber-500" />
            ★ {starsTotal}
          </span>
          {starsDelta ? (
            <>
              <span>·</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{starsDelta}</span>
            </>
          ) : null}
          {item.primaryLanguage ? (
            <>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Code2 className="size-3" />
                {item.primaryLanguage}
              </span>
            </>
          ) : null}
        </div>

        <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {item.whatItDoes || item.displaySummary || item.summary}
        </p>
      </div>

      {/* Why Trending Box */}
      {item.whyTrending ? (
        <div className="mt-3.5 rounded-2xl border border-primary/20 bg-primary/5 p-3 text-xs leading-relaxed text-foreground">
          <p className="font-bold text-primary">Vì sao đang hot?</p>
          <p className="mt-0.5 text-muted-foreground">{item.whyTrending}</p>
        </div>
      ) : null}

      {/* Topics */}
      <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
        {item.technologyKeys.slice(0, 3).map((key) => (
          <span
            key={key}
            className="rounded-full border border-border/70 bg-background/50 px-2.5 py-0.5 text-[11px] text-muted-foreground"
          >
            {key}
          </span>
        ))}
      </div>

      {/* CTAs */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/40 pt-4">
        <Button asChild size="sm" variant="default" className="gap-1.5 text-xs">
          <Link href={detailHref(item.slug, returnTo)}>Đọc trong 1 phút</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="gap-1.5 text-xs">
          <a href={item.sourceUrl} target="_blank" rel="noreferrer">
            GitHub
            <ArrowUpRight className="size-3" />
          </a>
        </Button>
      </div>
    </article>
  );
}

// 2. LIBRARY RELEASE CARD
function ReleaseCard({ item, featured, returnTo }: TechnologyCardProps) {
  const isSecurity = item.releaseChannel === 'SECURITY' || item.releaseType === 'SECURITY';
  const isCanary = item.releaseChannel === 'CANARY' || item.releaseType === 'CANARY';
  const isLts = item.releaseChannel === 'LTS';

  const releaseBadge = isSecurity
    ? { label: 'Bảo mật', class: 'bg-red-500/10 text-red-600 dark:text-red-400', icon: AlertTriangle }
    : isCanary
      ? { label: 'Canary / Preview', class: 'bg-purple-500/10 text-purple-600 dark:text-purple-400', icon: Sparkles }
      : isLts
        ? { label: 'LTS Dài hạn', class: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', icon: ShieldCheck }
        : { label: item.releaseChannel || item.releaseType || 'Stable', class: 'bg-blue-500/10 text-blue-600 dark:text-blue-400', icon: ShieldCheck };
  const BadgeIcon = releaseBadge.icon;

  const headline = item.displayTitle || item.title;
  const project = item.repository?.split('/')[1] || item.vendor || 'Dự án';
  const versionCount = item.aggregatedVersions?.length;

  return (
    <article
      className={`glass-panel flex h-full flex-col rounded-3xl border-white/70 p-6 shadow-sm transition-all hover:shadow-md ${
        featured ? 'ring-2 ring-blue-500/20 bg-gradient-to-b from-blue-500/[0.03] to-transparent' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3 text-xs font-semibold">
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${releaseBadge.class}`}>
            <BadgeIcon className="size-3.5" /> {releaseBadge.label}
          </span>
          {versionCount && versionCount > 1 ? (
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground font-semibold">
              {versionCount} cập nhật gộp
            </span>
          ) : null}
        </div>
        <span className="text-muted-foreground">{formatRelativeTime(item.publishedAt)}</span>
      </div>

      <div className="mt-3">
        {/* Semantic Headline */}
        <h3 className="text-base font-bold tracking-tight text-foreground transition-colors hover:text-primary sm:text-lg">
          <Link href={detailHref(item.slug, returnTo)}>
            {headline}
          </Link>
        </h3>

        {/* Metadata subline */}
        <p className="mt-1 text-xs text-muted-foreground font-medium">
          {project} · {item.releaseChannel || item.releaseType || 'Release'} · {formatRelativeTime(item.publishedAt)}
        </p>
      </div>

      {/* Notable Changes bullet points */}
      {item.notableChanges && item.notableChanges.length > 0 ? (
        <div className="mt-3.5 space-y-1.5 rounded-2xl bg-muted/40 p-3 text-xs">
          <p className="font-semibold text-foreground">Điểm đáng chú ý:</p>
          <ul className="space-y-1 text-muted-foreground">
            {item.notableChanges.slice(0, 3).map((change, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="mt-1 size-1 rounded-full bg-primary shrink-0" />
                <span className="line-clamp-1">{change}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Impact */}
      {item.impactSummary ? (
        <div className="mt-3 rounded-2xl bg-primary/5 p-3 text-xs leading-relaxed text-foreground/90">
          <p className="font-semibold text-primary">Tác động:</p>
          <p className="mt-0.5 line-clamp-2 text-muted-foreground">{item.impactSummary}</p>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
        {item.technologyKeys.slice(0, 3).map((key) => (
          <span
            key={key}
            className="rounded-full border border-border/70 bg-background/50 px-2.5 py-0.5 text-[11px] text-muted-foreground"
          >
            {key}
          </span>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/40 pt-4">
        <Button asChild size="sm" variant="default" className="gap-1.5 text-xs">
          <Link href={detailHref(item.slug, returnTo)}>Đọc trong 1 phút</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="gap-1.5 text-xs">
          <a href={item.sourceUrl} target="_blank" rel="noreferrer">
            Release notes
            <ArrowUpRight className="size-3" />
          </a>
        </Button>
      </div>
    </article>
  );
}

// 3. MODEL RELEASE CARD
function ModelReleaseCard({ item, featured, returnTo }: TechnologyCardProps) {
  const headline = item.displayTitle || item.title;

  return (
    <article
      className={`glass-panel flex h-full flex-col rounded-3xl border-white/70 p-6 shadow-sm transition-all hover:shadow-md ${
        featured ? 'ring-2 ring-purple-500/20 bg-gradient-to-b from-purple-500/[0.04] to-transparent' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3 text-xs font-semibold">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/10 px-3 py-1 text-purple-600 dark:text-purple-400">
            <Sparkles className="size-3.5" /> Model AI mới
          </span>
          {item.vendor ? (
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-bold text-foreground">
              {item.vendor}
            </span>
          ) : null}
        </div>
        <span className="text-muted-foreground">{formatRelativeTime(item.publishedAt)}</span>
      </div>

      <div className="mt-3">
        <h3 className="text-base font-bold tracking-tight text-foreground transition-colors hover:text-primary sm:text-lg">
          <Link href={detailHref(item.slug, returnTo)}>
            {headline}
          </Link>
        </h3>
        <p className="mt-1 text-xs text-muted-foreground font-medium">
          {item.vendor || 'AI Provider'} · Model Release · {formatRelativeTime(item.publishedAt)}
        </p>
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {item.whatItDoes || item.displaySummary || item.summary}
        </p>
      </div>

      {/* Capabilities */}
      {item.keyFeatures && item.keyFeatures.length > 0 ? (
        <div className="mt-3 space-y-1.5 rounded-2xl bg-purple-500/5 p-3 text-xs">
          <p className="font-semibold text-purple-700 dark:text-purple-300">Khả năng mới:</p>
          <ul className="space-y-1 text-muted-foreground">
            {item.keyFeatures.slice(0, 2).map((feat, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="mt-1 size-1 rounded-full bg-purple-500 shrink-0" />
                <span className="line-clamp-1">{feat}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Why it matters */}
      {item.impactSummary ? (
        <div className="mt-3 rounded-2xl bg-primary/5 p-3 text-xs leading-relaxed text-foreground/90">
          <p className="font-semibold text-primary">Vì sao quan trọng?</p>
          <p className="mt-0.5 line-clamp-2 text-muted-foreground">{item.impactSummary}</p>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
        {item.technologyKeys.slice(0, 3).map((key) => (
          <span
            key={key}
            className="rounded-full border border-border/70 bg-background/50 px-2.5 py-0.5 text-[11px] text-muted-foreground"
          >
            {key}
          </span>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/40 pt-4">
        <Button asChild size="sm" variant="default" className="gap-1.5 text-xs">
          <Link href={detailHref(item.slug, returnTo)}>Đọc trong 1 phút</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="gap-1.5 text-xs">
          <a href={item.sourceUrl} target="_blank" rel="noreferrer">
            Thông báo gốc
            <ArrowUpRight className="size-3" />
          </a>
        </Button>
      </div>
    </article>
  );
}

// 4. RESEARCH CARD
function ResearchCard({ item, featured, returnTo }: TechnologyCardProps) {
  const headline = item.displayTitle || item.title;

  return (
    <article
      className={`glass-panel flex h-full flex-col rounded-3xl border-white/70 p-6 shadow-sm transition-all hover:shadow-md ${
        featured ? 'ring-2 ring-emerald-500/20 bg-gradient-to-b from-emerald-500/[0.03] to-transparent' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3 text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-emerald-600 dark:text-emerald-400">
          <Newspaper className="size-3.5" /> Nghiên cứu / Paper
        </span>
        <span className="text-muted-foreground">{formatRelativeTime(item.publishedAt)}</span>
      </div>

      <div className="mt-3">
        <h3 className="text-base font-bold tracking-tight text-foreground transition-colors hover:text-primary sm:text-lg">
          <Link href={detailHref(item.slug, returnTo)}>
            {headline}
          </Link>
        </h3>
        <p className="mt-1 text-xs text-muted-foreground font-medium">
          arXiv · Research Paper · {formatRelativeTime(item.publishedAt)}
        </p>
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
      </div>

      {/* Primary Finding */}
      {item.primaryFinding ? (
        <div className="mt-3 rounded-2xl bg-muted/40 p-3 text-xs">
          <p className="font-semibold text-foreground">Kết quả cốt lõi:</p>
          <p className="mt-0.5 line-clamp-2 text-muted-foreground">{item.primaryFinding}</p>
        </div>
      ) : null}

      {/* Why it matters */}
      {item.impactSummary ? (
        <div className="mt-3 rounded-2xl bg-primary/5 p-3 text-xs leading-relaxed text-foreground/90">
          <p className="font-semibold text-primary">Ý nghĩa thực tiễn:</p>
          <p className="mt-0.5 line-clamp-2 text-muted-foreground">{item.impactSummary}</p>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
        {item.technologyKeys.slice(0, 3).map((key) => (
          <span
            key={key}
            className="rounded-full border border-border/70 bg-background/50 px-2.5 py-0.5 text-[11px] text-muted-foreground"
          >
            {key}
          </span>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/40 pt-4">
        <Button asChild size="sm" variant="default" className="gap-1.5 text-xs">
          <Link href={detailHref(item.slug, returnTo)}>Đọc trong 1 phút</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="gap-1.5 text-xs">
          <a href={item.sourceUrl} target="_blank" rel="noreferrer">
            arXiv Paper
            <ArrowUpRight className="size-3" />
          </a>
        </Button>
      </div>
    </article>
  );
}

// 5. GENERIC ARTICLE CARD
function GenericArticleCard({ item, featured, returnTo }: TechnologyCardProps) {
  const headline = item.displayTitle || item.title;

  return (
    <article
      className={`glass-panel flex h-full flex-col rounded-3xl border-white/70 p-6 shadow-sm transition-all hover:shadow-md ${
        featured ? 'ring-2 ring-primary/20' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3 text-xs font-semibold text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-primary">
          <Sparkles className="size-3.5" /> {item.editorialLabel || 'Tech News'}
        </span>
        <span>{formatRelativeTime(item.publishedAt)}</span>
      </div>

      <div className="mt-3">
        <h3 className="text-base font-bold tracking-tight text-foreground transition-colors hover:text-primary sm:text-lg">
          <Link href={detailHref(item.slug, returnTo)}>
            {headline}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
      </div>

      {item.impactSummary ? (
        <div className="mt-3 rounded-2xl bg-primary/5 p-3 text-xs leading-relaxed text-foreground/90">
          <p className="font-semibold text-primary">Vì sao quan trọng?</p>
          <p className="mt-0.5 line-clamp-2 text-muted-foreground">{item.impactSummary}</p>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
        {item.technologyKeys.slice(0, 3).map((key) => (
          <span
            key={key}
            className="rounded-full border border-border/70 bg-background/50 px-2.5 py-0.5 text-[11px] text-muted-foreground"
          >
            {key}
          </span>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/40 pt-4">
        <Button asChild size="sm" variant="default" className="gap-1.5 text-xs">
          <Link href={detailHref(item.slug, returnTo)}>Đọc trong 1 phút</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="gap-1.5 text-xs">
          <a href={item.sourceUrl} target="_blank" rel="noreferrer">
            Nguồn gốc
            <ArrowUpRight className="size-3" />
          </a>
        </Button>
      </div>
    </article>
  );
}
