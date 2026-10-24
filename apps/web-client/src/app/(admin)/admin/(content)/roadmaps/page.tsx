import { getRoadmapAdminState } from '@/app/actions/roadmap';
import { restoreSessionAction } from '@/app/actions/auth';
import { RoadmapEditor } from '@/components/roadmap/editor/roadmap-editor';
export default async function AdminRoadmapsPage() {
  const session = await restoreSessionAction();
  if (!session.success || !session.user || session.user.role !== 'ADMIN') {
    return <div className="space-y-6"><h1 className="text-h1">Roadmap & Item</h1><p role="alert">Phiên Admin không còn hợp lệ. Hãy đăng nhập lại trước khi biên tập.</p></div>;
  }
  const result = await getRoadmapAdminState(session.user.id);
  return <div className="space-y-6"><h1 className="text-h1">Roadmap & Item</h1>{result.success && result.data ? <RoadmapEditor initial={result.data} actorId={session.user.id} /> : <p role="alert">{result.message}</p>}</div>;
}
