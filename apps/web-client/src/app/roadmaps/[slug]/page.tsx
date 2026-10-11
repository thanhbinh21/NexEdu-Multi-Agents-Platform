import { getRoadmap } from '@/app/actions/roadmap';
import { PublicPageShell, PublicPageHeader, PublicState } from '@/components/shared/public-page';
import { RoadmapJourney } from '@/components/roadmap/roadmap-journey';
import {RoadmapScopeNotice} from '@/components/roadmap/roadmap-scope';
export default async function RoadmapPage({ params }: { params: Promise<{ slug: string }> }) {
  const {slug}=await params;
  const result = await getRoadmap(slug);
  return <PublicPageShell>{result.success && result.data ? <><PublicPageHeader title={result.data.roadmap.title} description={result.data.roadmap.description} /><RoadmapScopeNotice roadmap={result.data.roadmap}/><RoadmapJourney view={result.data} /></> : <PublicState variant="error" title="Chưa tải được roadmap" description={result.message} />}</PublicPageShell>;
}
