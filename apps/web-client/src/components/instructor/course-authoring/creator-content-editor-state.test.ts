import { describe, expect, it } from 'vitest';
import { CreatorContentPracticeSchema } from '@lms/types';
import { buildContentDocument, contentEditorValues, practiceIsSaved, practiceMatchesSnapshot } from './creator-content-editor-state';
import type { CourseDto, LessonDto } from '@/app/actions/instructor/types';

const lesson = { id: 'd19f54a4-b8da-40a3-9d84-1b152f7cbcf4', title: 'Old lesson', content: 'Existing article' } as LessonDto;
const course = { title: 'Existing Content', description: 'Existing description', level: 'BEGINNER', authoringDraft: { creatorContentFormat: 'ARTICLE' } } as CourseDto;

describe('Content editor document contract', () => {
  it('restores pending metadata edits on an already published Content', () => {
    const published = { ...course, status: 'PUBLISHED' as const, authoringDraft: { ...course.authoringDraft!, metadata: { title: 'Pending title', description: 'Pending description', level: 'ADVANCED' as const } } };
    expect(contentEditorValues(published, lesson)).toMatchObject({ title: 'Pending title', description: 'Pending description', level: 'ADVANCED' });
  });
  it('requires the primary source before final save and returns field errors', () => {
    const values = { ...contentEditorValues(), title: 'Valid title', description: 'Valid description', format: 'ARTICLE' as const };
    const result = buildContentDocument(values, lesson.id, []);
    expect(result.document).toBeNull();
    expect(result.errors.body).toBeTruthy();
  });

  it('loads legacy text and writes edited titles without adding a category or price', () => {
    const values = contentEditorValues(course, lesson);
    values.title = 'Updated Content';
    const result = buildContentDocument(values, lesson.id, []);
    expect(result.errors).toEqual({});
    expect(result.document?.lesson).toMatchObject({ title: 'Updated Content', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Existing article' } });
    expect(result.document).not.toHaveProperty('categoryId');
    expect(result.document).not.toHaveProperty('priceVnd');
  });

  it('preserves historical practice materials and rejects blank success criteria', () => {
    const values = contentEditorValues(course, lesson);
    const practice = { key: 'practice-one', title: 'Practice title', prompt: 'Practice prompt', successCriteria: ['   '], order: 0, starterMaterials: [] };
    expect(buildContentDocument(values, lesson.id, [practice]).document).toBeNull();
    const valid = { ...practice, successCriteria: ['A clear result'], starterMaterials: [{ title: 'Legacy file', mediaAssetId: lesson.id }] };
    expect(buildContentDocument(values, lesson.id, [valid]).document?.practice[0].starterMaterials).toEqual(valid.starterMaterials);
  });

  it('treats changed practice content as unsaved but ignores display renumbering', () => {
    const saved = { key: 'practice-one', title: 'Practice title', prompt: 'Practice prompt', successCriteria: ['A clear result'], order: 1, starterMaterials: [] };
    expect(practiceIsSaved({ ...saved, order: 0 }, [saved])).toBe(true);
    expect(practiceIsSaved({ ...saved, prompt: 'Changed prompt' }, [saved])).toBe(false);
    expect(practiceIsSaved(saved, [])).toBe(false);
  });

  it('uses the same normalized comparison for saved badges and the final-save gate', () => {
    const current = {
      order: 0,
      starterMaterials: [],
      successCriteria: [' A clear result '],
      prompt: ' Practice prompt ',
      title: ' Practice title ',
      key: 'practice-one',
    };
    const parsedSnapshot = CreatorContentPracticeSchema.parse({
      key: current.key,
      title: current.title,
      prompt: current.prompt,
      successCriteria: current.successCriteria,
      starterMaterials: current.starterMaterials,
      order: 1,
    });

    expect(practiceMatchesSnapshot(current, parsedSnapshot)).toBe(true);
    expect(practiceIsSaved(current, [parsedSnapshot])).toBe(true);
  });
});
