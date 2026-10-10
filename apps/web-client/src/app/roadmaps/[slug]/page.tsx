import { getRoadmap } from '@/app/actions/roadmap';
import { PublicPageShell, PublicPageHeader, PublicState } from '@/components/shared/public-page';
import { RoadmapJourney } from '@/components/roadmap/roadmap-journey';
export default async function RoadmapPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ catalogRevision?: string }> }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const result = await getRoadmap(slug, query.catalogRevision ? Number(query.catalogRevision) : undefined);
  return <PublicPageShell>{result.success && result.data ? <><PublicPageHeader title={result.data.roadmap.title} description={result.data.roadmap.description} /><RoadmapJourney view={result.data} /></> : <PublicState variant="error" title="Chưa tải được roadmap" description={result.message} />}</PublicPageShell>;
}
