export type CreatorWorkGroup = 'qa' | 'paths' | 'content' | 'practice';
export interface CreatorWorkItem {
  id: string; title: string; detail: string; group: CreatorWorkGroup; state: string;
  priority: 'HIGH' | 'NORMAL'; href: string; createdAt: string;
}
export interface CreatorWorkSource { group: CreatorWorkGroup; label: string; ok: boolean; total: number; truncated?: boolean }
export interface CreatorWorkSnapshot { items: CreatorWorkItem[]; sources: CreatorWorkSource[]; capturedAt: string }
export const creatorWorkLabels: Record<CreatorWorkGroup, string> = { qa: 'Hỏi & Đáp', paths: 'Góp ý lộ trình', content: 'Nội dung cần sửa', practice: 'Bài thực hành' };
