import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateCreatorLearningPathForSubmission } from '../../packages/types/src/creator-learning-path.js';

const data = JSON.parse(readFileSync(new URL('../../data/demo/creator-catalog.json', import.meta.url), 'utf8'));

describe('portable Creator demo catalog', () => {
  it('has stable identities, unique Content and fictional accounts without secrets', () => {
    expect(data.contents.length).toBeGreaterThanOrEqual(50);
    expect(data.paths.length).toBeGreaterThanOrEqual(15);
    expect(new Set(data.contents.map((c: any) => c.idempotencyKey)).size).toBe(data.contents.length);
    expect(new Set(data.paths.map((p: any) => p.key)).size).toBe(data.paths.length);
    for (const actor of [...data.creators, ...data.learners]) {
      expect(actor.email).toMatch(/^demo-[a-z]+@nexedu\.test$/);
      expect(actor).not.toHaveProperty('password');
      expect(actor).not.toHaveProperty('token');
    }
  });

  it('publishes valid paths with references only to the same Creator and no orphan Content', () => {
    const used = new Set();
    for (const p of data.paths) {
      const document = { ...p.document, stages: p.document.stages.map((s: any) => ({ ...s, entries: s.entries.map((e: any) => {
        const content = data.contents.find((c: any) => c.key === e.contentKey);
        expect(content?.creatorKey).toBe(p.creatorKey);
        used.add(e.contentKey);
        return { id: e.id, kind: 'CONTENT', contentId: content.idempotencyKey, context: e.context };
      }) })) };
      expect(() => validateCreatorLearningPathForSubmission(document)).not.toThrow();
      expect(data.assets[p.coverKey]).toBeDefined();
    }
    expect(used.size).toBe(data.contents.length);
  });

  it('contains readable original articles, guided practice, source attribution and free/paid examples', () => {
    expect(data.contents.some((c: any) => c.priceVnd === 0)).toBe(true);
    expect(data.contents.some((c: any) => c.priceVnd > 0)).toBe(true);
    for (const c of data.contents) {
      expect(c.body.length).toBeGreaterThan(500);
      expect(c.body).toContain('## ');
      expect(c.practice.prompt.length).toBeGreaterThan(25);
      expect(c.practice.solution.length).toBeGreaterThan(25);
      expect(c.source.useBasis).toBe('ORIGINAL_PLATFORM_CONTENT');
      expect(c.source.attribution.length).toBeGreaterThan(20);
      expect(Number.isSafeInteger(c.priceVnd) && c.priceVnd >= 0).toBe(true);
      expect(data.assets[c.coverKey]).toBeDefined();
    }
  });

  it('embeds real 1200×320 PNG covers so seeding needs no scraper or image generator', () => {
    for (const asset of Object.values(data.assets) as any[]) {
      const bytes = Buffer.from(asset.imageBase64, 'base64');
      expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(bytes.readUInt32BE(16)).toBe(1200);
      expect(bytes.readUInt32BE(20)).toBe(320);
      expect(bytes.length).toBeLessThan(10 * 1024 * 1024);
    }
  });

  it('keeps order scenarios on fictional learners and declared paths with explicit synthetic outcomes', () => {
    expect(data.scenarios.length).toBeGreaterThan(10);
    for (const scenario of data.scenarios) {
      expect(data.learners.some((u: any) => u.key === scenario.learnerKey)).toBe(true);
      expect(data.paths.some((p: any) => p.key === scenario.pathKey)).toBe(true);
      expect(['PENDING', 'COMPLETED_SYNTHETIC_TEST_MODE']).toContain(scenario.paymentOutcome);
    }
    expect(new Set(data.scenarios.map((s: any) => `${s.learnerKey}/${s.pathKey}`)).size).toBe(data.scenarios.length);
  });

  it('includes three eligible Creator profiles with no authored Content or paths for onboarding demos', () => {
    const empty = data.creators.filter((c: any) => c.catalogState === 'EMPTY');
    expect(empty).toHaveLength(3);
    for (const creator of empty) {
      expect(data.contents.some((c: any) => c.creatorKey === creator.key)).toBe(false);
      expect(data.paths.some((p: any) => p.creatorKey === creator.key)).toBe(false);
    }
  });

  it('gives each Creator a distinct introduction, specialty and valid original avatar', () => {
    expect(new Set(data.creators.map((c: any) => c.bio)).size).toBe(data.creators.length);
    for (const creator of data.creators) {
      expect(creator.bio.length).toBeGreaterThan(400);
      expect(creator.bio).toMatch(/Hồ sơ demo phát triển/);
      expect(creator.expertise.length).toBeGreaterThan(10);
      expect(creator.specialization.length).toBeGreaterThan(20);
      expect(creator.experienceYears).toBeGreaterThanOrEqual(0);
      const bytes = Buffer.from(data.avatars[creator.key].imageBase64, 'base64');
      expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(bytes.readUInt32BE(16)).toBe(256);
      expect(bytes.readUInt32BE(20)).toBe(256);
    }
  });
});
