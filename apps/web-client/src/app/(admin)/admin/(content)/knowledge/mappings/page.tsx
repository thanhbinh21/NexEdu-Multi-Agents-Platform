import { getAdminKnowledgeMappings } from '@/app/actions/knowledge/knowledge-resource-mapping';
import { getAdminKnowledgeNodes } from '@/app/actions/knowledge/knowledge-foundation';
import { AdminKnowledgeMappingsWorkspace } from '@/components/knowledge-mapping/AdminKnowledgeMappingsWorkspace';

export default async function AdminKnowledgeMappingsPage() {
  const [mappings, nodes] = await Promise.all([getAdminKnowledgeMappings('PROPOSED'), getAdminKnowledgeNodes()]);
  return <AdminKnowledgeMappingsWorkspace initialResult={mappings} nodes={nodes.success ? nodes.data ?? [] : []} />;
}
