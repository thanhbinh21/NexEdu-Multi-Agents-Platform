import { PageHeader } from '@/components/ui/page-header';
import { InstructorPracticalReviewQueue } from '@/components/instructor/reviews/instructor-practical-review-queue';

export default function InstructorReviewsPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Evidence Operations"
        title="Đánh giá bài thực hành"
        description="Xử lý bài nộp (submission) của học viên theo rubric và tạo evidence có provenance xác thực."
        variant="workspace"
      />
      <InstructorPracticalReviewQueue />
    </div>
  );
}
