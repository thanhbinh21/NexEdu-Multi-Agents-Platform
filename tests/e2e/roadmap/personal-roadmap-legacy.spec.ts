import { createHash, randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import pg from 'pg';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { RoadmapCatalogSnapshot } from '../../../packages/types/src/roadmap';
import type { PersonalRoadmapView } from '../../../packages/types/src/personal-roadmap';

const gateway = 'http://localhost:8000';
const api = '/api/my-roadmaps';
const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
test.setTimeout(180_000);
test.beforeEach(async () => { await new Promise(resolve => setTimeout(resolve, 12_000)); });

async function login(page: Page) {
  await page.goto(`/login?returnTo=${encodeURIComponent('/my-roadmaps/new')}`);
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/my-roadmaps/new');
  const accessToken = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')?.value;
  expect(accessToken).toBeTruthy();
  const claims = JSON.parse(Buffer.from(accessToken!.split('.')[1], 'base64url').toString('utf8')) as { userId?: string };
  expect(claims.userId).toBeTruthy();
  return { headers: { Authorization: `Bearer ${accessToken}` }, actorId: claims.userId! };
}

test('legacy import preview is read-only and explicitly maps, coalesces, links, and excludes without progress conversion', async ({ page }) => {
  const { headers, actorId } = await login(page);
  const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(pathToFileURL(path.resolve('scripts/lib/development-targets.mjs')).href);
  const [learningTarget] = await resolveAndVerifyDevelopmentTargets(['learning']);
  const db = new pg.Client({ connectionString: learningTarget.connectionString, connectionTimeoutMillis: 15_000 });
  await db.connect();

  const sourceId = randomUUID();
  const sourceTitle = `R4 legacy source ${randomUUID()}`;
  const customTitle = `R4 legacy import ${randomUUID()}`;
  const rows = [
    { nodeId: 'legacy-map-one', title: 'Legacy mapped first', contexts: ['R4 E2E fixture'] },
    { nodeId: 'legacy-map-two', title: 'Legacy mapped second', contexts: ['R4 E2E fixture'] },
    { nodeId: 'legacy-history', title: 'Legacy history link', contexts: ['R4 E2E fixture'] },
    { nodeId: 'legacy-unmapped', title: 'Legacy item left out', contexts: ['R4 E2E fixture'] },
  ];
  let planId: string | undefined;
  const createdPlanIds = new Set<string>();
  let insertedSource = false;
  try {
    const catalogResponse = await page.request.get(`${gateway}/course/api/public/roadmaps`);
    expect(catalogResponse.status()).toBe(200);
    const catalog = (await catalogResponse.json()).data as RoadmapCatalogSnapshot;
    const visibleItemIds = [...new Set(catalog.dataset.roadmaps.flatMap(roadmap => roadmap.placements.map(placement => placement.itemId)))];
    const existingProgress = await db.query<{ item_id: string }>(
      'SELECT item_id FROM roadmap_item_progress WHERE user_id = $1 AND item_id = ANY($2::text[])',
      [actorId, visibleItemIds],
    );
    const progressed = new Set(existingProgress.rows.map(row => row.item_id));
    const canonicalItemId = visibleItemIds.find(itemId => !progressed.has(itemId));
    expect(canonicalItemId, 'choose a visible canonical Item with no pre-existing Student status').toBeTruthy();
    const canonicalTitle = catalog.dataset.items.find(item => item.id === canonicalItemId)?.title;
    expect(canonicalTitle).toBeTruthy();
    const progressRevisionBefore = await db.query<{ revision: number }>(
      'SELECT revision FROM roadmap_progress_states WHERE user_id = $1', [actorId],
    );
    const reviewRowsBefore = await db.query<{ row: unknown }>(
      'SELECT to_jsonb(r) AS row FROM knowledge_review_attempts r WHERE path_id = $1 ORDER BY id', [sourceId],
    );
    const planIdsBefore = await db.query<{ id: string }>(
      'SELECT id FROM personal_roadmaps WHERE owner_id = $1 ORDER BY id', [actorId],
    );

    await db.query(
      `INSERT INTO knowledge_learning_paths
        (id, owner_id, create_key, create_payload_hash, title, entry_node_id, technology, include_optional,
         selected_choices, graph_revision, revision, status, unit_refs, missing_prerequisites, resume_unit_node_id,
         created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false, '{}'::jsonb, 1, 1, 'ACTIVE', $8::jsonb, '[]'::jsonb, NULL, NOW(), NOW())`,
      [sourceId, actorId, randomUUID(), 'r4-wp07-browser-fixture', sourceTitle, rows[0].nodeId, 'development', JSON.stringify(rows)],
    );
    insertedSource = true;
    const sourceBefore = await db.query<{ row: unknown }>(
      'SELECT to_jsonb(p) AS row FROM knowledge_learning_paths p WHERE id = $1 AND owner_id = $2', [sourceId, actorId],
    );
    expect(sourceBefore.rowCount).toBe(1);
    const sourceHash = hash(sourceBefore.rows[0].row);

    const listed = await page.request.get(`${api}/legacy-sources`);
    expect(listed.status()).toBe(200);
    const listedSources = (await listed.json()).data as { id: string; title: string; kind: string }[];
    expect(listedSources).toContainEqual(expect.objectContaining({ id: sourceId, title: sourceTitle, kind: 'KNOWLEDGE_PATH', revision: 1 }));

    await page.getByLabel('Chuyển lộ trình cũ tự nguyện', { exact: true }).check();
    const sourceSelect = page.getByRole('combobox', { name: 'Nguồn lộ trình cũ', exact: true });
    await sourceSelect.selectOption(sourceId);
    const previewResponse = page.waitForResponse(response => response.url().endsWith(`${api}/preview`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
    const firstPreview = (await (await previewResponse).json()).data;
    expect(firstPreview.sourceFingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(firstPreview.unmapped.map((row: { legacyRefKey: string }) => row.legacyRefKey)).toEqual(rows.map(row => row.nodeId));
    for (const row of rows) await expect(page.getByText(row.title, { exact: true })).toBeVisible();

    await page.getByLabel('Tạo lộ trình trống', { exact: true }).check();
    const planIdsAfterCancel = await db.query<{ id: string }>(
      'SELECT id FROM personal_roadmaps WHERE owner_id = $1 ORDER BY id', [actorId],
    );
    expect(planIdsAfterCancel.rows.map(row => row.id)).toEqual(planIdsBefore.rows.map(row => row.id));
    const sourceAfterCancel = await db.query<{ row: unknown }>(
      'SELECT to_jsonb(p) AS row FROM knowledge_learning_paths p WHERE id = $1 AND owner_id = $2', [sourceId, actorId],
    );
    expect(hash(sourceAfterCancel.rows[0].row)).toBe(sourceHash);

    await page.getByLabel('Chuyển lộ trình cũ tự nguyện', { exact: true }).check();
    await sourceSelect.selectOption(sourceId);
    const finalPreviewResponse = page.waitForResponse(response => response.url().endsWith(`${api}/preview`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
    const preview = (await (await finalPreviewResponse).json()).data;
    await page.getByLabel('Tên lộ trình', { exact: true }).fill(customTitle);
    await page.getByRole('combobox', { name: 'Ánh xạ Item chuẩn', exact: true }).nth(0).selectOption(canonicalItemId!);
    await page.getByRole('combobox', { name: 'Ánh xạ Item chuẩn', exact: true }).nth(1).selectOption(canonicalItemId!);
    await page.getByLabel(`Giữ liên kết lịch sử /dashboard/knowledge-paths/${sourceId}?unit=${rows[2].nodeId}`, { exact: true }).check();

    const createResponse = page.waitForResponse(response => response.url().endsWith(api) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Xác nhận tạo riêng tư', exact: true }).click();
    const created = await createResponse;
    expect(created.status()).toBe(201);
    planId = (await created.json()).data.planId as string;
    createdPlanIds.add(planId);
    await page.waitForURL(/\/my-roadmaps\/[0-9a-f-]+$/i);
    expect(page.url().split('/').at(-1)).toBe(planId);
    const planResponse = await page.request.get(`${api}/${planId}`);
    expect(planResponse.status()).toBe(200);
    const plan = (await planResponse.json()).data as PersonalRoadmapView;
    expect(plan.title).toBe(customTitle);
    expect(plan.sourceRoadmapId).toBeNull();
    expect(plan.document.legacyImport).toEqual({
      kind: 'KNOWLEDGE_PATH', sourceId, sourceFingerprint: preview.sourceFingerprint,
      rows: [
        { legacyRefKey: rows[0].nodeId, placementId: `canonical.${canonicalItemId}` },
        { legacyRefKey: rows[1].nodeId, placementId: `canonical.${canonicalItemId}` },
        { legacyRefKey: rows[2].nodeId, placementId: expect.stringMatching(/^private\.[0-9a-f-]{36}$/) },
        { legacyRefKey: rows[3].nodeId },
      ],
    });
    expect(plan.document.placements).toHaveLength(2);
    expect(plan.document.placements.filter(placement => placement.ref.kind === 'CANONICAL')).toHaveLength(1);
    expect(plan.document.placements.find(placement => placement.ref.kind === 'CANONICAL')?.ref).toEqual({ kind: 'CANONICAL', itemId: canonicalItemId });
    const historyPlacement = plan.document.placements.find(placement => placement.ref.kind === 'PRIVATE')!;
    expect(historyPlacement.importance).toBe('OPTIONAL');
    const historyItem = plan.document.privateItems.find(item => historyPlacement.ref.kind === 'PRIVATE' && item.id === historyPlacement.ref.privateItemId)!;
    expect(historyItem.link).toEqual({ kind: 'HISTORICAL', path: `/dashboard/knowledge-paths/${sourceId}?unit=${rows[2].nodeId}` });
    expect(historyItem.description).toContain('không chuyển đổi evidence hoặc tiến độ');
    expect(plan.progress.evidenceType).toBe('SELF_REPORTED');
    expect(plan.progress.statuses?.[`canonical.${canonicalItemId}`]).toBe('NOT_STARTED');
    expect(plan.progress.statuses?.[historyPlacement.id]).toBe('NOT_STARTED');
    expect(plan.progress.progressRevision).toBe(progressRevisionBefore.rows[0]?.revision ?? 0);

    const sourceAfterCreate = await db.query<{ row: unknown }>(
      'SELECT to_jsonb(p) AS row FROM knowledge_learning_paths p WHERE id = $1 AND owner_id = $2', [sourceId, actorId],
    );
    expect(hash(sourceAfterCreate.rows[0].row)).toBe(sourceHash);
    const progressAfter = await db.query<{ item_id: string }>(
      'SELECT item_id FROM roadmap_item_progress WHERE user_id = $1 AND item_id = $2', [actorId, canonicalItemId],
    );
    expect(progressAfter.rows).toEqual([]);
    const revisionAfter = await db.query<{ revision: number }>(
      'SELECT revision FROM roadmap_progress_states WHERE user_id = $1', [actorId],
    );
    expect(revisionAfter.rows[0]?.revision ?? 0).toBe(progressRevisionBefore.rows[0]?.revision ?? 0);
    const reviewRowsAfter = await db.query<{ row: unknown }>(
      'SELECT to_jsonb(r) AS row FROM knowledge_review_attempts r WHERE path_id = $1 ORDER BY id', [sourceId],
    );
    expect(hash(reviewRowsAfter.rows.map(row => row.row))).toBe(hash(reviewRowsBefore.rows.map(row => row.row)));
  } finally {
    const matchingPlans = await db.query<{ id: string }>(
      "SELECT id FROM personal_roadmaps WHERE owner_id = $1 AND document->'legacyImport'->>'sourceId' = $2",
      [actorId, sourceId],
    );
    for (const plan of matchingPlans.rows) createdPlanIds.add(plan.id);
    if (createdPlanIds.size || insertedSource) {
      await db.query('BEGIN');
      try {
        if (createdPlanIds.size) {
          await db.query('DELETE FROM personal_roadmap_commands WHERE plan_id = ANY($1::text[])', [[...createdPlanIds]]);
          await db.query('DELETE FROM personal_roadmaps WHERE id = ANY($1::text[]) AND owner_id = $2', [[...createdPlanIds], actorId]);
        }
        if (insertedSource) await db.query('DELETE FROM knowledge_learning_paths WHERE id = $1 AND owner_id = $2', [sourceId, actorId]);
        await db.query('COMMIT');
      } catch (error) { await db.query('ROLLBACK'); throw error; }
    }
    await db.end();
  }
});
