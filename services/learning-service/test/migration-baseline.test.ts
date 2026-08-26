import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const baselinePath = resolve(
  process.cwd(),
  'prisma/migrations/20260418000000_learning_legacy_baseline/migration.sql',
);

describe('Learning clean migration baseline', () => {
  it('creates the legacy owner tables required by later additive migrations', () => {
    expect(existsSync(baselinePath)).toBe(true);
    const sql = readFileSync(baselinePath, 'utf8');
    for (const required of [
      'CREATE TABLE IF NOT EXISTS "enrollments"',
      'CREATE TABLE IF NOT EXISTS "lesson_progress"',
      'CREATE TABLE IF NOT EXISTS "certificates"',
      'CREATE TABLE IF NOT EXISTS "failed_events"',
    ]) expect(sql).toContain(required);
  });

  it('is safe when an already-migrated database discovers the predecessor later', () => {
    const sql = readFileSync(baselinePath, 'utf8');
    expect(sql).toContain('duplicate_object');
    expect(sql).toMatch(/CREATE (UNIQUE )?INDEX IF NOT EXISTS/g);
    expect(sql).not.toMatch(/DROP TABLE|DROP COLUMN|TRUNCATE|DELETE FROM/i);
  });
});
