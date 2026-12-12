import { PageHeader } from '@/components/ui/page-header';
import { InstructorPracticalReviewQueue } from '@/components/instructor/reviews/instructor-practical-review-queue';
import { CreatorPracticeReviewQueue } from '@/components/instructor/reviews/creator-practice-review-queue';

export default async function InstructorReviewsPage({ searchParams }: { searchParams: Promise<{ submissionId?: string }> }) {
  const { submissionId } = await searchParams;
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Creator Studio"
        title="Bài nộp thực hành"
        description="Xem bài làm, phản hồi đạt hoặc cần làm lại và ghi chú cho học viên."
        variant="workspace"
      />
      <CreatorPracticeReviewQueue initialSubmissionId={submissionId} />
      <details id="rubric-reviews" className="rounded-2xl border border-slate-200 bg-white/70 p-4 sm:p-5">
        <summary className="cursor-pointer text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Hàng chờ đánh giá theo rubric</summary>
        <p className="mt-2 text-sm text-muted-foreground">Các bài tập đã tạo theo quy trình đánh giá cũ vẫn được xử lý trong hàng chờ này.</p>
        <div className="mt-4"><InstructorPracticalReviewQueue /></div>
      </details>
    </div>
  );
}
