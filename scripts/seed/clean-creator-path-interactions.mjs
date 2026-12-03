#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { parseEnv } from 'node:util';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { openSeedState, readSeed, root } from './clean-creator-path-state.mjs';
import { contentId, creatorId, seedUuid, validateInteractions } from './clean-creator-path-data.mjs';


export { validateInteractions } from './clean-creator-path-data.mjs';

export async function seedInteractions(apply) {
  const input = JSON.parse(fs.readFileSync(path.join(root, 'data/creator-paths/interactions.json'), 'utf8'));
  const data = readSeed(), item = validateInteractions(input, data);
  if (!apply) { console.log(JSON.stringify({ mode: 'DRY_RUN', learners: data.learners.length, registrations: input.completedLearnerKeys.length + 1, acknowledgements: item.stages.flatMap(stage => stage.entries).length * input.completedLearnerKeys.length + 1, contentReviews: input.reviews.length, questions: 1, answers: 1, faqs: 1 })); return; }
  const config = parseEnv(fs.readFileSync(path.join(root, 'services/platform-service/.env'), 'utf8'));
  assert(config.NODE_ENV === 'development' && config.AUTH_EMAIL_MODE === 'mock', 'Existing mock email delivery is required.');
  const state = await openSeedState(['auth', 'course', 'learning', 'platform']);
  const { runtime, catalog, findPath } = state;
  const { api, login, targets, password } = runtime;
  const require = createRequire(import.meta.url);
  const { synchronizeDevelopmentUser } = require('../lib/development-identities.cjs');
  const { PrismaClient: AuthClient } = require('../../services/auth-service/src/generated/prisma/index.js');
  const { PrismaClient: LearningClient } = require('../../services/learning-service/src/generated/prisma/index.js');
  const auth = new AuthClient({ datasources: { db: { url: targets.find(target => target.service === 'auth').connectionString } } });
  const learning = new LearningClient({ datasources: { db: { url: targets.find(target => target.service === 'learning').connectionString } } });
  try {
    const current = await findPath(item);
    assert(current?.status === 'PUBLISHED', 'Seed the published Creator Path first.');
    const owner = data.creators.find(creator => creator.key === item.creatorKey);
    const ownerToken = await login(owner.email, 'CREATOR', creatorId(owner.key));
    if (current.qaEnabled !== true) await api(ownerToken, `/course/api/creator/learning-paths/${current.id}/qa-configuration`, 'PATCH', {
      commandId: seedUuid(`${input.datasetId}:qa-configuration`), expectedQaConfigurationRevision: current.qaConfigurationRevision, enabled: true,
    });
    const sourceContents = item.stages.flatMap(stage => stage.entries.map(entry => data.contents.find(content => content.key === entry.contentKey)));
    const published = await catalog.course.findMany({ where: { id: { in: sourceContents.map(content => contentId(data, content.key)) } }, include: { versions: { where: { status: 'PUBLISHED' }, include: { sections: { include: { lessons: true } } } } } });
    const versions = new Map(published.map(content => [content.id, content.versions[0]]));
    const sessions = new Map();
    let acknowledgements = 0;
    for (const learner of data.learners) {
      const id = `nexedu-clean-learner-${learner.key}`;
      const existing = await auth.user.findUnique({ where: { id } });
      assert(!existing || existing.email === learner.email && existing.name === learner.name && existing.role === 'LEARNER' && existing.status === 'ACTIVE', 'Learner identity/access differs; retained.');
      await auth.$transaction(tx => synchronizeDevelopmentUser(tx, { id, email: learner.email, name: learner.name, username: `clean_${learner.key}`, role: 'LEARNER', status: 'ACTIVE' }, password));
      const token = await login(learner.email, 'LEARNER', id);
      sessions.set(learner.key, token);
      await api(token, `/learning/api/creator-paths/${current.id}/register`, 'POST', { requestKey: seedUuid(`${input.datasetId}:register:${learner.key}`) });
      const manifest = await api(token, `/learning/api/creator-paths/${current.id}/manifest`);
      assert.equal(manifest.pathRevision, current.publicRevision, 'Existing registration revision differs; preserve its pin.');
      const chosen = input.completedLearnerKeys.includes(learner.key) ? sourceContents : sourceContents.filter(content => content.key === input.partialContentKey);
      for (const content of chosen) {
        const idContent = contentId(data, content.key), version = versions.get(idContent);
        const lesson = version?.sections.flatMap(section => section.lessons)[0];
        const enrollment = await learning.enrollment.findUnique({ where: { userId_courseId: { userId: id, courseId: idContent } } });
        assert(enrollment?.courseVersionId === version?.id && !enrollment.revokedAt && lesson, 'Registration pin/access differs; retained.');
        const evidence = await learning.lessonCompletionEvidence.findFirst({ where: { enrollmentId: enrollment.id, lessonVersionId: lesson.id } });
        const completed = await learning.completionDecision.findFirst({ where: { enrollmentId: enrollment.id, courseVersionId: version.id, outcome: 'COMPLETED' } });
        if (!evidence || !completed) await api(token, `/learning/api/lessons/${lesson.id}/complete`, 'POST', { courseId: idContent, acknowledged: true, creatorPathId: current.id, creatorPathRevision: manifest.pathRevision });
        acknowledgements++;
      }
    }
    // Current review entity belongs to a Content; there is no separate Path review model.
    const reviewContentId = contentId(data, input.reviewContentKey);
    for (const review of input.reviews) {
      const token = sessions.get(review.learnerKey);
      const prior = await api(token, `/course/api/courses/${reviewContentId}/reviews/me`);
      const existing = prior?.review ?? (prior?.rating ? prior : null);
      if (existing) assert(existing.rating === review.rating && existing.comment === review.comment, 'Existing Content review differs; retained.');
      else await api(token, `/course/api/courses/${reviewContentId}/reviews`, 'POST', { rating: review.rating, comment: review.comment });
    }
    const qaContentId = contentId(data, input.qa.contentKey), qaVersion = versions.get(qaContentId);
    const lesson = qaVersion.sections.flatMap(section => section.lessons)[0];
    const question = await api(sessions.get(input.qa.learnerKey), `/learning/api/courses/${qaContentId}/qa`, 'POST', {
      ...input.qa.question, idempotencyKey: seedUuid(`${input.datasetId}:question`), lessonId: lesson.id,
      courseVersionId: qaVersion.id, creatorPathId: current.id, creatorPathRevision: current.publicRevision,
    });
    const answer = await api(ownerToken, `/learning/api/courses/${qaContentId}/qa/${question.id}/answers`, 'POST', { content: input.qa.answer.content, idempotencyKey: seedUuid(`${input.datasetId}:answer`) });
    const faq = await api(ownerToken, `/learning/api/courses/${qaContentId}/faqs`, 'POST', {
      ...input.qa.faq, courseVersionId: qaVersion.id, lessonId: lesson.id, sourceQuestionId: question.id, sourceAnswerId: answer.id,
      commandId: seedUuid(`${input.datasetId}:faq`),
    });
    if (!faq.isPublished) await api(ownerToken, `/learning/api/courses/${qaContentId}/faqs/${faq.id}`, 'PUT', { ...input.qa.faq, expectedRevision: faq.revision, isPublished: true, displayOrder: 0 });
    console.log(JSON.stringify({ result: 'PASS', registrations: sessions.size, acknowledgements, contentReviews: input.reviews.length, questionId: question.id, answerId: answer.id, faqId: faq.id }));
  } finally { await auth.$disconnect(); await learning.$disconnect(); await catalog.$disconnect(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2).filter(arg => arg !== '--');
  assert(args.every(arg => ['--apply', '--dry-run'].includes(arg)) && !(args.includes('--apply') && args.includes('--dry-run')), 'Use --dry-run or --apply.');
  seedInteractions(args.includes('--apply')).catch(error => { console.error(error instanceof assert.AssertionError || /^Owner command /.test(error.message) ? error.message : 'Interaction seed stopped; internal details omitted.'); process.exitCode = 1; });
}
