import { describe, expect, it } from 'vitest';
import type { CareerCapabilities } from '@lms/types';
import { careerProcessingDisclosure } from './personal-career-consent';

const genericDisclosure = 'Nội dung đã được bạn rà soát sẽ được gửi tới nhà cung cấp AI được chọn để phân tích. Hãy xóa thông tin cá nhân hoặc nhạy cảm không cần thiết trước khi đồng ý; dữ liệu đã gửi không thể thu hồi.';
const deepseekDisclosure = 'Nội dung bạn đã rà soát cho chức năng này sẽ được gửi tới đối tác AI được ủy quyền để xử lý.';

describe('career AI consent disclosure', () => {
  it('explains each operation and its accepted backup without showing route identifiers', () => {
    const provider = {
      id: 'deepseek', consentDisclosure: genericDisclosure,
      backupConsentProfile: { provider: 'groq', model: 'hidden-model', profileVersion: 'backup-p1', termsVersion: 'backup-t1',
        disclosure: 'Nội dung bạn đã rà soát được gửi tới Groq để xử lý với chế độ không lưu dữ liệu.' },
    } as CareerCapabilities['provider'];

    const analysis = careerProcessingDisclosure(provider, 'ANALYSIS');
    const generation = careerProcessingDisclosure(provider, 'GENERATION');

    expect(analysis?.primary).toContain('văn bản CV/JD đã rà soát');
    expect(analysis?.backup).toContain('đối tác AI dự phòng');
    expect(generation?.primary).toContain('chỉ kỹ năng bạn đã chọn');
    expect(generation?.primary).toContain('CV/JD gốc, ghi chú riêng và tên lộ trình không được gửi');
    expect(JSON.stringify([analysis, generation])).not.toMatch(/deepseek|groq|hidden-model/i);
  });

  it('explains the configured Groq and DeepSeek profiles for both operations', () => {
    const groq = {
      id: 'groq', model: 'hidden-groq-model', profileVersion: 'groq-p1', consentTermsVersion: 'groq-terms',
      consentDisclosure: 'Nội dung bạn đã rà soát được gửi tới Groq để xử lý với chế độ không lưu dữ liệu.',
    } as CareerCapabilities['provider'];
    const deepseek = {
      id: 'deepseek', model: 'hidden-deepseek-model', profileVersion: 'deepseek-p1', consentTermsVersion: 'deepseek-terms',
      consentDisclosure: deepseekDisclosure,
    } as CareerCapabilities['provider'];
    const analysis = careerProcessingDisclosure({ ...groq, backupConsentProfile: {
      provider: 'deepseek', model: 'hidden-deepseek-model', profileVersion: 'deepseek-backup-p1',
      termsVersion: 'deepseek-backup-terms', disclosure: deepseekDisclosure,
    } }, 'ANALYSIS');
    const generation = careerProcessingDisclosure({ ...deepseek, backupConsentProfile: {
      provider: 'groq', model: 'hidden-groq-model', profileVersion: 'groq-backup-p1',
      termsVersion: 'groq-backup-terms', disclosure: groq.consentDisclosure,
    } }, 'GENERATION');

    expect(analysis?.primary).toContain('chế độ không lưu');
    expect(analysis?.backup).toContain('không nêu thời hạn lưu trữ');
    expect(generation?.primary).toContain('không nêu thời hạn lưu trữ');
    expect(generation?.backup).toContain('chế độ không lưu');
    expect(JSON.stringify([analysis, generation])).not.toMatch(/deepseek|groq|hidden-(?:deepseek|groq)-model/i);
  });

  it('describes only recognized terms and fails closed for unknown primary or backup disclosures', () => {
    const primary = { id: 'deepseek', consentDisclosure: genericDisclosure } as CareerCapabilities['provider'];
    expect(careerProcessingDisclosure(primary, 'ANALYSIS')?.primary).toContain('không nêu thời hạn lưu trữ');
    expect(careerProcessingDisclosure({ ...primary, consentDisclosure: 'Unreviewed terms' }, 'ANALYSIS')).toBeNull();
    expect(careerProcessingDisclosure({ ...primary, backupConsentProfile: {
      provider: 'groq', model: 'hidden-model', profileVersion: 'backup-p1', termsVersion: 'backup-t1', disclosure: 'Unreviewed terms',
    } }, 'ANALYSIS')).toBeNull();
  });
});
