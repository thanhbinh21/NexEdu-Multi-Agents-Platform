import type { AiHarnessProjection } from '@lms/types';

const messages = {
  RUNNING: 'Đang sử dụng dịch vụ dự phòng để tiếp tục yêu cầu của bạn.',
  COMPLETED: 'Nội dung AI được tạo bằng dịch vụ dự phòng.',
  FAILED: 'Chưa thể hoàn tất yêu cầu. Bạn có thể tiếp tục học và quay lại sau.',
} as const;

export function InferenceRecoveryStatus({ recovery }: { recovery?: AiHarnessProjection['inferenceRecovery'] }) {
  if (!recovery) return null;
  return <p role="status" className="text-xs text-muted-foreground">{messages[recovery.state]}</p>;
}
