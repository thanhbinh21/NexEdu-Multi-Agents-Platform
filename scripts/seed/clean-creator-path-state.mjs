import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { validateCreatorPathSeed, creatorId, seedUuid } from './clean-creator-path-data.mjs';
import { seedRuntime } from './clean-seed-runtime.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const readSeed = () => validateCreatorPathSeed(JSON.parse(fs.readFileSync(path.join(root, 'data/creator-paths/seed.json'), 'utf8')));
export async function openSeedState(owners = ['auth', 'course']) {
  const data = readSeed(), runtime = await seedRuntime(owners);
  const require = createRequire(import.meta.url);
  const { PrismaClient } = require('../../services/catalog-service/src/generated/prisma/index.js');
  const catalog = new PrismaClient({ datasources: { db: { url: runtime.targets.find(target => target.service === 'course').connectionString } } });
  async function findPath(item) {
    const actorId = creatorId(item.creatorKey), commandId = seedUuid(`${data.datasetId}:create:${item.key}`);
    const receipt = await catalog.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId, commandId } } });
    if (!receipt) return null;
    assert(receipt.operation === 'CREATE_PATH' && receipt.pathId, 'Dataset Path receipt differs; retained.');
    const result = await catalog.creatorLearningPath.findUnique({ where: { id: receipt.pathId } });
    assert(result?.creatorId === actorId && result.draftDocument?.title === item.title, 'Dataset Path ownership differs; retained.');
    return result;
  }
  return { data, runtime, catalog, findPath };
}
