export function learningGoalLabel(goal: string): string {
  return ({ FOUNDATION: 'Xây nền tảng', INTERVIEW: 'Ôn chủ đề phỏng vấn', TECHNOLOGY_UPDATE: 'Tìm hiểu công nghệ' } as Record<string, string>)[goal] ?? 'Mục tiêu học tập';
}

export function learningLifecycleLabel(status: string): string {
  return ({ ACTIVE: 'Đang học', COMPLETED: 'Đã hoàn thành', ARCHIVED: 'Đã lưu trữ', PAUSED: 'Tạm dừng', SUPERSEDED: 'Đã thay thế', PUBLISHED: 'Đã phát hành', RETIRED: 'Ngừng nhận người học mới', WITHDRAWN: 'Đã rút', UNAVAILABLE: 'Không khả dụng', PERSONALIZED: 'Mẫu gốc chỉ là tham chiếu' } as Record<string, string>)[status] ?? 'Chưa xác định trạng thái';
}
