import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Payment clean migration chain', () => {
  it('commits the SEPAY enum value before the boundary migration consumes it', () => {
    const enumPath = resolve(process.cwd(), 'prisma/migrations/20260820015000_add_sepay_payment_method/migration.sql');
    const boundaryPath = resolve(process.cwd(), 'prisma/migrations/20260820020000_add_sepay_payment_boundary/migration.sql');
    expect(existsSync(enumPath)).toBe(true);
    expect(readFileSync(enumPath, 'utf8')).toMatch(/ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'SEPAY'/);
    expect(readFileSync(boundaryPath, 'utf8')).not.toMatch(/ALTER TYPE "PaymentMethod"/);
  });
});
