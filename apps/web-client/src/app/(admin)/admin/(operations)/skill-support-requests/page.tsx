import { publicRoadmapDataset } from '@lms/types';
import { restoreSessionAction } from '@/app/actions/auth';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { AdminSkillSupportRequests } from '@/components/admin/admin-skill-support-requests';

export default async function SkillSupportRequestsPage() {
  const session = await restoreSessionAction();
  if (!session.success || !session.user || session.user.role !== 'ADMIN') {
    return <p role="alert">Đăng nhập bằng tài khoản Admin để xử lý yêu cầu.</p>;
  }
  const catalog = await getRoadmapCatalog();
  const publicItems = catalog.success && catalog.data
    ? publicRoadmapDataset(catalog.data.dataset).items
    : [];
  return <AdminSkillSupportRequests actorId={session.user.id} items={publicItems} />;
}
