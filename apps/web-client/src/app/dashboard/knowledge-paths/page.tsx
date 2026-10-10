import { getKnowledgeLearningPaths } from '@/app/actions/knowledge-learning';
import { getPublicKnowledgeGraph } from '@/app/actions/knowledge-foundation';
import { KnowledgePathsWorkspace } from '@/components/knowledge-learning/KnowledgePathsWorkspace';

export default async function KnowledgePathsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const [paths, graph] = await Promise.all([getKnowledgeLearningPaths(), getPublicKnowledgeGraph()]);
  return <KnowledgePathsWorkspace
    initialPaths={paths}
    graphNodes={graph.success && graph.data ? graph.data.nodes : []}
    initialGraphError={graph.success && graph.data ? null : graph.message || 'Danh mục kiến thức hiện không khả dụng.'}
    initialEntryNodeId={typeof query.entryNodeId === 'string' ? query.entryNodeId : ''}
  />;
}
