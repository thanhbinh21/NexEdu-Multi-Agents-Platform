#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { uploadPathCover } from './clean-creator-path-cover.mjs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { validateCreatorPathSeed, creatorId, contentId, lessonId, seedUuid, pathDocument, privateContentDocument } from './clean-creator-path-data.mjs';
import { ensureCreatorIdentity } from './clean-creator-profiles.mjs';
import { seedInteractions, validateInteractions } from './clean-creator-path-interactions.mjs';
import { validateTranscriptSeed } from './clean-creator-transcript-data.mjs';
import { ensureVideoTranscripts } from './clean-creator-path-transcripts.mjs';
import { seedRuntime } from './clean-seed-runtime.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
async function main() {
  const args = process.argv.slice(2).filter(arg => arg !== '--');
  const pathFlag = args.indexOf('--path');
  const pathKey = pathFlag >= 0 ? args[pathFlag + 1] : undefined;
  assert(args.every((arg, index) => ['--apply', '--dry-run', '--contents-only', '--path'].includes(arg) || args[index - 1] === '--path') && !(args.includes('--apply') && args.includes('--dry-run')), 'Use --dry-run or --apply [--contents-only] [--path key].');
  const data = validateCreatorPathSeed(JSON.parse(fs.readFileSync(path.join(root, 'data/creator-paths/seed.json'), 'utf8')));
  const transcripts = validateTranscriptSeed(JSON.parse(fs.readFileSync(path.join(root, 'data/creator-paths/transcripts.json'), 'utf8')), data);
  validateInteractions(JSON.parse(fs.readFileSync(path.join(root, 'data/creator-paths/interactions.json'), 'utf8')), data);
  const paths = pathKey ? data.creatorPaths.filter(item => item.key === pathKey) : data.creatorPaths;
  assert(paths.length > 0, 'Unknown Creator Path key.');
  const selectedCreators = new Set(paths.map(item => item.creatorKey));
  const selectedContentKeys = pathKey ? new Set(paths.flatMap(item => [...item.stages, ...item.revisions.flatMap(revision => revision.stages)].flatMap(stage => stage.entries.map(entry => entry.contentKey)))) : null;
  const contents = selectedContentKeys ? data.contents.filter(item => selectedContentKeys.has(item.key)) : data.contents;
  for (const asset of data.assets) assert(fs.existsSync(path.resolve(root, asset.sourcePath)), 'Canonical asset is missing from data.');
  console.log(JSON.stringify({ mode: args.includes('--apply') ? 'APPLY' : 'DRY_RUN', creators: selectedCreators.size, creatorPaths: paths.length, privateContents: contents.length, stages: paths.flatMap(item => item.stages).length, publishedTargets: paths.filter(item => item.targetState === 'PUBLISHED').length }));
  if (!args.includes('--apply')) return;
  const runtime = await seedRuntime(['auth', 'course', 'platform']);
  const { api, login, targets, password, web, gateway } = runtime;
  for (const asset of data.assets) {
    const destination = path.resolve(root, 'apps/web-client/public', '.' + asset.publicPath);
    assert(destination.startsWith(path.resolve(root, 'apps/web-client/public/demo/clean-content') + path.sep), 'Asset escaped public copy directory.');
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    const source = path.resolve(root, asset.sourcePath);
    if (!fs.existsSync(destination) || !fs.readFileSync(source).equals(fs.readFileSync(destination))) fs.copyFileSync(source, destination);
  }
  const { PrismaClient: AuthClient } = require('../../services/auth-service/src/generated/prisma/index.js');
  const { PrismaClient: CatalogClient } = require('../../services/catalog-service/src/generated/prisma/index.js');
  const auth = new AuthClient({ datasources: { db: { url: targets.find(target => target.service === 'auth').connectionString } } });
  const catalog = new CatalogClient({ datasources: { db: { url: targets.find(target => target.service === 'course').connectionString } } });
  const tokens = new Map();
  try {
    for (const creator of data.creators.filter(item => selectedCreators.has(item.key))) {
      const avatar = new URL(creator.avatarPath, web).toString();
      await ensureCreatorIdentity(auth, creator, { creatorUserId: creatorId(creator.key), datasetId: data.datasetId }, password, avatar, new URL(`/creators/${creator.slug}`, web).toString());
      const token = await login(creator.email, 'CREATOR', creatorId(creator.key));
      tokens.set(creator.key, token);
      await api(token, '/course/api/instructors/profile', 'PUT', { displayName: creator.name, headline: creator.headline, bio: creator.bio, avatar, socialLinks: creator.socialLinks, slug: creator.slug });
    }
    // Private library drafts are Catalog-owned editorial fixtures, never public products.
    let created = 0, reused = 0;
    for (const content of contents) {
      const id = contentId(data, content.key), primaryLessonId = lessonId(data, content.key);
      const document = privateContentDocument(data, content);
      await catalog.$transaction(async tx => {
        const existing = await tx.course.findUnique({ where: { id } });
        if (existing) {
          assert(existing.instructorId === creatorId(content.creatorKey) && existing.creatorResourceKind === 'CONTENT' && !existing.creatorDeletedAt && existing.status !== 'ARCHIVED', 'Private Content ownership/access changed; retained.');
          assert.deepEqual(existing.authoringDraft?.creatorContentDocument, document, 'Private Content differs from JSON; retained.');
          reused++; return;
        }
        await tx.course.create({ data: {
          id, slug: `seed-content-${id}`, title: content.title, description: content.description,
          creatorResourceKind: 'CONTENT', instructorId: creatorId(content.creatorKey), status: 'DRAFT',
          price: content.priceVnd, thumbnail: new URL(content.thumbnailPath, web).toString(), totalLessons: 1, totalDuration: 0,
          authoringDraft: { creatorContentFormat: content.format, creatorContentDocument: document },
          chapters: { create: { id: seedUuid(`${data.datasetId}:section:${content.key}`), title: content.title, order: 0, lessons: { create: { id: primaryLessonId, title: content.title, order: 0, content: content.body ?? null, videoUrl: content.format === 'VIDEO' ? content.source.url : null, duration: content.durationSeconds, isFree: content.priceVnd === 0, sourceType: content.format === 'VIDEO' ? 'YOUTUBE' : 'UPLOAD' } } } },
        } });
        created++;
      });
    }
    console.log(JSON.stringify({ privateContentsCreated: created, privateContentsReused: reused }));
    await ensureVideoTranscripts({ catalog, data, contents, transcripts, tokens, api });
    if (args.includes('--contents-only')) return;
    for (const item of paths) {
      const token = tokens.get(item.creatorKey);
      const references = await api(token, '/course/api/creator/learning-paths/references');
      const allowed = new Set((references.contents ?? []).map(content => content.id));
      const doc = pathDocument(data, item);
      const unavailable = doc.stages.flatMap(stage => stage.entries).filter(entry => !allowed.has(entry.contentId));
      if (unavailable.length) {
        console.error(JSON.stringify({ code: 'CREATOR_PATH_PRIVATE_CONTENT_NOT_SELECTABLE', pathKey: item.key, unavailableOwnContents: unavailable.length, note: 'The current Path owner API omits owned private drafts. No independent Content publication or direct published-state mutation was performed.' }));
        process.exitCode = 1; return;
      }
      const commandId = seedUuid(`${data.datasetId}:create:${item.key}`);
      const receipt = await catalog.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId: creatorId(item.creatorKey), commandId } } });
      assert(!receipt || receipt.operation === 'CREATE_PATH' && receipt.pathId, 'Dataset creation receipt differs; retained.');
      let current = receipt?.pathId ? await api(token, `/course/api/creator/learning-paths/${receipt.pathId}`) : null;
      if (!current) {
        const owned = await api(token, '/course/api/creator/learning-paths');
        assert(!owned.some(row => row.document.title === item.title), 'Existing same-title Path has no dataset receipt; retained.');
        current = await api(token, '/course/api/creator/learning-paths', 'POST', { commandId, expectedRevision: 0, document: doc });
      }
      assert.equal(current.creatorId, creatorId(item.creatorKey), 'Path owner mismatch.');
      const { stages: currentStages, thumbnailMediaId: _media, thumbnailUrl: _url, ...currentMetadata } = current.document;
      const { stages: _stages, ...expectedMetadata } = doc;
      assert.deepEqual(currentMetadata, expectedMetadata, 'Path metadata differs from JSON; retained.');
      assert([item.stages, ...item.revisions.map(revision => revision.stages)].some(stages => isDeepStrictEqual(currentStages, pathDocument(data, item, stages).stages)), 'Path composition differs from JSON; retained.');
      if (!current.document.thumbnailMediaId) {
        const thumbnailMediaId = await uploadPathCover({ root, data, item, current, token, api, gateway });
        current = await api(token, `/course/api/creator/learning-paths/${current.id}/draft-save`, 'POST', { commandId: seedUuid(`${data.datasetId}:cover:${item.key}`), expectedRevision: current.draftRevision, document: { ...current.document, thumbnailMediaId } });
      }
      if (item.targetState === 'PUBLISHED' && current.status !== 'PUBLISHED') current = await api(token, `/course/api/creator/learning-paths/${current.id}/publish`, 'POST', { commandId: seedUuid(`${data.datasetId}:publish:${item.key}:${current.draftRevision}:${current.archivedAt ?? "active"}`), expectedRevision: current.draftRevision, expectedFingerprint: current.draftFingerprint });
      if (item.targetState === 'ARCHIVED' && current.status !== 'ARCHIVED') await api(token, `/course/api/creator/learning-paths/${current.id}/archive`, 'POST', { commandId: seedUuid(`${data.datasetId}:archive:${item.key}`), expectedRevision: current.draftRevision, reason: 'Lưu trữ riêng lộ trình demo hư cấu.' });
      if (item.targetState === 'PUBLISHED') for (const revision of item.revisions) {
        current = await api(token, `/course/api/creator/learning-paths/${current.id}`);
        const nextDocument = pathDocument(data, item, revision.stages);
        if (!isDeepStrictEqual(current.document.stages, nextDocument.stages)) {
          current = await api(token, `/course/api/creator/learning-paths/${current.id}/draft-save`, 'POST', { commandId: seedUuid(`${data.datasetId}:revision:${item.key}:${revision.key}`), expectedRevision: current.draftRevision, document: { ...nextDocument, thumbnailMediaId: current.document.thumbnailMediaId } });
        }
        if (current.publicRevision !== current.draftRevision && revision.publish) current = await api(token, `/course/api/creator/learning-paths/${current.id}/publish`, 'POST', { commandId: seedUuid(`${data.datasetId}:publish:${item.key}:${revision.key}`), expectedRevision: current.draftRevision, expectedFingerprint: current.draftFingerprint });
      }
      current = await api(token, `/course/api/creator/learning-paths/${current.id}`);
      console.log(JSON.stringify({ creatorPath: item.key, id: current.id, status: current.status }));
    }
  } finally { await auth.$disconnect(); await catalog.$disconnect(); }
  if (!pathKey && !args.includes('--contents-only')) await seedInteractions(true);
}
main().catch(error => {
  console.error(error instanceof assert.AssertionError || /^Owner command /.test(error.message) ? error.message : 'Creator Path seed stopped; internal details and credentials omitted.');
  process.exitCode = 1;
});
