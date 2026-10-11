import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { getPublicKnowledgeGraph, getPublicKnowledgeNode } from '@/app/actions/knowledge-foundation';
import { getPublicKnowledgeResources } from '@/app/actions/knowledge-resource-mapping';
import { getPublicGoalLearningPacksAction } from '@/app/actions/learning';
import { KnowledgeReviewQuestion } from '@/components/knowledge/KnowledgeReviewQuestion';
import { KnowledgeReferences } from '@/components/knowledge/KnowledgeReferences';
import { StartKnowledgeLearningAction } from '@/components/knowledge-learning/StartKnowledgeLearningAction';
import { KNOWLEDGE_KIND_LABELS } from '@/components/knowledge/knowledge-labels';
import { canonicalCreatorSupplements } from '../creator-supplement-presentation';
import { knowledgeResourceCoverageLabel, mappedKnowledgeResourceHref } from '../knowledge-resource-presentation';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';
import { Badge } from '@/components/ui/badge';
import { normalizeReturnIntent } from '@/lib/return-intent';

export default async function KnowledgeNodePage({ params, searchParams }: { params: Promise<{ nodeId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ nodeId }, query] = await Promise.all([params, searchParams]);
  const returnTo = normalizeReturnIntent(typeof query.returnTo === 'string' ? query.returnTo : null);
  const [result, graphResult, resourcesResult, packsResult] = await Promise.all([
    getPublicKnowledgeNode(nodeId),
    getPublicKnowledgeGraph(),
    getPublicKnowledgeResources(nodeId),
    getPublicGoalLearningPacksAction(),
  ]);
  if (!result.success || !result.data) {
    if (result.code === 404) notFound();
    return <PublicPageShell mainClassName="py-10"><div role="alert" className="rounded-xl border border-destructive/30 p-5"><h1 className="font-semibold">Không tải được nội dung</h1><p className="mt-1 text-sm text-muted-foreground">{result.message}</p><Link className="mt-3 inline-block text-sm font-semibold text-primary" href="/knowledge">Quay lại danh mục</Link></div></PublicPageShell>;
  }
  const node = result.data;
  const content = node.content;
  const allNodes = graphResult.success && graphResult.data ? graphResult.data.nodes : [];
  const graphEdges = graphResult.success && graphResult.data ? graphResult.data.relationships : node.relationships;
  const linkedEdges = graphEdges.filter(edge => edge.sourceId === node.id || edge.targetId === node.id);
  const nodeTitles = new Map(allNodes.map(item => [item.id, item.title]));
  const links = linkedEdges.map(edge => ({ edge, relatedId: edge.sourceId === node.id ? edge.targetId : edge.sourceId }));
  const supplements = canonicalCreatorSupplements(node.id, packsResult.success ? packsResult.data ?? [] : []);
  return <PublicPageShell mainClassName="space-y-8 py-8 md:py-10">
    <Link href={returnTo ?? '/knowledge'} className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />{returnTo?.startsWith('/search') ? 'Quay lại kết quả tìm kiếm' : returnTo ? 'Quay lại' : 'Danh mục kiến thức'}</Link>
    <PublicPageHeader eyebrow={KNOWLEDGE_KIND_LABELS[node.kind]} title={node.title} description={node.summary} actions={<StartKnowledgeLearningAction nodeId={node.id} />} />
    <div className="flex flex-wrap gap-2">{node.domains.map(item => <Badge key={item} variant="secondary">{item}</Badge>)}{node.technologies.map(item => <Badge key={item} variant="outline">{item}</Badge>)}</div>
    {node.competency.length ? <section className="rounded-xl border bg-white/70 p-5"><h2 className="text-lg font-bold">Yêu cầu năng lực</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">{node.competency.map((item, index) => <li key={`${node.id}-competency-${index}`}>{item}</li>)}</ul></section> : null}
    {content ? <>
      <section className="space-y-3 rounded-xl border bg-white/70 p-5"><h2 className="text-xl font-bold">Mục tiêu và phạm vi</h2><p className="leading-relaxed text-muted-foreground">{content.scope}</p><div className="grid gap-5 md:grid-cols-2"><div><h3 className="font-semibold">Trong phạm vi</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{content.inScope.map((item, i) => <li key={i}>{item}</li>)}</ul></div><div><h3 className="font-semibold">Ngoài phạm vi</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{content.outOfScope.map((item, i) => <li key={i}>{item}</li>)}</ul></div></div></section>
      <section className="space-y-4"><div><h2 className="text-xl font-bold">Kiến thức trọng tâm</h2><p className="text-sm text-muted-foreground">Các nội dung chi tiết được tổ chức bên trong học phần này.</p></div>{content.coreIdeas.map((idea, index) => <article key={idea.id} className="rounded-xl border bg-white/70 p-5"><h3 className="font-semibold">{index + 1}. {idea.title}</h3><p className="mt-2 leading-relaxed text-muted-foreground">{idea.explanation}</p>{idea.examples.map(example => <div key={example.title} className="mt-3 rounded-lg bg-muted/50 p-4"><h4 className="text-sm font-semibold">Ví dụ: {example.title}</h4><p className="mt-1 text-sm">{example.explanation}</p>{example.code ? <pre className="mt-3 overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-50"><code>{example.code}</code></pre> : null}{example.expectedResult ? <p className="mt-2 text-xs text-muted-foreground">Kết quả: {example.expectedResult}</p> : null}</div>)}</article>)}</section>
      {content.outcomes.length ? <section className="rounded-xl border bg-white/70 p-5"><h2 className="text-lg font-bold">Sau khi học, bạn có thể</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{content.outcomes.map((item, i) => <li key={i}>{item}</li>)}</ul></section> : null}
      <section className="space-y-4"><div><h2 className="text-xl font-bold">Câu hỏi ôn tập</h2><p className="text-sm text-muted-foreground">Tự kiểm tra kiến thức; kết quả trên trang này không ghi nhận mastery.</p></div>{content.reviewQuestions.map((question, index) => <KnowledgeReviewQuestion key={question.id} question={question} index={index} unitNodeId={node.id} graphRevision={node.graphRevision} />)}</section>
    </> : null}
    <KnowledgeReferences sources={node.sources} references={content?.learningReferences} unit={node.kind === 'UNIT'} />
    {!graphResult.success || !graphResult.data ? <div role="status" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
      <p>Chưa tải được đầy đủ bản đồ kiến thức. Các liên kết đang hiển thị chỉ thuộc nội dung này; mục tiêu sử dụng lại và các nội dung phụ thuộc có thể chưa xuất hiện.</p>
      <a href={`/knowledge/${encodeURIComponent(node.id)}`} className="font-semibold text-primary underline underline-offset-2">Tải lại bản đồ</a>
    </div> : null}
    {links.length ? <section aria-label="Nội dung liên quan và điều kiện học" className="space-y-3">
      <h2 className="text-xl font-bold">Nội dung liên quan và điều kiện học</h2>
      <p className="text-sm text-muted-foreground">Yêu cầu dưới đây thuộc từng mục tiêu năng lực. Bạn có thể điều chỉnh lộ trình cá nhân; thêm nội dung không có nghĩa là đã nắm kiến thức.</p>
      <ul className="grid gap-2 sm:grid-cols-2">{links.map(({ edge, relatedId }) => {
        const outgoing = edge.sourceId === node.id;
        const groups = graphEdges.filter(item => item.sourceId === edge.sourceId && item.type === edge.type);
        const alternativeIndex = edge.alternativeGroup ? [...new Set(groups.flatMap(item => item.alternativeGroup ? [item.alternativeGroup] : []))].indexOf(edge.alternativeGroup) + 1 : null;
        const prerequisiteIndex = edge.prerequisiteGroup ? [...new Set(groups.flatMap(item => item.prerequisiteGroup ? [item.prerequisiteGroup] : []))].indexOf(edge.prerequisiteGroup) + 1 : null;
        const relationshipLabel = edge.type === 'Requires'
          ? outgoing ? 'Kiến thức cần học trước' : 'Nội dung cần kiến thức này trước'
          : outgoing ? 'Nội dung trong mục tiêu này' : 'Mục tiêu sử dụng nội dung này';
        const requirementLabel = edge.type === 'Requires'
          ? prerequisiteIndex ? `Một lựa chọn trong nhóm điều kiện ${prerequisiteIndex} · chỉ cần một kiến thức trong nhóm` : 'Cần học trước · cùng các điều kiện bắt buộc khác'
          : alternativeIndex ? `Nhóm lựa chọn ${alternativeIndex} · chọn một · ${edge.optional ? 'tùy chọn' : 'bắt buộc'}` : edge.optional ? 'Tùy chọn' : `Bắt buộc trong ${outgoing ? 'mục tiêu này' : 'mục tiêu liên quan'}`;
        return <li key={edge.id}><Link href={`/knowledge/${encodeURIComponent(relatedId)}`} className="flex items-start justify-between gap-3 rounded-lg border bg-white/60 p-3 hover:border-primary/40">
          <span><span className="block text-xs text-muted-foreground">{relationshipLabel}</span><span className="font-medium">{nodeTitles.get(relatedId) ?? relatedId}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{requirementLabel}</span>
            {edge.technologies?.length ? <span className="mt-1 block text-xs text-muted-foreground">Công nghệ: {edge.technologies.join(', ')}</span> : null}
            {edge.context ? <span className="mt-2 block text-sm text-muted-foreground">{edge.context}</span> : null}
          </span><ArrowUpRight className="mt-1 size-4 shrink-0 text-primary" />
        </Link></li>;
      })}</ul>
    </section> : null}
    <section id="creator-resources" className="scroll-mt-24 space-y-5">
      <div><h2 className="text-xl font-bold">Tài nguyên Creator liên quan</h2><p className="text-sm text-muted-foreground">Tài nguyên bổ trợ theo mapping đã được NexEdu duyệt. Quyền truy cập vẫn theo Course và entitlement hiện hành.</p></div>
      {resourcesResult.success && resourcesResult.data?.length ? <ul className="space-y-2">{resourcesResult.data.map(resource => <li key={resource.id} className="rounded-lg border bg-white/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold"><Link href={mappedKnowledgeResourceHref(resource, node.id)} className="text-primary hover:underline">{resource.title}</Link></h3><div className="flex flex-wrap gap-2"><Badge variant="outline">{resource.kind}</Badge><Badge variant={resource.access === 'FREE' ? 'secondary' : 'outline'}>{resource.access === 'FREE' ? 'Miễn phí' : 'Cần đăng ký'}</Badge></div></div>
        <p className="mt-1 text-xs text-muted-foreground">Khóa học: {resource.courseTitle}</p>{resource.summary ? <p className="mt-2 text-sm text-muted-foreground">{resource.summary}</p> : null}<p className="mt-2 text-xs text-muted-foreground">{resource.source.kind} · version {resource.source.courseVersionId} · {knowledgeResourceCoverageLabel(resource.coverage)}</p><p className="mt-2 text-sm leading-relaxed">{resource.context}</p>
      </li>)}</ul> : resourcesResult.success ? <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Chưa có tài nguyên Creator được duyệt cho nội dung này.</p> : <p role="status" className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Danh sách tài nguyên liên quan hiện chưa khả dụng.</p>}
      <div className="space-y-3 border-t border-border/60 pt-5"><div><h3 className="font-semibold">Đóng góp bổ sung đã duyệt</h3><p className="text-sm text-muted-foreground">Các revision được NexEdu chấp nhận cho Node này. Chúng không thay thế nội dung Knowledge chuẩn.</p></div>
        {packsResult.success ? supplements.length ? <ul className="space-y-2">{supplements.map((supplement, index) => <li key={`${supplement.versionId}:${index}`} className="rounded-lg border bg-white/60 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="font-semibold"><Link href={supplement.href} className="text-primary hover:underline">{supplement.title}</Link></h4><p className="mt-1 text-xs text-muted-foreground">{supplement.relation.kind.replaceAll('_', ' ')} · version {supplement.version}</p></div><Badge variant="secondary">Đã được chấp nhận</Badge></div>
          <p className="mt-2 text-xs text-muted-foreground">Liên kết được duyệt theo Knowledge revision r{supplement.relation.knowledgeTarget.graphRevision}.</p>
          <p className="mt-2 text-sm leading-relaxed">{supplement.relation.rationale}</p>
        </li>)}</ul> : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Chưa có đóng góp bổ sung được chấp nhận cho Node này.</p> : <p role="status" className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Danh sách đóng góp bổ sung hiện chưa khả dụng.</p>}
      </div>
    </section>
  </PublicPageShell>;
}
