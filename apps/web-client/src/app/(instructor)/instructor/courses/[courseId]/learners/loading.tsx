import { Loader2 } from 'lucide-react';

export default function InstructorCourseLearnersLoading() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
      <Loader2 className="size-8 animate-spin text-primary" />
      <p className="text-sm font-medium text-muted-foreground">Đang tải báo cáo học viên...</p>
    </div>
  );
}
