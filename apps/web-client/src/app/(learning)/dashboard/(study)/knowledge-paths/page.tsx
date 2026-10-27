import { getKnowledgeLearningPaths } from '@/app/actions/knowledge/knowledge-learning';
import { KnowledgePathsWorkspace } from '@/components/knowledge-learning/KnowledgePathsWorkspace';

export default async function KnowledgePathsPage() {
  const paths = await getKnowledgeLearningPaths();
  return <KnowledgePathsWorkspace initialPaths={paths} />;
}
