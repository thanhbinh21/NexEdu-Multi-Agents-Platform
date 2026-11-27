import { getAdminGoalPacksAction, getAdminLearningPathCatalogAction } from '@/app/actions/admin';
import { getAdminKnowledgeNodes } from '@/app/actions/knowledge/knowledge-foundation';
import { getAdminKnowledgeMappings } from '@/app/actions/knowledge/knowledge-resource-mapping';
import { AdminArchiveWorkspace } from '@/components/admin/AdminArchiveWorkspace';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

export default async function AdminArchivePage() {
  const [nodesRes, mappingsRes, packsRes, catalogsRes] = await Promise.all([
    getAdminKnowledgeNodes(),
    getAdminKnowledgeMappings(),
    getAdminGoalPacksAction(),
    getAdminLearningPathCatalogAction(),
  ]);

  const failedSources = [
    !nodesRes.success ? 'Knowledge' : null,
    !mappingsRes.success ? 'Mappings' : null,
    !packsRes.success ? 'Goal Packs' : null,
    !catalogsRes.success ? 'Legacy Path Catalog' : null,
  ].filter(Boolean);

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="Tri thức chuẩn · Lưu trữ"
        title="Lưu trữ & Tương thích"
        description="Tra cứu tập trung các bản ghi Knowledge, Foundation và Learning Path Catalog cũ để bảo toàn lịch sử người học."
      />

      {failedSources.length > 0 && (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-3 text-xs font-medium text-amber-950">
          Một số nguồn lưu trữ tạm thời chưa phản hồi ({failedSources.join(', ')}). Dữ liệu các phần còn lại vẫn hiển thị bình thường.
        </div>
      )}

      <AdminArchiveWorkspace
        nodes={nodesRes.success && nodesRes.data ? nodesRes.data : []}
        mappings={mappingsRes.success && mappingsRes.data ? mappingsRes.data : []}
        goalPacks={packsRes.success && packsRes.data ? packsRes.data : []}
        pathCatalogs={catalogsRes.success && catalogsRes.data ? catalogsRes.data : []}
      />
    </div>
  );
}
