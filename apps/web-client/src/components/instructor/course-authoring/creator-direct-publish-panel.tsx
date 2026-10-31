'use client';

import { useState } from 'react';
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
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : 'Không thể xác nhận kết quả xuất bản.');
      setShowPublishDialog(false);
      return false;
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-4">
      {publishError && <StatusMessage type="error" message={publishError} />}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold">Quyền xuất bản</CardTitle>
              <CardDescription className="text-xs">
                Hồ sơ Creator đã được duyệt. Bạn có thể tự xuất bản {resourceLabel} khi các kiểm tra nội dung hoàn tất.
              </CardDescription>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${isPublished ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
              {isPublished ? 'Đang công khai' : 'Bản nháp riêng tư'}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
            Mỗi lần xuất bản tạo một {resourceKind === 'CONTENT' ? 'bản Content đã khóa' : 'CourseVersion đã khóa'}. Người học hiện tại tiếp tục theo phiên bản và quyền truy cập đã có.
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Kiểm tra trước khi xuất bản</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              {readinessItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${item.ready ? 'border-emerald-500/20 bg-emerald-500/5 text-foreground' : 'border-border/60 bg-muted/30 text-muted-foreground'}`}
                >
                  {item.ready
                    ? <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    : <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-500" />}
                  <div className="space-y-0.5">
                    <p className={`font-medium ${item.ready ? 'text-foreground' : ''}`}>{item.label}</p>
                    {item.hint && <p className="text-[11px] opacity-80">{item.hint}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-white/50 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">Bản nháp hiện tại: r{draftRevision}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={checkingReadiness || publishing}
                onClick={() => void onCheckReadiness()}
              >
                {checkingReadiness && <Loader2 aria-hidden="true" className="mr-2 size-4 animate-spin" />}
                {checkingReadiness ? 'Đang kiểm tra…' : 'Kiểm tra readiness'}
              </Button>
              <Button
                type="button"
                className="w-full font-bold shadow-xs sm:w-auto"
                disabled={!allReady || publishing || checkingReadiness}
                onClick={() => setShowPublishDialog(true)}
              >
                <Rocket aria-hidden="true" className="mr-2 size-4" />
                {isPublished ? 'Xuất bản phiên bản mới' : `Xuất bản ${resourceLabel}`}
              </Button>
            </div>
          </div>
          {!allReady && <p className="text-xs text-muted-foreground">Hoàn tất readiness và thử kiểm tra lại để mở quyền xuất bản.</p>}
        </CardContent>
      </Card>

      <ConfirmDialog
        isOpen={showPublishDialog}
        title={isPublished ? 'Xuất bản phiên bản mới' : `Xuất bản ${resourceLabel}`}
        message={`Bạn có chắc muốn xuất bản “${resourceTitle}” ngay bây giờ? Nội dung đã sẵn sàng sẽ được hiển thị công khai.`}
        confirmLabel={publishing ? 'Đang xuất bản…' : 'Xuất bản ngay'}
        loading={publishing}
        onConfirm={confirmPublish}
        onClose={() => setShowPublishDialog(false)}
      />
    </div>
  );
}
