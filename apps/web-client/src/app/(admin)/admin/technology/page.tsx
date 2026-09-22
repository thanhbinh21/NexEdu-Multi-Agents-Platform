import { TechnologyOpportunityForm } from '@/components/technology/technology-opportunity-form';
import { listMyTechnologyOpportunitiesAction } from '@/app/actions/technology';
import { TechnologySourceControls } from '@/components/technology/technology-source-controls';
import { listTechnologySourcesAction } from '@/app/actions/technology';

export default async function AdminTechnologyPage() {
  const [result, sources] = await Promise.all([listMyTechnologyOpportunitiesAction(), listTechnologySourcesAction()]);
  return <div className="space-y-6"><TechnologySourceControls initialSources={sources.success && sources.data ? sources.data : []} /><div><p className="workspace-eyebrow">Admin operations</p><h1 className="workspace-page-title">Tech News operations</h1><p className="workspace-page-description">Quản lý nguồn chính thức và nội dung discovery. Ingestion chỉ lưu metadata và summary ngắn.</p></div><TechnologyOpportunityForm audience="admin" drafts={result.success && result.data ? result.data : []} /></div>;
}
