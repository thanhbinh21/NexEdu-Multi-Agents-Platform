#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { openSeedState, root } from '../seed/clean-creator-path-state.mjs';
import { contentId, creatorId, pathDocument, seedUuid } from '../seed/clean-creator-path-data.mjs';
import { validateInteractions } from '../seed/clean-creator-path-interactions.mjs';
import { validateTranscriptSeed, sameCaptionSegments } from '../seed/clean-creator-transcript-data.mjs';

async function main() {
  const { data, runtime, catalog, findPath } = await openSeedState(['auth', 'course', 'learning']);
  const require = createRequire(import.meta.url);
  const { PrismaClient } = require('../../services/learning-service/src/generated/prisma/index.js');
  const learning = new PrismaClient({ datasources: { db: { url: runtime.targets.find(target => target.service === 'learning').connectionString } } });
  try {
    const ids = data.contents.map(item => contentId(data, item.key));
    const contents = await catalog.course.findMany({ where: { id: { in: ids } }, include: { versions: true } });
    assert.equal(contents.length, data.contents.length, 'Missing private Content.');
    const byId = new Map(contents.map(item => [item.id, item]));
    const transcriptSources = validateTranscriptSeed(JSON.parse(fs.readFileSync(path.join(root, 'data/creator-paths/transcripts.json'), 'utf8')), data);
    let videoTranscripts = 0;
    for (const source of data.contents) {
      const row = byId.get(contentId(data, source.key));
      assert(row.creatorResourceKind === 'CONTENT' && row.instructorId === creatorId(source.creatorKey) && !row.creatorDeletedAt, 'Private Content ownership changed.');
      assert.equal(row.authoringDraft?.creatorContentDocument?.lesson?.source?.body, source.body, 'Content body differs from JSON.');
      if (source.format === 'VIDEO') {
        assert.equal(row.authoringDraft.creatorContentDocument.lesson.source.url, source.source.url);
        const version = row.versions.find(version => version.status === 'PUBLISHED');
        assert(version, 'Video serving version missing.');
        const transcript = await catalog.lessonTranscript.findFirst({ where: { lessonVersionId: { not: null }, lessonId: seedUuid(`${data.datasetId}:lesson:${source.key}`), sourceType: 'SUBTITLE_UPLOAD', reviewStatus: 'APPROVED' } });
        const expected = transcriptSources.get(source.key);
        assert(transcript?.fullText === expected.fullText && sameCaptionSegments(transcript.segments, expected.segments), 'Published native transcript differs from source.');
        videoTranscripts++;
      }
    }
    const states = {};
    const pathState = [];
    let publications = 0;
    for (const item of data.creatorPaths) {
      const row = await findPath(item);
      assert(row && row.status === item.targetState, `Path state differs: ${item.key}`);
      pathState.push({ id: row.id, status: row.status, draftRevision: row.draftRevision, publicRevision: row.publicRevision, fingerprint: row.publicFingerprint });
      states[row.status] = (states[row.status] ?? 0) + 1;
      const entries = row.draftDocument.stages.flatMap(stage => stage.entries);
      assert(entries.every(entry => entry.kind === 'CONTENT' && byId.get(entry.contentId)?.instructorId === row.creatorId), 'Path references foreign or missing Content.');
      assert(row.draftDocument.thumbnailMediaId, 'Path cover missing.');
      if (row.status === 'PUBLISHED') {
        const publicPath = await runtime.api(undefined, `/course/api/creator-learning-paths/${row.slug}`);
        assert.equal(publicPath.id, row.id);
        assert(publicPath.thumbnailUrl, 'Published cover unavailable.');
        const publicEntries = publicPath.stages.flatMap(stage => stage.entries);
        assert(publicEntries.every(entry => entry.kind === 'CONTENT' && entry.availability === 'AVAILABLE'), `Published Content unavailable: ${item.key}`);
        publications += await catalog.creatorLearningPathPublication.count({ where: { pathId: row.id } });
      }
    }
    const input = JSON.parse(fs.readFileSync(path.join(root, 'data/creator-paths/interactions.json'), 'utf8'));
    const item = validateInteractions(input, data), live = await findPath(item);
    const selectedIds = item.stages.flatMap(stage => stage.entries.map(entry => contentId(data, entry.contentKey)));
    const userIds = data.learners.map(learner => `nexedu-clean-learner-${learner.key}`);
    const enrollments = await learning.enrollment.findMany({ where: { userId: { in: userIds }, courseId: { in: selectedIds } }, orderBy: { id: 'asc' } });
    assert.equal(enrollments.length, userIds.length * selectedIds.length, 'Missing Path Content enrollments.');
    assert(enrollments.every(row => !row.revokedAt && row.courseVersionId), 'Enrollment pin/access differs.');
    const evidence = await learning.lessonCompletionEvidence.findMany({ where: { enrollmentId: { in: enrollments.map(row => row.id) } }, orderBy: { id: 'asc' } });
    assert.equal(evidence.length, selectedIds.length * input.completedLearnerKeys.length + 1, 'Progress differs from interaction JSON.');
    const question = await learning.question.findFirst({ where: { clientRequestId: seedUuid(`${input.datasetId}:question`), userId: `nexedu-clean-learner-${input.qa.learnerKey}` } });
    assert(question?.content === input.qa.question.content && question.creatorPathId === live.id && question.creatorPathRevision === live.publicRevision, 'Q&A is not bound to the registered Path revision.');
    const answer = await learning.answer.findFirst({ where: { questionId: question.id, clientRequestId: seedUuid(`${input.datasetId}:answer`) } });
    assert(answer?.content === input.qa.answer.content && answer.userId === live.creatorId, 'Missing Creator answer.');
    const faq = await learning.courseFaq.findUnique({ where: { clientRequestId: seedUuid(`${input.datasetId}:faq`) } });
    assert(faq?.isPublished && faq.answer === input.qa.faq.answer && faq.sourceAnswerId === answer.id, 'Missing published FAQ.');
    const reviews = await catalog.review.findMany({ where: { courseId: contentId(data, input.reviewContentKey), userId: { in: userIds } }, orderBy: { userId: 'asc' } });
    assert.equal(reviews.length, input.reviews.length);
    for (const review of input.reviews) assert(reviews.some(row => row.userId === `nexedu-clean-learner-${review.learnerKey}` && row.rating === review.rating && row.comment === review.comment), 'Review differs from JSON.');
    const owner = data.creators.find(creator => creator.key === item.creatorKey);
    const privateContent = byId.get(selectedIds[0]);
    await assert.rejects(runtime.api(undefined, `/course/api/courses/${privateContent.slug}`), error => error.status === 404);
    const token = await runtime.login(owner.email, 'CREATOR', creatorId(owner.key));
    const references = await runtime.api(token, '/course/api/creator/learning-paths/references');
    const foreign = data.contents.find(content => content.creatorKey !== owner.key);
    assert(!references.contents.some(row => row.id === contentId(data, foreign.key)), 'References exposed another Creator library.');
    const foreignDocument = pathDocument(data, item);
    foreignDocument.stages[0].entries[0].contentId = contentId(data, foreign.key);
    await assert.rejects(runtime.api(token, '/course/api/creator/learning-paths', 'POST', { commandId: seedUuid(`${data.datasetId}:foreign-reference-denied`), expectedRevision: 0, document: foreignDocument }), error => error.status === 400);
    const signature = createHash('sha256').update(JSON.stringify({ paths: pathState, contents: contents.map(row => ({ id: row.id, versions: row.versions.map(version => ({ id: version.id, fingerprint: version.sourceFingerprint, status: version.status })).sort((a, b) => a.id.localeCompare(b.id)) })).sort((a, b) => a.id.localeCompare(b.id)), enrollments, evidence, reviews, question, answer, faq })).digest('hex');
    console.log(JSON.stringify({ result: 'PASS', creatorPaths: data.creatorPaths.length, privateContents: contents.length, videoTranscripts, states, publications, enrollments: enrollments.length, acknowledgements: evidence.length, reviews: reviews.length, ownershipRejection: 'PASS', signature }));
  } finally { await catalog.$disconnect(); await learning.$disconnect(); }
}
main().catch(error => { console.error(error instanceof assert.AssertionError ? error.message : 'Verification stopped; internal details omitted.'); process.exitCode = 1; });
