import { getRoadmapAdminState } from '@/app/actions/roadmap';
import { restoreSessionAction } from '@/app/actions/auth';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { RoadmapJsonEditor } from '@/components/roadmap/editor/roadmap-json-editor';

export default async function AdminRoadmapsPage() {
  const session = await restoreSessionAction();
  if (!session.success || !session.user || session.user.role !== 'ADMIN') {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          eyebrow="Tri thức chuẩn"
          title="Roadmap & Item"
          description="Quản lý Role Roadmap, Skill Roadmap, canonical Item, nguồn và tài nguyên với JSON-first Editor."
        />
        <p role="alert">Phiên Admin không còn hợp lệ. Hãy đăng nhập lại trước khi biên tập.</p>
      </div>
    );
  }
  const result = await getRoadmapAdminState(session.user.id);
  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Tri thức chuẩn"
        title="Roadmap & Item"
        description="Quản lý Role Roadmap, Skill Roadmap, canonical Item, nguồn tham khảo và tài nguyên bằng JSON-first Editor."
      />
      {result.success && result.data ? (
        <RoadmapJsonEditor initial={result.data} actorId={session.user.id} />
      ) : (
        <p role="alert">{result.message}</p>
      )}
    </div>
  );
}
