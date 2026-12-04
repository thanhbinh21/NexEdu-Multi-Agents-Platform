'use client';

import { useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Rocket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import { ConfirmDialog } from '@/components/ui/dialog';

interface ReadinessItem {
  id: string;
  label: string;
  ready: boolean;
  hint?: string;
}

interface CreatorDirectPublishPanelProps {
  resourceKind: 'COURSE' | 'SKILL' | 'CONTENT';
  resourceTitle: string;
  draftRevision: number;
  isPublished: boolean;
  readinessItems: ReadinessItem[];
  checkingReadiness: boolean;
  onCheckReadiness: () => Promise<unknown>;
  onPublish: () => Promise<boolean>;
  draftActions?: ReactNode;
}

export function CreatorDirectPublishPanel({
  resourceKind,
  resourceTitle,
  draftRevision,
  isPublished,
  readinessItems,
  checkingReadiness,
  onCheckReadiness,
  onPublish,
  draftActions,
}: CreatorDirectPublishPanelProps) {
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const allReady = readinessItems.length > 0 && readinessItems.every((item) => item.ready);
  const resourceLabel = resourceKind === 'CONTENT' ? 'Content' : resourceKind === 'SKILL' ? 'Skill' : 'khóa học';

  const confirmPublish = async (): Promise<boolean> => {
    setPublishError(null);
    setPublishing(true);
    try {
      const published = await onPublish();
      if (!published) {
        setShowPublishDialog(false);
        return false;
      }
      setShowPublishDialog(false);
      return true;
    } catch {
      setPublishError('Không thể xác nhận kết quả xuất bản. Hãy tải lại trạng thái trước khi thử lại.');
      setShowPublishDialog(false);
      return false;
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-4">
      {publishError && <StatusMessage type="error" message={publishError} />}

      <Card className="overflow-hidden rounded-2xl border-border/70 bg-background/95 shadow-sm">
        <CardHeader className="space-y-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5">
              <CardTitle className="text-lg font-bold">Lưu và xuất bản</CardTitle>
              <CardDescription className="text-sm">
                Khi xuất bản, thay đổi sẽ được tự lưu và kiểm tra trước khi công khai.
              </CardDescription>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${isPublished ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
              {isPublished ? 'Đang công khai' : 'Bản nháp riêng tư'}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 px-5 pb-5 sm:px-6 sm:pb-6">
          <div className="space-y-2" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">Điều kiện xuất bản</h4>
              <span className="text-xs text-muted-foreground">{checkingReadiness ? 'Đang kiểm tra…' : allReady ? 'Sẵn sàng xuất bản' : 'Chưa sẵn sàng'}</span>
            </div>
            <div className="space-y-2">
              {readinessItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start gap-3 rounded-xl px-3 py-3 text-sm ${item.ready ? 'bg-success/10 text-foreground' : 'bg-muted/60 text-foreground'}`}
                >
                  {item.ready
                    ? <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    : <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-500" />}
                  <div className="space-y-0.5">
                    <p className={`font-medium ${item.ready ? 'text-foreground' : ''}`}>{item.label}</p>
                    {item.hint && <p className="text-xs leading-relaxed text-muted-foreground">{item.hint}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">Mỗi lần xuất bản tạo một phiên bản mới. Học viên đang học tiếp tục sử dụng phiên bản đã có.</p>
          <div className="flex flex-col gap-4 border-t border-border/70 pt-4 xl:flex-row xl:items-center xl:justify-between">
            <p className="max-w-prose text-xs leading-relaxed text-muted-foreground">
              {isPublished ? 'Thay đổi chỉ hiển thị sau khi xuất bản phiên bản mới.' : 'Bản nháp chỉ mình bạn thấy cho đến khi xuất bản.'}
              <span className="sr-only"> Bản nháp hiện tại: r{draftRevision}.</span>
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap xl:shrink-0">
              {draftActions}
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={checkingReadiness || publishing}
                onClick={() => void onCheckReadiness()}
              >
                {checkingReadiness && <Loader2 aria-hidden="true" className="mr-2 size-4 animate-spin" />}
                {checkingReadiness ? 'Đang kiểm tra…' : 'Kiểm tra điều kiện'}
              </Button>
              <Button
                type="button"
                className="w-full font-bold shadow-xs sm:w-auto"
                disabled={(resourceKind !== 'CONTENT' && !allReady) || publishing || checkingReadiness}
                onClick={() => setShowPublishDialog(true)}
              >
                <Rocket aria-hidden="true" className="mr-2 size-4" />
                {isPublished ? 'Xuất bản phiên bản mới' : `Xuất bản ${resourceLabel}`}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        isOpen={showPublishDialog}
        title={isPublished ? 'Xuất bản phiên bản mới' : `Xuất bản ${resourceLabel}`}
        message={resourceKind === 'CONTENT'
          ? `Xuất bản “${resourceTitle}”? Hệ thống sẽ lưu bản nháp và kiểm tra điều kiện trước khi công khai.`
          : `Bạn có chắc muốn xuất bản “${resourceTitle}” ngay bây giờ? Nội dung đã sẵn sàng sẽ được hiển thị công khai.`}
        confirmLabel={publishing ? 'Đang xuất bản…' : 'Xuất bản ngay'}
        loading={publishing}
        onConfirm={confirmPublish}
        onClose={() => setShowPublishDialog(false)}
      />
    </div>
  );
}
