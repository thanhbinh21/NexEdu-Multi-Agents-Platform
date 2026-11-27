import { TechnologyOpportunityForm } from '@/components/technology/technology-opportunity-form';
import { listMyTechnologyOpportunitiesAction } from '@/app/actions/technology';
import { TechnologySourceControls } from '@/components/technology/technology-source-controls';
import { listTechnologySourcesAction } from '@/app/actions/technology';
import { PageHeader } from '@/components/ui/page-header';

export default async function AdminTechnologyPage() {
  const [result, sources] = await Promise.all([listMyTechnologyOpportunitiesAction(), listTechnologySourcesAction()]);

  const hasLoadError = !result.success || !sources.success;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Nội dung"
        title="Quản lý Tin tức Công nghệ"
        description="Quản lý nguồn chính thức và nội dung khám phá công nghệ. Hệ thống chỉ lưu metadata và tóm tắt ngắn."
        variant="workspace"
      />
      {hasLoadError && (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive">
          Chưa tải được đầy đủ dữ liệu nguồn hoặc bản nháp tin tức công nghệ. Vui lòng thử tải lại trang.
        </div>
      )}
      <TechnologySourceControls initialSources={sources.success && sources.data ? sources.data : []} />
      <TechnologyOpportunityForm audience="admin" drafts={result.success && result.data ? result.data : []} />
    </div>
  );
}
