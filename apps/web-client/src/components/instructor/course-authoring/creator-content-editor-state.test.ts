import { describe, expect, it } from 'vitest';
import { CreatorContentPracticeSchema } from '@lms/types';
import {
  buildContentDocument,
  CONTENT_WIZARD_STEPS,
  contentEditorValues,
  findFirstInvalidStep,
  formatFileSizeVi,
  formatVideoFormatLabel,
  getContentStepStatuses,
  normalizeContentWizardStep,
  practiceIsSaved,
  practiceMatchesSnapshot,
  validateContentStep,
} from './creator-content-editor-state';
import type { CourseDto, LessonDto } from '@/app/actions/instructor/types';

const lesson = { id: 'd19f54a4-b8da-40a3-9d84-1b152f7cbcf4', title: 'Old lesson', content: 'Existing article' } as LessonDto;
const course = { title: 'Existing Content', description: 'Existing description', level: 'BEGINNER', authoringDraft: { creatorContentFormat: 'ARTICLE' } } as CourseDto;

describe('Content editor document contract', () => {
  it('restores partial input over previously published metadata without permitting publication', () => {
    const values = { ...contentEditorValues(), title: 'A', youtubeUrl: 'https://you' };
    const partial = { ...course, authoringDraft: { ...course.authoringDraft!, creatorContentPartial: { values, practices: [] } } };
    expect(contentEditorValues(partial, lesson)).toEqual(values);
    expect(buildContentDocument(values, lesson.id, []).document).toBeNull();
  });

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

  it('preserves historical practice materials and allows blank success criteria', () => {
    const values = contentEditorValues(course, lesson);
    const practice = { key: 'practice-one', title: 'Practice title', prompt: 'Practice prompt', successCriteria: ['   '], order: 0, starterMaterials: [] };
    expect(buildContentDocument(values, lesson.id, [practice]).document?.practice[0].successCriteria).toEqual([]);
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

describe('5-step Content wizard state and validation', () => {
  it('defines the 5 wizard steps in the required order', () => {
    expect(CONTENT_WIZARD_STEPS.map((step) => [step.id, step.title])).toEqual([
      [1, 'Thông tin cơ bản'],
      [2, 'Nội dung chính'],
      [3, 'PDF đính kèm'],
      [4, 'Bài thực hành'],
      [5, 'Transcript / Script'],
    ]);
  });

  it('normalizes step parameters safely within 1..5', () => {
    expect(normalizeContentWizardStep('3')).toBe(3);
    expect(normalizeContentWizardStep('0')).toBe(1);
    expect(normalizeContentWizardStep('99')).toBe(5);
    expect(normalizeContentWizardStep('invalid')).toBe(1);
  });

  it('validates each wizard step independently and identifies the first invalid step', () => {
    const empty = contentEditorValues();
    expect(validateContentStep(1, empty, [], [])).toEqual({
      valid: false,
      errors: {
        title: 'Tên Content cần từ 3 đến 150 ký tự hợp lệ.',
        description: 'Mô tả cần từ 10 đến 4.000 ký tự hợp lệ.',
      },
    });
    expect(findFirstInvalidStep(empty, [], [])).toBe(1);

    const withBasics = { ...empty, title: 'Video bài học HTTP', description: 'Giải thích luồng HTTP request và response.' };
    expect(validateContentStep(1, withBasics, [], []).valid).toBe(true);
    expect(validateContentStep(2, withBasics, [], []).errors.video).toBeTruthy();
    expect(findFirstInvalidStep(withBasics, [], [])).toBe(2);

    const withVideo = { ...withBasics, mediaAssetId: lesson.id };
    expect(findFirstInvalidStep(withVideo, [], [])).toBeNull();

    const unsavedPractice = { key: 'p1', title: 'Lab 1', prompt: 'Do lab 1 carefully', successCriteria: ['Pass'], order: 0, starterMaterials: [] };
    expect(findFirstInvalidStep(withVideo, [unsavedPractice], [])).toBe(4);
    expect(findFirstInvalidStep(withVideo, [unsavedPractice], [unsavedPractice], true)).toBe(5);
  });

  it('computes step completion statuses for Video and Article formats', () => {
    const videoValues = {
      ...contentEditorValues(),
      title: 'Bài học Video',
      description: 'Mô tả chi tiết bài học Video.',
      format: 'VIDEO' as const,
      mediaAssetId: lesson.id,
      attachments: [{ title: 'Tài liệu', filename: 'guide.pdf', mediaAssetId: lesson.id }],
    };
    expect(getContentStepStatuses(videoValues, [], [], false, true)).toEqual({
      1: 'complete',
      2: 'complete',
      3: 'complete',
      4: 'optional',
      5: 'complete',
    });

    const articleValues = {
      ...videoValues,
      format: 'ARTICLE' as const,
      articleSource: 'TEXT' as const,
      body: 'Nội dung bài đọc hợp lệ.',
      attachments: [],
    };
    expect(getContentStepStatuses(articleValues, [], [], false, false)).toEqual({
      1: 'complete',
      2: 'complete',
      3: 'optional',
      4: 'optional',
      5: 'not_applicable',
    });
  });

  it('formats file sizes and video format labels clearly for Vietnamese UI', () => {
    expect(formatFileSizeVi(512)).toBe('512 B');
    expect(formatFileSizeVi(2048)).toBe('2 KB');
    expect(formatFileSizeVi(3.5 * 1024 * 1024)).toBe('3,5 MB');
    expect(formatVideoFormatLabel('video/mp4', 'demo.mp4')).toBe('MP4 (video/mp4)');
    expect(formatVideoFormatLabel('', 'lesson.mov')).toBe('MOV');
  });
});
