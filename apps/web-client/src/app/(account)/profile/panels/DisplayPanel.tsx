'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Palette } from 'lucide-react';

export function DisplayPanel() {
  return (
    <Card className="glass-panel rounded-2xl border-white/60 shadow-sm">
      <CardHeader className="p-5 pb-3 md:p-6 md:pb-3">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Palette className="size-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-xl font-bold">Tùy chọn hiển thị</CardTitle>
            <CardDescription className="text-sm font-medium">
              Tùy chỉnh giao diện chưa được hỗ trợ trong phiên bản hiện tại.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 p-5 pt-2 md:p-6 md:pt-2">
        <p className="text-sm leading-6 text-muted-foreground">
          NexEdu hiện dùng giao diện sáng và nội dung tiếng Việt. Mật độ hiển thị theo bố cục của từng trang; chưa có lựa chọn lưu chủ đề, ngôn ngữ, mật độ hoặc chuyển động.
        </p>
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 p-4 text-sm leading-6 text-amber-950" role="status">
          Các lựa chọn cũ từng lưu trong trình duyệt không được áp dụng. Mục này sẽ có điều khiển khi các tùy chọn thật sự có hiệu lực.
        </div>
      </CardContent>
    </Card>
  );
}
