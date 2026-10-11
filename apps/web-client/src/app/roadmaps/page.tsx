import Link from 'next/link';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PublicPageShell, PublicPageHeader, PublicState } from '@/components/shared/public-page';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
export default async function RoadmapsPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  const [params, result] = await Promise.all([searchParams, getRoadmapCatalog()]);
  const kindFilter = ['ROLE_BASED', 'SKILL_BASED'].includes(params.kind ?? '') ? params.kind : undefined;
  const matches = result.data?.dataset.roadmaps.filter(r => (!kindFilter || r.kind === kindFilter) && (!params.q || r.title.toLowerCase().includes(params.q.toLowerCase()))) ?? [];
  return <PublicPageShell><PublicPageHeader title="Khám phá Roadmap" description="Chọn hướng nghề nghiệp hoặc học trực tiếp một kỹ năng." />
    <nav aria-label="Loại roadmap" className="flex flex-wrap gap-6"><Link className="text-primary underline" href="/roadmaps?kind=ROLE_BASED">Role-based</Link><Link className="text-primary underline" href="/roadmaps?kind=SKILL_BASED">Skill-based</Link><Link href="/roadmaps">Tất cả</Link></nav>
    <form className="flex gap-3"><input type="hidden" name="kind" value={params.kind || ''} /><label className="flex-1">Tìm roadmap<input name="q" defaultValue={params.q} className="mt-1 w-full rounded-lg border bg-background p-2" /></label><button className="self-end rounded-lg border p-2">Tìm</button></form>
    {!result.success || !result.data ? <PublicState variant="error" title="Chưa tải được roadmap" description={result.message} /> : !matches.length ? <PublicState title="Chưa có roadmap phù hợp" description="Thử tìm kỹ năng khác hoặc xem tất cả roadmap đã xuất bản." action={<Link href="/roadmaps">Xem tất cả roadmap</Link>} /> : <div className="space-y-8">{(['ROLE_BASED', 'SKILL_BASED'] as const).filter(kind => !kindFilter || kindFilter === kind).map(kind => <section key={kind} className="space-y-4"><h2 className="text-h2">{kind === 'ROLE_BASED' ? 'Role-based' : 'Skill-based'}</h2><div className="grid gap-4 md:grid-cols-2">{matches.filter(r => r.kind === kind).map(r => <Card key={r.id}><CardHeader><CardTitle><Link className="text-primary hover:underline" href={`/roadmaps/${r.slug}`}>{r.title}</Link></CardTitle><Badge variant="outline" className="w-fit">{r.status==='SUPPORTED'?'Đã hỗ trợ':'Bản xem trước'}</Badge><CardDescription>{r.description}</CardDescription></CardHeader></Card>)}</div></section>)}</div>}
  </PublicPageShell>;
}
