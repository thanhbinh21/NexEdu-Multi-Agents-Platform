import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CreatorLearnerExportButton({ page, hasCurrentPageData, onClick }: { page: number; hasCurrentPageData: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="default"
      className="gap-2 rounded-xl font-bold shadow-xs"
      onClick={onClick}
      disabled={!hasCurrentPageData}
      aria-label={`Xuất CSV trang hiện tại, trang ${page}`}
    >
      <Download className="size-4" />
      Xuất CSV trang hiện tại
    </Button>
  );
}
