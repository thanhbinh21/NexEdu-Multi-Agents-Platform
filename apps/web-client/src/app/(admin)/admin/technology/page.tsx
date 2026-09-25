import { TechnologyOpportunityForm } from '@/components/technology/technology-opportunity-form';
import { listMyTechnologyOpportunitiesAction } from '@/app/actions/technology';
import { TechnologySourceControls } from '@/components/technology/technology-source-controls';
import { listTechnologySourcesAction } from '@/app/actions/technology';
import { PageHeader } from '@/components/ui/page-header';

export default async function AdminTechnologyPage() {
  const [result, sources] = await Promise.all([listMyTechnologyOpportunitiesAction(), listTechnologySourcesAction()]);

  return (
    <div className="space-y-8">
      <TechnologySourceControls initialSources={sources.success && sources.data ? sources.data : []} />
      <PageHeader
        eyebrow="Nội dung"
        title="Quản lý Tech News"
        description="Quản lý nguồn chính thức và nội dung discovery. Ingestion chỉ lưu metadata và summary ngắn."
        variant="workspace"
      />
      <TechnologyOpportunityForm audience="admin" drafts={result.success && result.data ? result.data : []} />
    </div>
  );
}
