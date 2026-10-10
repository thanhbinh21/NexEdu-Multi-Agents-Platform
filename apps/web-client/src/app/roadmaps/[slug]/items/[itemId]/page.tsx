import type { PublicKnowledgeResourceMapping } from '@lms/types';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getRoadmap, getRoadmapItem } from '@/app/actions/roadmap';
import { PublicPageShell, PublicPageHeader, PublicState } from '@/components/shared/public-page';
import { ItemProgress } from '@/components/roadmap/item-progress';
function creatorResourceHref(resource: PublicKnowledgeResourceMapping, returnTo: string) {
  const query = new URLSearchParams({ resourceVersionId: resource.source.courseVersionId, returnTo });
  if (resource.source.kind === 'RESOURCE') query.set('resourceKey', resource.source.resourceKey);
  return `/courses/${encodeURIComponent(resource.courseSlug)}?${query.toString()}`;
}
export default async function RoadmapItemPage({ params, searchParams }: { params: Promise<{ slug: string; itemId: string }>; searchParams: Promise<{ catalogRevision?: string }> }) {
  const [{ slug, itemId }, query] = await Promise.all([params, searchParams]);
  const roadmap = await getRoadmap(slug, query.catalogRevision ? Number(query.catalogRevision) : undefined);
  if (!roadmap.success || !roadmap.data) return <PublicPageShell><PublicState variant="error" title="Chưa tải được roadmap" description={roadmap.message} /></PublicPageShell>;
  if (!roadmap.data.roadmap.placements.some(p => p.itemId === itemId)) notFound();
  const revision = roadmap.data.catalogRevision;
  const result = await getRoadmapItem(itemId, revision);
  if (!result.success || !result.data) return <PublicPageShell><PublicState variant="error" title="Chưa tải được Item" description={result.message} /></PublicPageShell>;
  const { item, resources, sources, creatorResources, creatorResourcesUnavailable } = result.data;
  const back = `/roadmaps/${slug}?catalogRevision=${revision}`;
  return <PublicPageShell><Link className="text-primary underline" href={back}>Quay lại roadmap</Link><PublicPageHeader title={item.title} description={item.summary} />
    <section className="space-y-5"><h2 className="text-h2">Nội dung cốt lõi</h2><p>{item.content.scope}</p><ul className="list-disc pl-6">{item.content.outcomes.map(o => <li key={o}>{o}</li>)}</ul>
      {item.content.coreIdeas.map(idea => <article key={idea.id} className="space-y-3 border-t pt-5"><h3 className="text-h3">{idea.title}</h3><p className="whitespace-pre-line leading-relaxed">{idea.explanation}</p>{idea.examples.map((e, index) => <div key={index} className="space-y-2"><h4 className="font-semibold">{e.title}</h4>{e.code && <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-sm"><code>{e.code}</code></pre>}<p>{e.explanation}</p></div>)}<p className="text-sm text-muted-foreground">Nguồn: {idea.sourceIds.map(id => sources.find(s => s.id === id)?.title ?? id).join('; ')}</p></article>)}
      {item.content.reviewQuestions.length > 0 && <div className="space-y-3"><h3 className="text-h3">Câu hỏi ôn tập</h3>{item.content.reviewQuestions.map(q => <details key={q.id} className="rounded-lg border p-3"><summary className="cursor-pointer">{q.prompt}</summary><p className="mt-3">{q.answer}</p><p>{q.explanation}</p></details>)}</div>}
    </section>
    <section className="space-y-3"><h2 className="text-h2">Tài nguyên miễn phí</h2><ul className="space-y-3">{resources.filter(r => r.tier === 'FREE').map(r => { const source = r.tier === 'FREE' ? sources.find(s => s.id === r.sourceId) : null; return source && <li key={r.id}><a className="text-primary underline" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a><p className="text-sm">{source.language === 'vi' ? 'Tiếng Việt' : source.language === 'en' ? 'Tiếng Anh' : source.language} · {source.organization}</p><p className="text-sm">{r.supports}</p></li>; })}</ul></section>
    <section className="space-y-3"><h2 className="text-h2">Nội dung bổ sung từ Creator</h2><p className="text-sm text-muted-foreground">Nội dung bổ sung của Creator. Nội dung cốt lõi và tài nguyên miễn phí luôn mở.</p>{creatorResources.length ? <ul className="space-y-3">{creatorResources.map(r => <li key={r.id}><Link className="text-primary underline" href={creatorResourceHref(r, `/roadmaps/${slug}/items/${itemId}?catalogRevision=${revision}`)}>{r.title}</Link><p>{r.context}</p><p className="text-sm">{r.access === 'FREE' ? 'Miễn phí' : 'Cần quyền truy cập khóa học'}</p></li>)}</ul> : <p>Chưa có tài nguyên Creator được duyệt cho Item này.</p>}</section>
    {creatorResourcesUnavailable && <p role="status">Chưa tải được tài nguyên Creator. Bạn vẫn có thể học nội dung cốt lõi và tài nguyên miễn phí; thử tải lại trang để kiểm tra nội dung bổ sung.</p>}
    <ItemProgress roadmapId={roadmap.data.roadmap.id} itemId={itemId} catalogRevision={revision} returnTo={`/roadmaps/${slug}/items/${itemId}?catalogRevision=${revision}`} />
  </PublicPageShell>;
}
