import { PageHeader } from '@/components/ui/page-header';
import { InstructorPracticalReviewQueue } from '@/components/instructor/reviews/instructor-practical-review-queue';

export default function InstructorReviewsPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Creator Studio"
        title="Đánh giá bài thực hành"
        description="Xem bài nộp của học viên và phản hồi theo tiêu chí đánh giá."
        variant="workspace"
      />
      <InstructorPracticalReviewQueue />
    </div>
  );
}
