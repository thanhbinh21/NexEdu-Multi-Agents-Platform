import Link from 'next/link';
import { BookOpen, Search } from 'lucide-react';
import { getPublicKnowledgeGraph } from '@/app/actions/knowledge/knowledge-foundation';
import { KNOWLEDGE_KIND_LABELS } from '@/components/knowledge/knowledge-labels';
import { KnowledgeNodeCard } from '@/components/knowledge/KnowledgeNodeCard';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';

const kinds = ['ROLE', 'SKILL', 'MODULE', 'UNIT'] as const;

export default async function KnowledgeCatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const kind = typeof params.kind === 'string' ? params.kind : undefined;
  const technology = typeof params.technology === 'string' ? params.technology : undefined;
  const language = typeof params.language === 'string' ? params.language : undefined;
  const q = typeof params.q === 'string' ? params.q : undefined;
  const [result, optionsResult] = await Promise.all([getPublicKnowledgeGraph({ kind, technology, language, q }), getPublicKnowledgeGraph()]);
  const nodes = result.success && result.data ? result.data.nodes : [];
  const optionNodes = optionsResult.success && optionsResult.data ? optionsResult.data.nodes : [];
  const technologies = [...new Set(optionNodes.flatMap(node => node.technologies))].sort();
  const languages = [...new Set(optionNodes.map(node => node.language))].sort();

  return <PublicPageShell mainClassName="space-y-7 py-8 md:py-10">
    <PublicPageHeader eyebrow="Kiến thức chuẩn NexEdu" title="Khám phá nền tảng kiến thức" description="Học phần cốt lõi miễn phí, có thể ôn tập độc lập và được tái sử dụng giữa nhiều vai trò, kỹ năng và lộ trình." />
    <form action="/knowledge" className="grid gap-3 rounded-xl border bg-white/70 p-4 md:grid-cols-[minmax(12rem,1fr)_10rem_11rem_9rem_auto] md:items-end">
      <label className="space-y-1.5 text-sm font-medium">Tìm kiến thức
        <span className="relative block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input name="q" defaultValue={q} placeholder="Vai trò, kỹ năng, chủ đề..." className="h-10 w-full rounded-lg border bg-background pl-9 pr-3" /></span>
      </label>
      <label className="space-y-1.5 text-sm font-medium">Cấp kiến thức<select name="kind" defaultValue={kind ?? ''} className="h-10 w-full rounded-lg border bg-background px-3"><option value="">Tất cả cấp</option>{kinds.map(value => <option key={value} value={value}>{KNOWLEDGE_KIND_LABELS[value]}</option>)}</select></label>
      <label className="space-y-1.5 text-sm font-medium">Công nghệ<select name="technology" defaultValue={technology ?? ''} className="h-10 w-full rounded-lg border bg-background px-3"><option value="">Tất cả công nghệ</option>{technologies.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="space-y-1.5 text-sm font-medium">Ngôn ngữ<select name="language" defaultValue={language ?? ''} className="h-10 w-full rounded-lg border bg-background px-3"><option value="">Tất cả</option>{languages.map(value => <option key={value}>{value}</option>)}</select></label>
      <Button type="submit">Tìm kiếm</Button>
    </form>
    <nav aria-label="Duyệt theo cấp" className="flex flex-wrap gap-2">{kinds.map(value => <Link key={value} href={`/knowledge?kind=${value}`} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${kind === value ? 'border-primary bg-primary/5 text-primary' : 'text-muted-foreground hover:text-foreground'}`}>{KNOWLEDGE_KIND_LABELS[value]}</Link>)}<Link href="/knowledge" className="rounded-full border px-3 py-1.5 text-sm font-medium text-muted-foreground">Xóa bộ lọc</Link></nav>
    {!result.success ? <section role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5"><h2 className="font-semibold">Chưa tải được danh mục kiến thức</h2><p className="mt-1 text-sm text-muted-foreground">{result.message}</p></section> : nodes.length ? <><p className="text-sm text-muted-foreground">{nodes.length} mục kiến thức · Bản đồ {result.data?.graphRevision ?? 0}</p><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{nodes.map(node => <KnowledgeNodeCard key={node.id} node={node} />)}</div></> : <div className="rounded-xl border border-dashed p-10 text-center"><BookOpen className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-3 font-semibold">Chưa có mục khớp với bộ lọc</h2><p className="mt-1 text-sm text-muted-foreground">Thử từ khóa hoặc bộ lọc khác.</p></div>}
  </PublicPageShell>;
}
