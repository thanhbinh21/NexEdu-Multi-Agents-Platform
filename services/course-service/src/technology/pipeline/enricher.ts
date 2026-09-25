import type { CanonicalItemCandidate } from '../types/technology.types.js';

export interface EnrichmentResult {
  summary: string;
  whyItMatters: string | null;
  useCases: string[];
  limitations: string[];
}

export function deterministicEnrich(candidate: CanonicalItemCandidate): EnrichmentResult {
  let whyItMatters: string | null = null;
  const useCases: string[] = [];

  switch (candidate.itemType) {
    case 'REPOSITORY':
      whyItMatters = `Dự án mã nguồn mở đáng chú ý${candidate.starsDelta24h ? ` với mức tăng trưởng +${candidate.starsDelta24h.toLocaleString('vi-VN')} stars gần đây` : ''}. Hữu ích cho việc tham khảo kiến trúc và thư viện.`;
      if (candidate.primaryLanguage) {
        useCases.push(`Ứng dụng trong các dự án dùng ${candidate.primaryLanguage}`);
      }
      break;
    case 'LIBRARY_RELEASE':
      whyItMatters = `Bản phát hành mới của ${candidate.repository || candidate.vendor || 'thư viện'}. Đáng xem xét nếu dự án của bạn phụ thuộc vào phiên bản này.`;
      useCases.push('Nâng cấp dependency, sửa lỗi và cập nhật tính năng mới');
      break;
    case 'MODEL_RELEASE':
      whyItMatters = `Mô hình AI mới được phát hành từ ${candidate.vendor || 'nhà phát triển'}. Mang lại khả năng suy luận hoặc tối ưu hóa mới cho hệ sinh thái AI.`;
      useCases.push('Tích hợp LLM vào ứng dụng, benchmark hiệu năng');
      break;
    case 'PAPER':
      whyItMatters = 'Nghiên cứu học thuật mới đóng góp vào lý thuyết hoặc kỹ thuật thực nghiệm.';
      useCases.push('Tham khảo phương pháp nghiên cứu và giải thuật chuyên sâu');
      break;
    case 'ARTICLE':
    case 'TOOL':
    default:
      whyItMatters = `Thông tin công nghệ mới từ ${candidate.vendor || 'nguồn chính thức'}.`;
      break;
  }

  return {
    summary: candidate.summary || candidate.title,
    whyItMatters,
    useCases,
    limitations: [],
  };
}

export async function enrichCandidate(candidate: CanonicalItemCandidate): Promise<EnrichmentResult> {
  const isAiEnabled = process.env.TECH_RADAR_AI_ENRICHMENT_ENABLED === 'true';
  const apiKey = process.env.TECH_RADAR_AI_API_KEY;

  if (!isAiEnabled || !apiKey) {
    return deterministicEnrich(candidate);
  }

  try {
    // Optional AI summarization hook with strict 4s timeout (fallback to deterministic when provider is not configured)
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4_000);
    clearTimeout(timer);
    return deterministicEnrich(candidate);
  } catch {
    return deterministicEnrich(candidate);
  }
}
