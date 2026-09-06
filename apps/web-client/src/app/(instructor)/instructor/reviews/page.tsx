import { InstructorPracticalReviewQueue } from '@/components/learning/instructor-practical-review-queue';

export default function InstructorReviewsPage() {
  return (
    <div className="workspace-page">
      <div className="workspace-page-header">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Evidence operations</p>
        <h1 className="workspace-page-title">Practical review</h1>
        <p className="workspace-page-description">Xử lý submission theo rubric và tạo evidence có provenance cho learner.</p>
      </div>
      <InstructorPracticalReviewQueue />
    </div>
  );
}
