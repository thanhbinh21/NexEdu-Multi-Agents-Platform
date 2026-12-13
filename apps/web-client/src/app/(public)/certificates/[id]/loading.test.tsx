import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import CertificateDetailLoading from './loading';

vi.mock('@/components/shared/shared-navbar', () => ({
  SharedNavbar: () => <header>NexEdu</header>,
}));
vi.mock('@/components/shared/shared-footer', () => ({
  SharedFooter: () => null,
}));

describe('Certificate detail route loading state', () => {
  it('uses the public NexEdu shell while verification is loading', () => {
    const html = renderToStaticMarkup(<CertificateDetailLoading />);
    expect(html).toContain('NexEdu');
    expect(html).toContain('Đang xác minh chứng chỉ...');
    expect(html).toContain('animate-spin');
  });
});
