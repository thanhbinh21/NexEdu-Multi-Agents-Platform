'use client';

import { BookOpenCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Props = {
  unitId: string;
  expectedUserId?: string;
};

/** S5 learner assistance is source-level SAFE-OFF until exact claim-to-source support is accepted. */
export function UnitAssistancePanel(props: Props) {
  return (
    <section data-unit-id={props.unitId} className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-white p-5 shadow-sm" aria-labelledby="unit-assistance-title">
      <div>
        <h2 id="unit-assistance-title" className="text-base font-bold text-slate-900">Hỗ trợ đọc Unit</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Trả lời AI kèm trích dẫn hiện chưa khả dụng. Đọc nội dung Unit bên dưới và mở nguồn tham khảo trực tiếp để tự đối chiếu.
        </p>
      </div>
      <Button asChild type="button" className="self-start">
        <a href="#mental-model-title"><BookOpenCheck className="mr-2 size-4" aria-hidden="true" />Đọc nội dung Unit</a>
      </Button>
    </section>
  );
}
