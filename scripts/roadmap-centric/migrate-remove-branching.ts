import fs from 'node:fs';
import { Client } from 'pg';
import { ROADMAP_DATASET as dataset } from '../../data/canonical/dataset.js';
import { validatePersonalRoadmapDocument } from '../../packages/types/src/personal-roadmap.js';
import { validateRoadmapDataset } from '../../packages/types/src/roadmap.js';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';
import {
  assertProductionTarget,
  classifyCatalogState,
  datasetHash,
  flattenPersonalDocument,
  LEGACY_CATALOG_HASH,
  resolveRoadmapTarget,
} from './migration-helpers.js';

type JsonRecord = Record<string, any>;
const record = (value: unknown): value is JsonRecord => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const oldRoadmapIds = ['roadmap.backend', 'roadmap.frontend', 'roadmap.cloud-engineer'];
class MigrationError extends Error {}

async function migrateCatalog(client: Client, apply: boolean) {
  const errors = validateRoadmapDataset(dataset);
  if (errors.length) throw new MigrationError(`Canonical dataset failed validation: ${errors.join('; ')}`);
  const nextHash = datasetHash(dataset);
  await client.query(apply ? 'BEGIN' : 'BEGIN TRANSACTION READ ONLY');
  try {
    const { rows } = await client.query<{
      id: string; revision: number; status: string; draft_dataset: JsonRecord; published_dataset: JsonRecord | null;
    }>(`SELECT id, revision, status, draft_dataset, published_dataset
        FROM roadmap_catalog_state WHERE id = 'canonical'${apply ? ' FOR UPDATE' : ''}`);
    if (rows.length !== 1) throw new MigrationError('Catalog migration requires exactly one canonical state row.');
    const row = rows[0]!;
    const state = classifyCatalogState(row, LEGACY_CATALOG_HASH, nextHash);
    if (apply && state === 'LEGACY') {
      const result = await client.query(
        `UPDATE roadmap_catalog_state
         SET revision = revision + 1,
             draft_dataset = $2::jsonb,
             published_dataset = $2::jsonb,
             reviewed_by = NULL,
             review_note = NULL,
             reviewed_hash = NULL,
             edited_by = '[]'::jsonb,
             published_by = NULL,
             published_at = NOW(),
             updated_at = NOW()
         WHERE id = 'canonical' AND revision = $1 AND status = 'PUBLISHED'
           AND draft_dataset = $3::jsonb AND published_dataset = $3::jsonb`,
        [row.revision, JSON.stringify(dataset), JSON.stringify(row.draft_dataset)],
      );
      if (result.rowCount !== 1) throw new MigrationError('Catalog changed during migration; no catalog update was applied.');
    }
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    return { state, revision: row.revision,
      nextRevision: state === 'LEGACY' ? row.revision + 1 : row.revision,
      roadmaps: dataset.roadmaps.length, items: dataset.items.length, hash: nextHash };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

function findCursorTarget(roadmapId: string, choices: JsonRecord, cursorItemId: string | null): string | null {
  return resolveRoadmapTarget(roadmapId, choices, undefined, cursorItemId, dataset);
}

async function migrateLearning(client: Client, apply: boolean) {
  const itemIdsByRoadmap = new Map(dataset.roadmaps.map(roadmap => [roadmap.id, new Set(roadmap.placements.map(p => p.itemId))]));
  await client.query(apply ? 'BEGIN' : 'BEGIN TRANSACTION READ ONLY');
  try {
    const { rows: cursors } = await client.query<{
      user_id: string; roadmap_id: string; cursor_item_id: string | null; choices: unknown;
    }>(`SELECT user_id, roadmap_id, cursor_item_id, choices FROM roadmap_cursors
        WHERE roadmap_id = ANY($1::text[])${apply ? ' FOR UPDATE' : ''}`, [oldRoadmapIds]);
    let cursorRemapped = 0;
    let cursorChoicesCleared = 0;
    let cursorCollisions = 0;
    let cursorUnresolved = 0;
    for (const cursor of cursors) {
      const choices = record(cursor.choices) ? cursor.choices : {};
      const target = findCursorTarget(cursor.roadmap_id, choices, cursor.cursor_item_id);
      if (!target) { cursorUnresolved++; continue; }
      const targetItems = itemIdsByRoadmap.get(target);
      if (cursor.cursor_item_id && (!targetItems || !targetItems.has(cursor.cursor_item_id))) {
        throw new MigrationError('A roadmap cursor points to an item outside its resolved target; migration stopped.');
      }
      if (target !== cursor.roadmap_id) {
        const existing = await client.query(`SELECT 1 FROM roadmap_cursors WHERE user_id = $1 AND roadmap_id = $2`, [cursor.user_id, target]);
        if (existing.rowCount) { cursorCollisions++; continue; }
        cursorRemapped++;
        if (apply) {
          const changed = await client.query(
            `UPDATE roadmap_cursors SET roadmap_id = $3, choices = '{}'::jsonb
             WHERE user_id = $1 AND roadmap_id = $2`, [cursor.user_id, cursor.roadmap_id, target]);
          if (changed.rowCount !== 1) throw new MigrationError('A roadmap cursor changed during migration; transaction rolled back.');
        }
      } else if (Object.keys(choices).length) {
        cursorChoicesCleared++;
        if (apply) await client.query(
          `UPDATE roadmap_cursors SET choices = '{}'::jsonb WHERE user_id = $1 AND roadmap_id = $2`,
          [cursor.user_id, cursor.roadmap_id]);
      }
    }
    if (apply && (cursorCollisions || cursorUnresolved)) throw new MigrationError(`Learning migration stopped: ${cursorCollisions} cursor collision(s), ${cursorUnresolved} unresolved cursor(s).`);

    const { rows: plans } = await client.query<{
      id: string; revision: number; source_roadmap_id: string | null; document: unknown; learning_state: unknown;
    }>(`SELECT id, revision, source_roadmap_id, document, learning_state FROM personal_roadmaps
        WHERE source_roadmap_id = ANY($1::text[])
          OR CASE WHEN jsonb_typeof(document->'branches') = 'array' THEN jsonb_array_length(document->'branches') > 0 ELSE FALSE END
          OR CASE WHEN jsonb_typeof(document->'choiceSets') = 'array' THEN jsonb_array_length(document->'choiceSets') > 0 ELSE FALSE END
          OR jsonb_typeof(learning_state->'selectedChoices') = 'object' AND learning_state->'selectedChoices' <> '{}'::jsonb
          OR EXISTS (SELECT 1 FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(document->'placements') = 'array' THEN document->'placements' ELSE '[]'::jsonb END
          ) p WHERE p ? 'branchId' OR p ? 'choiceMembership')${apply ? ' FOR UPDATE' : ''}`, [oldRoadmapIds]);
    let personalUpdated = 0;
    let personalAmbiguousPreserved = 0;
    for (const plan of plans) {
      if (!record(plan.document) || !record(plan.learning_state)) throw new MigrationError('A personal roadmap has an invalid stored document or learning state; migration stopped.');
      const state = structuredClone(plan.learning_state);
      const choices = record(state.selectedChoices) ? state.selectedChoices : {};
      const target = resolveRoadmapTarget(plan.source_roadmap_id, choices, plan.document, null, dataset);
      const nextSourceId = target;
      if ((plan.source_roadmap_id === 'roadmap.frontend' || plan.source_roadmap_id === 'roadmap.cloud-engineer') && !target) personalAmbiguousPreserved++;
      const { document: nextDoc, changed: docChanged } = flattenPersonalDocument(plan.document, choices);
      const stateChanged = Object.keys(choices).length > 0;
      const sourceChanged = nextSourceId !== plan.source_roadmap_id;
      if (!docChanged && !stateChanged && !sourceChanged) continue;
      const validation = validatePersonalRoadmapDocument(nextDoc);
      if (validation.errors.length || nextDoc.branches?.length || nextDoc.choiceSets?.length
        || nextDoc.placements?.some((p: JsonRecord) => p.branchId !== undefined || p.choiceMembership !== undefined)) {
        throw new MigrationError('A flattened personal roadmap failed document validation; migration stopped.');
      }
      personalUpdated++;
      const placementIds = new Set<string>(nextDoc.placements.map((placement: JsonRecord) => placement.id));
      if (typeof state.cursorPlacementId === 'string' && !placementIds.has(state.cursorPlacementId)) {
        throw new MigrationError('A personal roadmap cursor points to an inactive placement; migration stopped.');
      }
      if (Array.isArray(state.skippedPlacementIds) && state.skippedPlacementIds.some((id: unknown) => typeof id !== 'string' || !placementIds.has(id))) {
        throw new MigrationError('A personal roadmap skip points to an inactive placement; migration stopped.');
      }
      if (record(state.notes) && Object.keys(state.notes).some(id => !placementIds.has(id))) {
        throw new MigrationError('A personal roadmap note points to an inactive placement; migration stopped.');
      }
      if (!apply) continue;
      if (stateChanged) state.selectedChoices = {};
      const changed = await client.query(
        `UPDATE personal_roadmaps SET source_roadmap_id = $2, document = $3::jsonb,
           learning_state = $4::jsonb, revision = revision + 1
         WHERE id = $1 AND revision = $5`,
        [plan.id, nextSourceId, JSON.stringify(nextDoc), JSON.stringify(state), plan.revision]);
      if (changed.rowCount !== 1) throw new MigrationError('A personal roadmap changed during migration; transaction rolled back.');
    }

    const { rows: proposalRows } = await client.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM personal_roadmap_proposals');
    const { rows: progressRows } = await client.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM roadmap_item_progress');
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    return { cursorsInspected: cursors.length, cursorRemapped, cursorChoicesCleared, cursorCollisions, cursorUnresolved,
      personalRoadmapsMatched: plans.length, personalUpdated, personalAmbiguousPreserved,
      proposalsPreserved: Number(proposalRows[0]?.count ?? 0), roadmapItemProgressPreservedRows: Number(progressRows[0]?.count ?? 0) };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

function createPgClient(connectionString: string): Client {
  const sslRootCert = process.env.PGSSLROOTCERT?.trim();
  const ssl = sslRootCert && fs.existsSync(sslRootCert)
    ? { ca: fs.readFileSync(sslRootCert, 'utf8'), rejectUnauthorized: true }
    : undefined;
  return new Client({ connectionString, connectionTimeoutMillis: 15_000, ...(ssl ? { ssl } : {}) });
}

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function connectionStrings(): Promise<{ catalogUrl?: string; learningUrl?: string }> {
  const production = process.argv.includes('--production');
  const development = process.argv.includes('--development');
  if (production === development) throw new MigrationError('Choose exactly one runtime mode: --development or --production.');
  if (production) {
    if (process.env.NODE_ENV !== 'production') throw new MigrationError('--production requires NODE_ENV=production.');
    const catalogOnly = process.argv.includes('--catalog-only');
    const learningOnly = process.argv.includes('--learning-only');
    if (catalogOnly === learningOnly) throw new MigrationError('Production requires exactly one of --catalog-only or --learning-only.');
    const catalogExpected = argValue('--expected-catalog-target');
    const learningExpected = argValue('--expected-learning-target');
    const catalogUrl = process.env.ROADMAP_CATALOG_DATABASE_URL ?? process.env.DATABASE_URL;
    const learningUrl = process.env.ROADMAP_LEARNING_DATABASE_URL ?? process.env.LEARNING_DATABASE_URL;
    if (!learningOnly && (!catalogUrl || !catalogExpected)) throw new MigrationError('Production Catalog requires its database URL and --expected-catalog-target host:port/database.');
    if (!catalogOnly && (!learningUrl || !learningExpected)) throw new MigrationError('Production Learning requires its database URL and --expected-learning-target host:port/database.');
    if (!learningOnly) assertProductionTarget('catalog', catalogUrl!, catalogExpected!);
    if (!catalogOnly) assertProductionTarget('learning', learningUrl!, learningExpected!);
    return { ...(learningOnly ? {} : { catalogUrl }), ...(catalogOnly ? {} : { learningUrl }) };
  }
  if (process.env.NODE_ENV !== 'development') throw new MigrationError('--development requires NODE_ENV=development.');
  const targets = await resolveAndVerifyDevelopmentTargets(process.argv.includes('--catalog-only') ? ['course']
    : process.argv.includes('--learning-only') ? ['learning'] : ['course', 'learning']);
  const catalogTarget = targets.find(target => target.service === 'course');
  const learningTarget = targets.find(target => target.service === 'learning');
  return { catalogUrl: catalogTarget?.connectionString, learningUrl: learningTarget?.connectionString };
}

async function main() {
  const apply = process.argv.includes('--apply');
  const dryRun = process.argv.includes('--dry-run');
  const catalogOnly = process.argv.includes('--catalog-only');
  const learningOnly = process.argv.includes('--learning-only');
  if (apply && dryRun) throw new MigrationError('Choose only one execution mode: --dry-run or --apply.');
  if (catalogOnly && learningOnly) throw new MigrationError('Choose only one service selector.');
  const allowedFlags = new Set(['--apply', '--dry-run', '--catalog-only', '--learning-only', '--development', '--production',
    '--expected-catalog-target', '--expected-learning-target']);
  if (process.argv.slice(2).some((arg, index, args) => {
    if (arg.startsWith('--expected-')) return !allowedFlags.has(arg) || !args[index + 1] || args[index + 1].startsWith('--');
    return arg.startsWith('--') && !allowedFlags.has(arg);
  })) throw new MigrationError('Unknown or incomplete command option.');
  for (const flag of ['--expected-catalog-target', '--expected-learning-target']) {
    if (process.argv.filter(arg => arg === flag).length > 1) throw new MigrationError(`Use ${flag} at most once.`);
  }
  const { catalogUrl, learningUrl } = await connectionStrings();
  const output: Record<string, unknown> = { mode: apply ? 'APPLY' : 'DRY_RUN' };
  if (!learningOnly && catalogUrl) {
    const client = createPgClient(catalogUrl);
    await client.connect();
    try { output.catalog = await migrateCatalog(client, apply); } finally { await client.end(); }
  }
  if (!catalogOnly && learningUrl) {
    const client = createPgClient(learningUrl);
    await client.connect();
    try { output.learning = await migrateLearning(client, apply); } finally { await client.end(); }
  }
  console.log(JSON.stringify(output, null, 2));
}

main().catch(error => {
  console.error(error instanceof MigrationError ? error.message : 'Roadmap migration failed; database details were withheld.');
  process.exitCode = 1;
});
