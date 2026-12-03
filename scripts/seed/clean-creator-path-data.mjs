import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

export function seedUuid(value) {
  const bytes = createHash('sha256').update(value).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const creatorId = key => `nexedu-clean-creator-${key}`;
export const contentId = (dataset, key) => seedUuid(`${dataset.datasetId}:content:${key}`);
export const lessonId = (dataset, key) => seedUuid(`${dataset.datasetId}:lesson:${key}`);
const unique = (rows, key, label) => assert.equal(new Set(rows.map(row => row[key])).size, rows.length, `${label}: duplicate ${key}`);

export function validateCreatorPathSeed(data) {
  assert(data?.schemaVersion === 1 && data.datasetId === 'nexedu-clean-creator-paths-v1', 'Unsupported Creator Path JSON.');
  assert(!Object.hasOwn(data, 'courses'), 'Seed source must use creatorPaths and private contents.');
  assert(data.creators.length >= 12 && data.creators.length <= 15, 'Expected 12–15 Creators.');
  assert(data.creatorPaths.length >= 40 && data.creatorPaths.length <= 60, 'Expected 40–60 Creator Paths.');
  for (const key of ['key', 'email', 'username', 'slug']) unique(data.creators, key, 'Creators');
  unique(data.contents, 'key', 'Contents');
  unique(data.creatorPaths, 'key', 'Creator Paths');
  const creators = new Map(data.creators.map(row => [row.key, row]));
  for (const creator of data.creators) {
    assert(creator.email.endsWith('@nexedu.test') && creator.bio.length >= 100 && creator.headline && creator.professionalProfile, 'Incomplete fictional Creator.');
  }
  const contents = new Map(data.contents.map(row => [row.key, row]));
  for (const content of data.contents) {
    assert(creators.has(content.creatorKey) && ['ARTICLE', 'VIDEO'].includes(content.format), 'Invalid private Content.');
    if (content.format === 'ARTICLE') assert(content.body.length >= 120 && content.body.length <= 100000, 'Invalid private Article.');
    else {
      assert(content.source?.kind === 'YOUTUBE' && /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(content.source.url), 'Invalid video source.');
      assert(content.provenance?.pageUrl?.startsWith('https://ocw.mit.edu/') && content.provenance.instructor && content.provenance.licenseUrl, 'Video attribution is required.');
      assert(content.priceVnd === 0, 'Noncommercial sourced video must remain free.');
    }
    assert(Number.isSafeInteger(content.priceVnd) && content.priceVnd >= 0 && content.durationSeconds > 0, 'Invalid Content price/duration.');
  }
  const validateStages = (item, stages) => {
    assert(stages.length >= 4 && stages.length <= 8, 'Expected 4–8 stages.');
    const ids = [];
    for (const stage of stages) {
      ids.push(stage.id);
      assert(stage.entries.length >= 3 && stage.entries.length <= 6, 'Expected 3–6 Content entries per stage.');
      for (const entry of stage.entries) {
        ids.push(entry.id);
        const content = contents.get(entry.contentKey);
        assert(content && content.creatorKey === item.creatorKey, 'Creator can only use their own private Content.');
        assert(entry.context?.trim(), 'Content context is required.');
      }
    }
    assert.equal(new Set(ids).size, ids.length, 'Stage/entry keys must be unique within a Path.');
  };
  for (const item of data.creatorPaths) {
    assert(creators.has(item.creatorKey) && ['DRAFT', 'ARCHIVED', 'PUBLISHED'].includes(item.targetState), 'Invalid Creator Path owner/state.');
    validateStages(item, item.stages);
    for (const revision of item.revisions) validateStages(item, revision.stages);
    const refs = new Set(item.stages.flatMap(stage => stage.entries.map(entry => entry.contentKey)));
    assert.equal([...refs].reduce((sum, key) => sum + contents.get(key).priceVnd, 0), item.priceVnd, 'Path listing price must equal referenced Content prices.');
  }
  const published = data.creatorPaths.filter(item => item.targetState === 'PUBLISHED').length;
  assert(published / data.creatorPaths.length >= .6 && published / data.creatorPaths.length <= .7, 'Published target share must be 60–70%.');
  for (const asset of data.assets) {
    assert(asset.sourcePath.startsWith('data/creator-paths/assets/') && asset.publicPath.startsWith('/demo/clean-content/') && !asset.sourcePath.includes('..') && !asset.publicPath.includes('..'), 'Assets must live under data with scoped public copies.');
  }
  return data;
}

export function privateContentDocument(data, content) {
  const id = lessonId(data, content.key);
  return {
    title: content.title, description: content.description, priceVnd: content.priceVnd,
    lesson: { stableLessonKey: `lesson:${id}`, title: content.title, format: content.format,
      source: content.format === 'VIDEO' ? content.source : { kind: 'TEXT', body: content.body } },
    attachments: [], practice: content.practice,
  };
}

export function pathDocument(data, item, stages = item.stages) {
  return {
    schemaVersion: 2, learningMode: item.learningMode,
    title: item.title, description: item.description, goal: item.goal, targetAudience: item.targetAudience,
    prerequisites: item.prerequisites, estimatedHours: item.estimatedHours,
    stages: stages.map(stage => ({ ...stage, entries: stage.entries.map(({ contentKey, ...entry }) => ({ ...entry, kind: 'CONTENT', contentId: contentId(data, contentKey) })) })),
  };
}

export function validateInteractions(input, data) {
  assert(input?.schemaVersion === 1 && input.contentDatasetId === data.datasetId, 'Interaction JSON belongs to another dataset.');
  const item = data.creatorPaths.find(item => item.key === input.completionPathKey);
  assert(item?.targetState === 'PUBLISHED' && item.priceVnd === 0, 'Interactions require a free published Path.');
  const learners = [...input.completedLearnerKeys, input.partialLearnerKey];
  assert(new Set(learners).size === learners.length && learners.every(key => data.learners.some(item => item.key === key)), 'Invalid interaction learners.');
  const keys = item.stages.flatMap(stage => stage.entries.map(entry => entry.contentKey));
  assert(keys.includes(input.partialContentKey) && keys.includes(input.reviewContentKey) && keys.includes(input.qa.contentKey) && learners.includes(input.qa.learnerKey), 'Interaction Content must belong to the selected Path.');
  assert(input.reviews.every(review => input.completedLearnerKeys.includes(review.learnerKey) && Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5 && review.comment?.length > 20), 'Invalid reviews.');
  assert(input.qa.enabled === true && input.qa.question?.title && input.qa.question.content && input.qa.answer?.content && input.qa.faq?.answer && input.qa.faq.question, 'Incomplete Q&A/FAQ.');
  return item;
}

