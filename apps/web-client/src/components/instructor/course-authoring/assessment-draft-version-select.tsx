import { Select } from '@/components/ui/select';

export function AssessmentDraftVersionSelect({
  versions,
  selectedVersionId,
  onSelect,
}: {
  versions: Array<{ versionId: string; title: string; updatedAt: string }>;
  selectedVersionId: string;
  onSelect: (versionId: string) => void;
}) {
  if (versions.length < 2) return null;
  return (
    <label className="block text-sm font-semibold">Bản nháp đã lưu
      <Select
        className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-normal"
        aria-label="Chọn phiên bản bản nháp đánh giá"
        value={selectedVersionId}
        onChange={(event) => onSelect(event.target.value)}
        options={versions.map((version) => ({
          value: version.versionId,
          label: `${version.title} · ${new Date(version.updatedAt).toLocaleString('vi-VN')}`,
        }))}
      />
    </label>
  );
}
