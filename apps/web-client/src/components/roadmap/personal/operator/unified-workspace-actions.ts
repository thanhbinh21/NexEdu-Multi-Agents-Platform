import { FileSearch, GraduationCap, MessageCircle, Route } from 'lucide-react';
import type { UnifiedWorkspaceEntryAction } from './agent-workspace-state';

export const unifiedWorkspaceActions = {
  chat: { label: 'Hỏi đáp', description: 'Trao đổi về kiến thức công nghệ', Icon: MessageCircle },
  roadmap: { label: 'Tạo lộ trình', description: 'Chia mục tiêu thành các mốc học', Icon: Route },
  analysis: { label: 'Phân tích', description: 'Chọn nội dung cần phân tích', Icon: FileSearch },
  study: { label: 'Ôn tập', description: 'Ôn theo mục tiêu hoặc nguồn đã chọn', Icon: GraduationCap },
} satisfies Record<UnifiedWorkspaceEntryAction, { label: string; description: string; Icon: typeof MessageCircle }>;

export const unifiedWorkspaceActionOrder: UnifiedWorkspaceEntryAction[] = ['chat', 'roadmap', 'analysis', 'study'];

export function unifiedWorkspaceActionForTask(kind: string): UnifiedWorkspaceEntryAction {
  return kind === 'STUDY_COACH' || kind === 'STUDY_SESSION' ? 'study'
    : kind === 'KNOWLEDGE_ANALYST' || kind === 'ARTIFACT' ? 'analysis'
      : kind === 'ROADMAP_WORKFLOW' || kind === 'LEGACY_OPERATOR' ? 'roadmap'
        : 'chat';
}
