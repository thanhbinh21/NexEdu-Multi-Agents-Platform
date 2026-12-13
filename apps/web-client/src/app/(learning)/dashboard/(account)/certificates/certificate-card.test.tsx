import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MyCertificateSummary } from '@/app/actions/learning';
import { CertificateCard } from './certificate-card';

const certificate: MyCertificateSummary = {
  id: 'certificate-id',
  certificateNumber: 'CERT-2026-ABC123',
  certificateType: 'CREATOR_PATH',
  status: 'ISSUED',
  issuedAt: '2026-12-12T18:00:00Z',
  completedAt: '2026-12-11T10:00:00Z',
  creatorPathId: 'path-id',
  creatorPathSlug: 'learning-path',
  creatorPathThumbnailUrl: 'https://cdn.example.test/path-cover.jpg',
  authorName: 'Nguyễn Hà',
  courseTitle: 'Lộ trình dữ liệu',
  course: { id: 'path-id', title: 'Lộ trình dữ liệu' },
  template: null,
};

describe('Learner certificate card', () => {
  it('opens the certificate and shows path artwork, Creator and issue date', () => {
    const html = renderToStaticMarkup(<CertificateCard certificate={certificate} />);
    expect(html).toContain('href="/certificates/CERT-2026-ABC123"');
    expect(html).toContain('aria-label="Xem chứng chỉ Lộ trình dữ liệu"');
    expect(html).toContain('src="https://cdn.example.test/path-cover.jpg"');
    expect(html).toContain('Nguyễn Hà');
    expect(html).toContain('Cấp ngày 13 tháng 12, 2026');
    expect(html).not.toContain('Phiên bản lộ trình');
  });
});
