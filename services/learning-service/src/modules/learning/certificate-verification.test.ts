import { describe, expect, it, vi } from 'vitest';
import { LearningController } from './learning.controller.js';

describe('public certificate recipient name', () => {
  it.each(['Nguyễn Minh Duy', 'Đặng Thị Ngọc Ánh', 'An'])('preserves the full issued name: %s', async recipientName => {
    const findUnique = vi.fn().mockResolvedValue({ certificateNumber: 'CERT-2026-FULLNAME',
      recipientName, certificateType: 'CREATOR_PATH', status: 'ISSUED' });
    const controller = new LearningController({ certificate: { findUnique } } as never, {} as never);
    const result = await controller.verifyCertificate({ headers: {}, params: { certificateNumber: 'CERT-2026-FULLNAME' } } as never);
    expect(result).toMatchObject({ success: true, data: { recipientName, valid: true } });
    const selection = findUnique.mock.calls[0][0].select;
    expect(selection.recipientName).toBe(true);
    expect(selection.userId).toBeUndefined();
    expect(selection.email).toBeUndefined();
  });

  it('keeps an unknown certificate unavailable', async () => {
    const controller = new LearningController({ certificate: { findUnique: vi.fn().mockResolvedValue(null) } } as never, {} as never);
    expect(await controller.verifyCertificate({ headers: {}, params: { certificateNumber: 'unknown' } } as never))
      .toMatchObject({ success: false, code: 404, data: null });
  });
});
