import { TechnologyOpportunityForm } from '@/components/technology/technology-opportunity-form';
import { listMyTechnologyOpportunitiesAction } from '@/app/actions/technology';

export default async function CreatorTechnologyPage() {
  const result = await listMyTechnologyOpportunitiesAction();
  return <div className="space-y-6"><div><p className="workspace-eyebrow">Creator Studio</p><h1 className="workspace-page-title">Cập nhật công nghệ</h1><p className="workspace-page-description">Chia sẻ thay đổi có nguồn và nối chúng với một cơ hội học tập cụ thể.</p></div><TechnologyOpportunityForm audience="creator" drafts={result.success && result.data ? result.data : []} /></div>;
}
