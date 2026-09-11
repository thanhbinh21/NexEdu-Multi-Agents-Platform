import { TechnologyOpportunityForm } from '@/components/technology/technology-opportunity-form';
import { listMyTechnologyOpportunitiesAction } from '@/app/actions/technology';

export default async function AdminTechnologyPage() {
  const result = await listMyTechnologyOpportunitiesAction();
  return <div className="space-y-6"><div><p className="workspace-eyebrow">Admin operations</p><h1 className="workspace-page-title">Biên tập cập nhật công nghệ</h1><p className="workspace-page-description">Chọn nguồn chính thức và mapping rõ ràng cho các learning opportunity. Đây là biên tập discovery, không phải duyệt từng course.</p></div><TechnologyOpportunityForm audience="admin" drafts={result.success && result.data ? result.data : []} /></div>;
}
