import { getRoadmapAdminState } from '@/app/actions/roadmap';
import { RoadmapEditor } from '@/components/roadmap/roadmap-editor';
export default async function AdminRoadmapsPage() {
  const result = await getRoadmapAdminState();
  return <div className="space-y-6"><h1 className="text-h1">Roadmap & Item</h1>{result.success && result.data ? <RoadmapEditor initial={result.data} /> : <p role="alert">{result.message}</p>}</div>;
}
