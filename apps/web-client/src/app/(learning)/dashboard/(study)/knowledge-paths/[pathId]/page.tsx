import { notFound } from 'next/navigation';
import { getKnowledgeLearningPath } from '@/app/actions/knowledge/knowledge-learning';
import { KnowledgePathDetailWorkspace } from '@/components/knowledge-learning/KnowledgePathDetailWorkspace';

export default async function KnowledgePathDetailPage({ params, searchParams }: { params: Promise<{ pathId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ pathId }, query] = await Promise.all([params, searchParams]);
  const result = await getKnowledgeLearningPath(pathId);
  if (!result.success || !result.data) {
    if (result.code === 404) notFound();
    return <div role="alert" className="rounded-xl border border-destructive/30 p-5"><h1 className="font-semibold">Không tải được lộ trình</h1><p className="mt-1 text-sm text-muted-foreground">{result.message}</p></div>;
  }
  return <KnowledgePathDetailWorkspace initialPath={result.data} activeUnitId={typeof query.unit === 'string' ? query.unit : result.data.resumeUnitNodeId ?? undefined} />;
}
