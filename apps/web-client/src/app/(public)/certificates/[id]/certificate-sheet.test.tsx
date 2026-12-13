import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CertificateDetail } from '@/app/actions/learning';
import { CertificateSheet } from './certificate-sheet';

const certificate: CertificateDetail = {
  certificateNumber: 'CERT-2026-ABC123', certificateType: 'COURSE', status: 'ISSUED', valid: true,
  recipientName: 'Mai Anh', courseTitle: 'Cấu trúc dữ liệu', authorName: 'Nguyễn Hà',
  completedAt: '2026-12-11T10:00:00Z', issuedAt: '2026-12-12T18:00:00Z',
  revokedAt: null, courseId: 'course', courseVersionId: 'version', creatorPathRevision: null,
};

describe('NexEdu certificate sheet', () => {
  it('shows only the learner, completed resource, Creator, issue date and verification address', () => {
    const html = renderToStaticMarkup(<CertificateSheet cert={certificate} />);
    for (const text of ['/nexedu-logo.svg', 'NexEdu', 'CHỨNG CHỈ HOÀN THÀNH', 'Mai Anh', 'Cấu trúc dữ liệu',
      'Tác giả', 'Nguyễn Hà', '13 tháng 12, 2026', 'CERT-2026-ABC123',
      'href="https://nexedu.click/certificates/CERT-2026-ABC123"']) {
      expect(html).toContain(text);
    }
    for (const text of ['Ngày hoàn thành', 'Phiên bản lộ trình', 'courseVersionId', 'Còn hiệu lực']) {
      expect(html).not.toContain(text);
    }
  });

  it('keeps the Creator field and omits course version for a legacy path certificate', () => {
    const html = renderToStaticMarkup(<CertificateSheet cert={{
      ...certificate, certificateType: 'CREATOR_PATH', creatorPathRevision: 0,
      status: 'REVOKED', valid: false, authorName: null,
    }} />);
    expect(html).toContain('lộ trình');
    expect(html).toContain('CERT-2026-ABC123');
    expect(html).not.toContain('Phiên bản lộ trình');
    expect(html).toContain('Tác giả / Creator');
    expect(html).toContain('Chưa cập nhật');
  });
});
