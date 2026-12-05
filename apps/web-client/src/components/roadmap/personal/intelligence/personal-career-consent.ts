import type { CareerCapabilities } from '@lms/types';

type Provider = CareerCapabilities['provider'];
type Purpose = 'ANALYSIS' | 'GENERATION';

const CAREER_DISCLOSURES = new Set([
  'Nội dung đã được bạn rà soát và ẩn thông tin cá nhân sẽ được gửi tới đối tác AI được NexEdu ủy quyền để phân tích kỹ năng và đề xuất lộ trình. Hãy xóa thông tin nhạy cảm không cần thiết trước khi đồng ý; dữ liệu đã gửi không thể thu hồi.',
  'Nội dung đã được bạn rà soát sẽ được gửi tới nhà cung cấp AI được chọn để phân tích. Hãy xóa thông tin cá nhân hoặc nhạy cảm không cần thiết trước khi đồng ý; dữ liệu đã gửi không thể thu hồi.',
]);
const GROQ_ZDR_DISCLOSURE = 'Nội dung bạn đã rà soát được gửi tới Groq để xử lý với chế độ không lưu dữ liệu.';
const DEEPSEEK_AUTHORIZED_PROCESSING_DISCLOSURE = 'Nội dung bạn đã rà soát cho chức năng này sẽ được gửi tới đối tác AI được ủy quyền để xử lý.';

function explainDisclosure(providerId: string | undefined, disclosure: string | undefined): string | null {
  if (!disclosure) return null;
  if (CAREER_DISCLOSURES.has(disclosure.trim())) {
    return 'Nội dung đã rà soát được gửi tới đối tác AI được NexEdu ủy quyền để xử lý. Điều khoản hiện hành không nêu thời hạn lưu trữ tại đối tác; dữ liệu đã gửi không thể thu hồi. Hãy xóa thông tin nhạy cảm không cần thiết trước khi tiếp tục.';
  }
  if (providerId === 'groq' && disclosure.trim() === GROQ_ZDR_DISCLOSURE) {
    return 'Đối tác AI xử lý nội dung đã rà soát theo chế độ không lưu nội dung gửi đến. Hãy kiểm tra và xóa thông tin nhạy cảm không cần thiết trước khi tiếp tục.';
  }
  if (providerId === 'deepseek' && disclosure.trim() === DEEPSEEK_AUTHORIZED_PROCESSING_DISCLOSURE) {
    return 'Nội dung đã rà soát sẽ được gửi tới đối tác AI được NexEdu ủy quyền để xử lý. Điều khoản hiện hành không nêu thời hạn lưu trữ tại đối tác; hãy xóa thông tin nhạy cảm không cần thiết trước khi tiếp tục.';
  }
  return null;
}

export function careerProcessingDisclosure(provider: Provider, purpose: Purpose): { primary: string; backup?: string } | null {
  const primary = explainDisclosure(provider.id, provider.consentDisclosure);
  if (!primary) return null;
  const backupProfile = provider.backupConsentProfile;
  const backup = backupProfile ? explainDisclosure(backupProfile.provider, backupProfile.disclosure) : undefined;
  if (backupProfile && !backup) return null;

  const scope = purpose === 'ANALYSIS'
    ? 'Phân tích: văn bản CV/JD đã rà soát được gửi sau khi NexEdu ẩn các thông tin liên hệ thông dụng. Việc ẩn này không bảo đảm loại bỏ mọi thông tin cá nhân.'
    : 'Tạo gợi ý: chỉ kỹ năng bạn đã chọn và dữ kiện công khai đã xác thực được gửi. CV/JD gốc, ghi chú riêng và tên lộ trình không được gửi ở bước này.';
  return {
    primary: `${scope} ${primary}`,
    ...(backup ? { backup: `${scope} Nếu đối tác chính không sẵn sàng, đối tác AI dự phòng có thể nhận dữ liệu trên theo điều khoản riêng: ${backup}` } : {}),
  };
}
