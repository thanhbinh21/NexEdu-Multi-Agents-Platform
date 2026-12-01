import { describe, expect, it } from 'vitest';
import { planCreatorContentImport, planCreatorSkillImport } from '../../src/modules/course/domain/creator-skill-composition.js';

const source = {
  course: { id: 'skill-1', title: 'TypeScript cơ bản', instructorId: 'creator-1', creatorResourceKind: 'SKILL', status: 'PUBLISHED' },
  version: {
    id: 'skill-version-1', versionNumber: 2, status: 'PUBLISHED', sourceFingerprint: 'fingerprint-1', price: 0,
    sections: [{ id: 'source-section-1', title: 'Kiểu dữ liệu', order: 0, lessons: [
      { id: 'source-lesson-1', stableLessonKey: 'lesson:source-lesson-1', title: 'Union types', order: 0, type: 'ARTICLE', videoSource: null, mediaAssetId: null, videoUrl: null, content: 'Union types combine values.', duration: 600, isFree: true, completionRule: { type: 'ACKNOWLEDGE' } },
    ] }],
  },
};

const target = {
  courseId: 'course-1', instructorId: 'creator-1', creatorResourceKind: 'COURSE',
  price: 29000, draftPrice: null,
  importedSkills: [],
};

function expectImportErrorCode(run: () => unknown, code: string) {
  let caught: unknown;
  try { run(); } catch (error) { caught = error; }
  expect(caught).toMatchObject({ code });
}

describe('planCreatorSkillImport', () => {
  it('creates a server-derived draft snapshot with fresh target lesson keys', () => {
    let id = 0;
    const plan = planCreatorSkillImport({
      source,
      target,
      replaceExisting: false,
      createId: () => `target-${++id}`,
    });

    expect(plan.sections[0].lessons[0].id).toBe('target-2');
    expect(plan.sections[0].lessons[0].content).toBe('Union types combine values.');
    expect(plan.compositionEntry).toMatchObject({
      sourceSkillId: 'skill-1', sourceVersionId: 'skill-version-1', sourceFingerprint: 'fingerprint-1',
      targetSectionKeys: ['section:target-1'], targetLessonKeys: ['lesson:target-2'],
    });
  });

  it('rejects cross-owner, unpublished and premium-to-free imports', () => {
    expectImportErrorCode(() => planCreatorSkillImport({
      source: { ...source, course: { ...source.course, instructorId: 'other-creator' } }, target, replaceExisting: false, createId: () => 'id',
    }), 'SKILL_OWNER_MISMATCH');
    expectImportErrorCode(() => planCreatorSkillImport({
      source: { ...source, version: { ...source.version, status: 'DRAFT' } }, target, replaceExisting: false, createId: () => 'id',
    }), 'SKILL_VERSION_UNAVAILABLE');
    expectImportErrorCode(() => planCreatorSkillImport({
      source: { ...source, version: { ...source.version, price: 20000 } }, target: { ...target, price: 0 }, replaceExisting: false, createId: () => 'id',
    }), 'PREMIUM_SKILL_REQUIRES_PREMIUM_COURSE');
  });

  it('requires an explicit source-version replacement when a Skill is already included', () => {
    expectImportErrorCode(() => planCreatorSkillImport({
      source,
      target: { ...target, importedSkills: [{ sourceSkillId: 'skill-1', sourceVersionId: 'skill-version-0', targetSectionKeys: ['section:old'] }] },
      replaceExisting: false,
      createId: () => 'id',
    }), 'SKILL_ALREADY_INCLUDED');
  });
});

describe('planCreatorContentImport', () => {
  it('copies a saved private Content document into a revision-bound Course draft snapshot', () => {
    const document = {
      title: 'Private lesson', description: 'A valid description for the private lesson.', priceVnd: 9000,
      lesson: { stableLessonKey: 'lesson:source-lesson', title: 'Private lesson', format: 'ARTICLE' as const, source: { kind: 'TEXT' as const, body: 'Private body.' } },
      attachments: [], practice: [],
    };
    const plan = planCreatorContentImport({
      source: { id: 'content-1', title: document.title, instructorId: 'creator-1', draftRevision: 8, sourceFingerprint: 'fingerprint-8', document },
      target: { instructorId: 'creator-1', creatorResourceKind: 'COURSE', price: 0, draftPrice: null, importedSkills: [] },
      replaceExisting: false,
      createId: (() => { let id = 0; return () => `target-${++id}`; })(),
    });

    expect(plan.sections[0].lessons[0].content).toBe('Private body.');
    expect(plan.sections[0].lessons[0].isFree).toBe(true);
    expect(plan.compositionEntry).toMatchObject({
      sourceKind: 'CONTENT', sourceSkillId: 'content-1', sourceDraftRevision: 8,
      sourceFingerprint: 'fingerprint-8', sourceContentDocument: document,
      targetLessonKeys: ['lesson:target-2'],
    });
  });
});
