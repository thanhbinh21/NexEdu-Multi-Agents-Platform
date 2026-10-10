import Link from 'next/link';
import type { ApiResponse, PublicDiscoveryV2Page, PublicDiscoveryV2Kind } from '@lms/types';
import { getPublicLearningPathCatalogAction } from '@/app/actions/learning';
import { getPublicKnowledgeGraph } from '@/app/actions/knowledge-foundation';
import { KnowledgeNodeCard } from '@/components/knowledge/KnowledgeNodeCard';
import { PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { withNestedReturnIntent } from '@/lib/return-intent';

const labels: Record<PublicDiscoveryV2Kind, string> = { PATH: 'Lộ trình học', COURSE: 'Nội dung Creator', PACK: 'Bộ nội dung học', UNIT: 'Học phần của lộ trình theo mục tiêu', CREATOR: 'Người sáng tạo', TECHNOLOGY: 'Cập nhật công nghệ' };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 160) : '';
  const [catalogResult, knowledgeResult] = await Promise.all([
    getPublicLearningPathCatalogAction().catch(() => null),
    query ? getPublicKnowledgeGraph({ q: query }).catch(() => null) : Promise.resolve(null),
  ]);
  const catalogPaths = catalogResult?.success && catalogResult.data ? catalogResult.data : [];
  const knowledgeNodes = knowledgeResult?.success && knowledgeResult.data ? knowledgeResult.data.nodes : [];
  const knowledgeFailed = Boolean(query && (!knowledgeResult?.success || !knowledgeResult.data));
  const kind = typeof params.kind === 'string' && Object.hasOwn(labels, params.kind) ? params.kind : '';
  const requestedMode = typeof params.mode === 'string' && ['KNOWLEDGE', 'INTERVIEW'].includes(params.mode) ? params.mode : '';
  const rawTopicKey = typeof params.topic === 'string' ? params.topic.trim().slice(0, 80) : '';
  const rawRoleKey = typeof params.role === 'string' ? params.role.trim().slice(0, 80) : '';
  const mode = requestedMode || (rawTopicKey ? 'KNOWLEDGE' : rawRoleKey ? 'INTERVIEW' : '');
  const taxonomyPaths = catalogPaths.filter(path => !mode || path.version.selection?.mode === mode);
  const validTaxonomyKey = (value: string) => /^[a-z0-9][a-z0-9-]{0,79}$/.test(value);
  const topicOptions = [...new Set(taxonomyPaths.flatMap(path => path.version.selection?.topicKey && validTaxonomyKey(path.version.selection.topicKey) ? [path.version.selection.topicKey] : []))].sort((left, right) => left.localeCompare(right));
  const roleOptions = [...new Set(taxonomyPaths.flatMap(path => path.version.selection?.roleKey && validTaxonomyKey(path.version.selection.roleKey) ? [path.version.selection.roleKey] : []))].sort((left, right) => left.localeCompare(right));
  const topicKey = mode !== 'INTERVIEW' && topicOptions.includes(rawTopicKey) ? rawTopicKey : '';
  const roleKey = mode !== 'KNOWLEDGE' && roleOptions.includes(rawRoleKey) ? rawRoleKey : '';
  const technology = typeof params.technology === 'string' ? params.technology.trim().slice(0, 80) : '';
  const facets = Object.fromEntries(['level', 'price', 'availability', 'prerequisite'].map(key => [key, typeof params[key] === 'string' ? (params[key] as string).trim().slice(0, 80) : '']));
  for (const [key, values] of Object.entries({ level: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'], price: ['FREE', 'PAID'], availability: ['SUPPORTED', 'EXPLORATION'] })) {
    if (!values.includes(facets[key])) facets[key] = '';
  }
  const rawPage = Number(params.page);
  const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 1_000_000 ? rawPage : 1;
  let data: PublicDiscoveryV2Page | null = null;
  let failed = false;
  {
    try {
      const search = new URLSearchParams({ q: query, page: String(page), limit: '20' });
      if (kind) search.set('kind', kind);
      if (mode) search.set('mode', mode);
      if (topicKey) search.set('topicKey', topicKey);
      if (roleKey) search.set('roleKey', roleKey);
      if (technology) search.set('technology', technology);
      for (const [key, value] of Object.entries(facets)) if (value) search.set(key, value);
      const response = await fetch(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/course/api/public/discovery/v2?${search}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
      const body = await response.json() as ApiResponse<PublicDiscoveryV2Page>;
      if (response.ok && body.success && body.data) data = body.data;
      else failed = true;
    } catch { failed = true; }
  }
  const pageHref = (nextPage: number) => `/search?${new URLSearchParams({ q: query, kind, mode, topic: topicKey, role: roleKey, technology, ...facets, page: String(nextPage) })}`;
  const knowledgeHref = `/knowledge?${new URLSearchParams({ q: query })}`;
  const itemGroups = data ? [
    { key: 'learning', title: 'Lộ trình học', items: data.items.filter(item => ['PATH', 'PACK'].includes(item.kind)) },
    { key: 'legacy-unit', title: 'Học phần của lộ trình theo mục tiêu', items: data.items.filter(item => item.kind === 'UNIT') },
    { key: 'creator', title: 'Nội dung Creator', items: data.items.filter(item => ['COURSE', 'CREATOR'].includes(item.kind)) },
    { key: 'technology', title: 'Cập nhật công nghệ', items: data.items.filter(item => item.kind === 'TECHNOLOGY') },
  ].filter(group => group.items.length > 0) : [];
  return <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
    <div className="space-y-2"><h1 className="text-h1">Khám phá</h1><p className="text-base leading-relaxed text-muted-foreground">Bắt đầu với lộ trình kiến thức nền miễn phí. Nội dung Creator chia sẻ kinh nghiệm và tài liệu để học sâu hơn.</p></div>
    <form key={pageHref(page)} action="/search" method="get" className="flex flex-wrap items-end gap-3">
      <div className="w-full min-w-0 space-y-2 sm:min-w-64 sm:flex-1"><label htmlFor="search-query" className="text-sm font-medium">Bạn muốn học gì?</label><Input id="search-query" name="q" defaultValue={query} maxLength={160} placeholder="Ví dụ: tôi muốn học Java, HTTP, SQL" /></div>
      <div className="space-y-2"><label htmlFor="search-kind" className="block text-sm font-medium">Loại nội dung</label><select id="search-kind" name="kind" defaultValue={kind} className="h-11 rounded-xl border border-input bg-background px-3 text-sm"><option value="">Tất cả nội dung</option><option value="PATH">Lộ trình học</option><option value="UNIT">Học phần của lộ trình theo mục tiêu</option><option value="COURSE">Nội dung Creator</option><option value="CREATOR">Người sáng tạo</option><option value="TECHNOLOGY">Cập nhật công nghệ</option>{kind === 'PACK' && <option value="PACK">Bộ nội dung học</option>}</select></div>
      <Button type="submit">Tìm kiếm</Button>
      <div className="space-y-2"><label htmlFor="search-technology" className="block text-sm font-medium">Chủ đề / công nghệ</label><select id="search-technology" name="technology" defaultValue={technology} className="h-11 rounded-xl border border-input bg-background px-3 text-sm"><option value="">Tất cả chủ đề</option>{['Java', 'Spring', 'HTTP', 'SQL', 'Git', 'Docker', 'JavaScript'].map(topic => <option key={topic}>{topic}</option>)}</select></div>
      <div className="space-y-2"><label htmlFor="search-mode" className="block text-sm font-medium">Cách học</label><select id="search-mode" name="mode" defaultValue={mode} className="h-11 rounded-xl border border-input bg-background px-3 text-sm"><option value="">Mọi cách học</option><option value="KNOWLEDGE">Học kiến thức</option><option value="INTERVIEW">Luyện phỏng vấn</option></select></div>
      {mode === 'KNOWLEDGE' ? <div className="space-y-2"><label htmlFor="search-topic-key" className="block text-sm font-medium">Chủ đề lộ trình</label><select id="search-topic-key" name="topic" defaultValue={topicKey} className="h-11 rounded-xl border border-input bg-background px-3 text-sm"><option value="">Mọi chủ đề</option>{topicOptions.map(topic => <option key={topic} value={topic}>{topic}</option>)}</select></div> : null}
      {mode === 'INTERVIEW' ? <div className="space-y-2"><label htmlFor="search-role-key" className="block text-sm font-medium">Vai trò phỏng vấn</label><select id="search-role-key" name="role" defaultValue={roleKey} className="h-11 rounded-xl border border-input bg-background px-3 text-sm"><option value="">Mọi vai trò</option>{roleOptions.map(role => <option key={role} value={role}>{role}</option>)}</select></div> : null}
      {([{ key: 'level', label: 'Trình độ khóa học', options: [['BEGINNER', 'Cơ bản'], ['INTERMEDIATE', 'Trung cấp'], ['ADVANCED', 'Nâng cao']] }, { key: 'price', label: 'Giá khóa học', options: [['FREE', 'Miễn phí'], ['PAID', 'Có phí']] }, { key: 'availability', label: 'Phạm vi lộ trình', options: [['SUPPORTED', 'Có phần được hỗ trợ'], ['EXPLORATION', 'Tự khám phá']] }]).map(facet => <div key={facet.key} className="space-y-2"><label htmlFor={`search-${facet.key}`} className="block text-sm font-medium">{facet.label}</label><select id={`search-${facet.key}`} name={facet.key} defaultValue={facets[facet.key]} className="h-11 max-w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="">Tất cả</option>{facet.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>)}
      <div className="space-y-2"><label htmlFor="search-prerequisite" className="block text-sm font-medium">Kiến thức đầu vào của lộ trình</label><Input id="search-prerequisite" name="prerequisite" defaultValue={facets.prerequisite} maxLength={80} placeholder="Ví dụ: Java Core" /></div>
      {(query || kind || mode || topicKey || roleKey || technology || Object.values(facets).some(Boolean)) && <Button asChild variant="outline"><Link href={query ? `/search?${new URLSearchParams({ q: query })}` : '/search'}>Xóa bộ lọc</Link></Button>}
    </form>
    <nav aria-label="Loại nội dung" className="flex flex-wrap gap-2">{(['', 'PATH', 'COURSE', 'CREATOR', 'TECHNOLOGY'] as const).map(tab => <Button key={tab} asChild variant={kind === tab ? 'default' : 'outline'}><Link href={`/search?${new URLSearchParams({ q: query, kind: tab, mode, topic: topicKey, role: roleKey, technology, ...facets })}`} aria-current={kind === tab ? 'page' : undefined}>{tab ? labels[tab] : 'Tất cả'}</Link></Button>)}</nav>
    {query && <section aria-labelledby="search-knowledge-title" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 id="search-knowledge-title" className="text-xl font-semibold">Kiến thức nền NexEdu</h2><p className="mt-1 text-sm text-muted-foreground">Kết quả từ danh mục Knowledge chuẩn.</p></div>
        <Button asChild variant="outline"><Link href={knowledgeHref}>Tìm trong kiến thức nền</Link></Button>
      </div>
      {knowledgeFailed ? <p role="status" className="text-sm text-muted-foreground">Chưa tải được kết quả Knowledge. Thử lại trong danh mục kiến thức nền.</p>
        : knowledgeNodes.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{knowledgeNodes.map(node => <KnowledgeNodeCard key={node.id} node={node} returnTo={pageHref(page)} />)}</div>
          : <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">Chưa có mục Knowledge khớp với “{query}”.</p>}
    </section>}
    {failed && <div role="alert" className="space-y-2 rounded-xl border border-destructive/30 p-4"><p>Chưa tải được kết quả. Thử lại với từ khóa hiện tại.</p><Link href={pageHref(page)} className="text-primary underline">Thử lại</Link></div>}
    {data && <>
      <p role="status" className="text-sm text-muted-foreground">{data.total} kết quả trong phạm vi đã tìm. Trang {page}.</p>
      {data.capped && <p className="text-sm text-muted-foreground">Phạm vi tìm kiếm đang giới hạn. Dùng tên hoặc chủ đề cụ thể hơn để thu hẹp kết quả.</p>}
      {data.unavailableKinds.length > 0 && <p role="status" className="text-sm text-muted-foreground">Chưa tải được: {data.unavailableKinds.map(item => labels[item]).join(', ')}. Các nguồn còn lại vẫn được hiển thị.</p>}
      {data.items.length === 0 && <div className="space-y-3"><p>{data.unavailableKinds.length ? 'Chưa thể xác nhận đầy đủ kết quả vì một số nguồn đang lỗi.' : 'Chưa có nội dung phù hợp trong phạm vi đã công bố.'}</p>{data.unavailableKinds.length > 0 && <Link href={pageHref(page)} className="text-primary underline">Tải lại kết quả</Link>}<Button asChild variant="outline"><Link href="/learning-packs">Xem lộ trình đang có</Link></Button></div>}
      <div className="space-y-7">{itemGroups.map(group => <section key={group.key} aria-labelledby={`search-${group.key}-title`}><h2 id={`search-${group.key}-title`} className="border-b border-border pb-2 text-lg font-semibold">{group.title}</h2>{group.key === 'legacy-unit' && <p className="mt-2 text-sm text-muted-foreground">Học phần này thuộc danh mục lộ trình theo mục tiêu; kiến thức chuẩn được hiển thị riêng ở phần trên.</p>}<ul className="divide-y divide-border">{group.items.map(item => <li key={`${item.kind}:${item.id}:${item.versionId}`} className="space-y-2 py-4"><span className="text-xs text-muted-foreground">{labels[item.kind]}</span><h3 className="text-lg font-semibold"><Link href={withNestedReturnIntent(item.href, pageHref(page))} className="text-primary hover:underline">{item.title}</Link></h3>{item.snippet && <p className="line-clamp-3 text-sm text-muted-foreground">{item.snippet}</p>}</li>)}</ul></section>)}</div>
      <nav aria-label="Trang kết quả tìm kiếm" className="flex gap-4">{page > 1 && <Link href={pageHref(page - 1)} className="text-primary underline">Trang trước</Link>}{data.hasMore && <Link href={pageHref(page + 1)} className="text-primary underline">Trang sau</Link>}</nav>
    </>}
  </PublicPageShell>;
}
