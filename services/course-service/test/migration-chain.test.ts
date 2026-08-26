import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Course clean migration chain', () => {
  it('creates EnrollmentSignal before the versioned migration alters it', () => {
    const baselinePath = resolve(process.cwd(), 'prisma/migrations/20260820005000_course_enrollment_signal_baseline/migration.sql');
    const versionedPath = resolve(process.cwd(), 'prisma/migrations/20260820010000_phase2_course_versions_and_transcript_review/migration.sql');
    expect(existsSync(baselinePath)).toBe(true);
    expect(readFileSync(baselinePath, 'utf8')).toMatch(/CREATE TABLE IF NOT EXISTS "enrollment_signals"/);
    expect(readFileSync(versionedPath, 'utf8')).toMatch(/ALTER TABLE "enrollment_signals" ADD COLUMN/);
  });
});
