import { restoreSessionAction } from '@/app/actions/auth';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { AdminSkillSupportRequests } from '@/components/admin/admin-skill-support-requests';

export default async function SkillSupportRequestsPage() {
  const session = await restoreSessionAction();
  if (!session.success || !session.user || session.user.role !== 'ADMIN') return <p role="alert">Đăng nhập bằng tài khoản Admin để xử lý yêu cầu.</p>;
  const catalog = await getRoadmapCatalog();
  return <AdminSkillSupportRequests actorId={session.user.id} items={catalog.success ? catalog.data?.dataset.items ?? [] : []} />;
}
