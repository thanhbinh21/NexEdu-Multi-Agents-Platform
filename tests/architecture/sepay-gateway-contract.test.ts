import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const kong = fs.readFileSync(path.join(process.cwd(), 'kong.yml'), 'utf8');

describe('SePay gateway exposure contract', () => {
  it('exposes only the POST SePay webhook without authentication', () => {
    expect(kong).toContain('path == "/payment/api/sepay/webhook" and method == "POST"');
    expect(kong).not.toContain('path == "/payment/api/sepay/webhook" and (method == "GET" or method == "POST")');
  });

  it('does not leave public VNPay callback routes after SePay cutover', () => {
    expect(kong).not.toMatch(/\/payment\/api\/vnpay-(?:return|ipn)/i);
  });
});
