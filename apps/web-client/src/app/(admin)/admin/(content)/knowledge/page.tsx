import { getAdminKnowledgeContributionPacks, getAdminKnowledgeNodes, getAdminKnowledgeState } from '@/app/actions/knowledge/knowledge-foundation';
import { getAdminKnowledgeMappings } from '@/app/actions/knowledge/knowledge-resource-mapping';
import { AdminKnowledgeWorkspace } from '@/components/knowledge/AdminKnowledgeWorkspace';
import { AdminKnowledgeContributionInbox } from '@/components/knowledge/AdminKnowledgeContributionInbox';
import { AdminKnowledgeMappingsWorkspace } from '@/components/knowledge-mapping/AdminKnowledgeMappingsWorkspace';

export default async function AdminKnowledgePage() {
  const [state, nodes, contributions, mappings] = await Promise.all([
    getAdminKnowledgeState(), getAdminKnowledgeNodes(), getAdminKnowledgeContributionPacks(), getAdminKnowledgeMappings('PROPOSED'),
  ]);
  return <div className="space-y-8">
    <AdminKnowledgeWorkspace stateResult={state} nodesResult={nodes} />
    <AdminKnowledgeContributionInbox initialResult={contributions} />
    <AdminKnowledgeMappingsWorkspace initialResult={mappings} nodes={nodes.success ? nodes.data ?? [] : []} showPageHeader={false} />
  </div>;
}
