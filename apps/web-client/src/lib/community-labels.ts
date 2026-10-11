const TOPIC_LABELS: Record<string, string> = {
  REQUEST_RACE: 'Xử lý yêu cầu bất đồng bộ', WEB_API_REQUEST_RACE: 'HTTP & xử lý bất đồng bộ',
  PROGRAMMING: 'Nền tảng lập trình', WEB: 'Phát triển Web', HTTP_API: 'HTTP & API',
  JAVA: 'Java', DATABASE: 'Cơ sở dữ liệu', GIT: 'Git & làm việc nhóm',
  SYSTEMS: 'Hệ thống & vận hành', TECHNOLOGY: 'Cập nhật công nghệ', LEARNING_PATH: 'Học theo lộ trình',
  BACKEND: 'Phát triển Backend', TESTING: 'Kiểm thử', LEARNING: 'Học theo lộ trình', COMMUNITY: 'Cộng đồng',
  'HTTP-API': 'HTTP & API', 'GIT-ENGINEERING': 'Git & làm việc nhóm', OPERATIONS: 'Hệ thống & vận hành',
  'TECHNOLOGY-UPDATES': 'Cập nhật công nghệ', 'LEARNING-PATHS': 'Học theo lộ trình',
};

export function communityTopicLabel(key: string) {
  return TOPIC_LABELS[key.toUpperCase()] || key;
}

export function isDemoThread(thread: { id: string; tags: string[] }) {
  return thread.id.startsWith('pre-m6-demo-') || thread.id.startsWith('nexedu-canonical-community-') || thread.tags.includes('development-demo');
}
