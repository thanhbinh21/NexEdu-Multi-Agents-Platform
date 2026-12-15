import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { ApiResponse, PersonalRoadmapView, SkillSupportRequestView } from '@lms/types';
import pg from 'pg';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const plans = new Set<string>();
const supportRequests = new Set<string>();
const actors = new Set<string>();
const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';

const careerAiScenarios = [
  { locale: 'English', cv: 'Backend Developer. Skills: SQL, Redis, Docker. Used SQL in production, currently learning Redis.', jd: 'Backend engineer. SQL and PostgreSQL required. Docker preferred. Redis not required.' },
  { locale: 'Vietnamese', cv: 'Lập trình viên backend. Kỹ năng: SQL, Redis, Docker. Dự án thực tế dùng SQL cho truy vấn. Đang học Redis.', jd: 'Vị trí lập trình backend. Bắt buộc SQL và PostgreSQL. Ưu tiên Docker. Không yêu cầu Redis.' },
].flatMap(({ locale, cv, jd }) => [
  { locale, kinds: ['CV'], cv, jd: '' },
  { locale, kinds: ['JD'], cv: '', jd },
  { locale, kinds: ['CV', 'JD'], cv, jd },
]);
for (const { locale, kinds, cv, jd } of careerAiScenarios) {
  test(`AI LIVE ${locale} ${kinds.join('+')} analyzes, organizes, saves and reopens`, async ({ page }) => {
    test.skip(process.env.CAREER_AI_LIVE_TEST !== 'true', 'Requires explicit Development LIVE authorization.');
    await login(page);
    if (cv) await page.getByTestId('career-source-cv').fill(cv);
    if (jd) await page.getByTestId('career-source-jd').fill(jd);
    const ai = page.getByRole('radio', { name: /^Phân tích bằng AI/ });
    await expect(ai).toBeEnabled({ timeout: 30_000 });
    await ai.check();
    await page.getByTestId('career-ai-consent').check();
    const analysisStartedAt = Date.now();
    const analyzedWait = page.waitForResponse(response => response.url().endsWith('/roadmap-intelligence/analyze') && response.request().method() === 'POST');
    await page.getByTestId('career-analyze').click();
    const analyzed = await analyzedWait;
    const analysisLatencyMs = Date.now() - analysisStartedAt;
    const analysis = await analyzed.json();
    expect(analyzed.status(), JSON.stringify({ status: analyzed.status(), provider: analysis.data?.provider })).toBe(200);
    expect(analyzed.request().postDataJSON().useAi).toBe(true);
    expect(analysis.data.provider.used).toBe(true);
    await page.getByTestId('career-select-all').check();
    const generationStartedAt = Date.now();
    const generatedWait = page.waitForResponse(response => response.url().endsWith('/roadmap-intelligence/generate-roadmap') && response.request().method() === 'POST');
    await page.getByTestId('career-match').click();
    const generated = await generatedWait;
    const generationLatencyMs = Date.now() - generationStartedAt;
    const generation = await generated.json();
    expect(generated.status(), JSON.stringify({ status: generated.status(), reason: generation.data?.reason })).toBe(200);
    expect(generation.data.provider.used).toBe(true);
    const save = page.getByTestId('career-create-my-roadmap');
    await expect(save).toBeEnabled({ timeout: 30_000 });
    await save.click();
    await page.getByRole('dialog', { name: 'Lưu lộ trình cá nhân?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
    await page.waitForURL(url => /^\/my-roadmaps\/[^/]+$/.test(url.pathname) && !url.pathname.endsWith('/intelligence') && !url.searchParams.has('edit'));
    const id = new URL(page.url()).pathname.split('/').at(-1)!;
    plans.add(id);
    const readback = await page.request.get(`/api/my-roadmaps/${id}`);
    expect(readback.status()).toBe(200);
    const document = (await readback.json()).data.document;
    expect(document.careerSource.sourceKinds).toEqual(kinds);
    expect(document.placements.length).toBeGreaterThan(0);
    await page.reload();
    await expect(page.locator('a[href*="/items/"]').first()).toBeVisible();
    console.info(JSON.stringify({ scope: 'career-ai-live', locale, kinds, planId: id,
      analysisTraceId: analysis.trace_id, analysisModel: analysis.data.provider.model,
      analysisLatencyMs, analysisRequirements: analysis.data.requirements?.length ?? null,
      analysisSkills: analysis.data.skills?.length ?? null, evidenceAnalysisCount: analysis.data.evidenceAnalysis?.length ?? null,
      generationRequestId: generation.data.requestId, generationModel: generation.data.provider.model,
      generationLatencyMs, placements: document.placements.length, stages: document.groups.length,
      contexts: analysis.data.evidenceAnalysis?.map((row: { context: string }) => row.context),
      recommendations: analysis.data.evidenceAnalysis?.map((row: { recommendation: string }) => row.recommendation) }));
  });
}

test('CV/JD navigation never renders the personal library loading screen', async ({ page }) => {
  await loginAs(page, process.env.E2E_STUDENT_FREE_EMAIL!, process.env.E2E_PASSWORD!, '/roadmaps');
  await page.evaluate(() => {
    const library = '[aria-label="Đang tải lộ trình của bạn"]';
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof Element && (node.matches(library) || node.querySelector(library))) {
          document.documentElement.dataset.libraryFlashed = 'true';
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: 'NexEdu AI', exact: true }).click();
  await page.getByRole('link', { name: /Lộ trình từ CV \/ JD/ }).click();
  await expect(page.getByTestId('career-source-cv')).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(origin + '/my-roadmaps/intelligence');
  await expect(page.locator('html')).not.toHaveAttribute('data-library-flashed', 'true');
  await page.goBack();
  await expect(page).toHaveURL(origin + '/roadmaps');
  await page.goForward();
  await expect(page.getByTestId('career-source-jd')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-library-flashed', 'true');
});

for (const kinds of [['CV'], ['JD'], ['CV', 'JD']]) {
  test(`standard ${kinds.join('+')} saves and reopens through the builder`, async ({ page }) => {
    await login(page);
    if (kinds.includes('CV')) await page.getByTestId('career-source-cv').fill('Frontend Developer\nSkills: React, Next.js, TypeScript, Node.js, Docker, CI/CD.');
    if (kinds.includes('JD')) await page.getByTestId('career-source-jd').fill('Role: Full Stack Developer\nRequired: React, Next.js, TypeScript, SQL. Docker preferred.');
    const analysisWait = page.waitForResponse(response => response.url().endsWith('/roadmap-intelligence/analyze') && response.request().method() === 'POST');
    await page.getByTestId('career-analyze').click();
    const analyzed = await analysisWait;
    expect(analyzed.status()).toBe(200);
    expect(analyzed.request().postDataJSON().useAi).toBe(false);
    const master = page.getByTestId('career-select-all');
    const eligible = page.getByTestId('career-skill-row').locator('input[type="checkbox"]:enabled');
    await eligible.first().check();
    await expect(master).toHaveJSProperty('indeterminate', true);
    await expect(master).toHaveAttribute('aria-checked', 'mixed');
    await master.focus();
    await page.keyboard.press('Space');
    await expect(master).toBeChecked();
    await expect(master).toHaveJSProperty('indeterminate', false);
    if (kinds.includes('CV')) {
      await page.getByLabel('Kinh nghiệm của bạn với TypeScript').click();
      await page.getByRole('option', { name: 'Đã dùng · Gợi ý ôn' }).click();
      await expect(page.getByLabel('Mục tiêu với TypeScript')).toHaveText('Ôn tập');
    }
    await page.getByTestId('career-match').click();
    const save = page.getByTestId('career-create-my-roadmap');
    await expect(save).toBeEnabled({ timeout: 30_000 });
    if (kinds.length === 2) {
      await expect(page.getByText('Đang đối chiếu các lộ trình công khai…', { exact: true })).toHaveCount(0);
      for (const width of [1280, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await expect.poll(() => save.evaluate(element => {
          const box = element.getBoundingClientRect();
          return box.top >= 0 && box.bottom <= window.innerHeight ? 'visible' : JSON.stringify({ top: box.top, bottom: box.bottom, viewportHeight: window.innerHeight });
        }), { message: `Save remains visible at viewport width ${width}` }).toBe('visible');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    }
    await save.click();
    await page.getByRole('dialog', { name: 'Lưu lộ trình cá nhân?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
    await page.waitForURL(url => /^\/my-roadmaps\/[^/]+$/.test(url.pathname) && !url.pathname.endsWith('/intelligence') && !url.searchParams.has('edit'));
    const id = new URL(page.url()).pathname.split('/').at(-1)!;
    plans.add(id);
    const readback = await page.request.get(`/api/my-roadmaps/${id}`);
    expect(readback.status()).toBe(200);
    expect((await readback.json()).data.document.careerSource.sourceKinds).toEqual(kinds);
    await page.reload();
    await expect(page.locator('a[href*="/items/"]').first()).toBeVisible();
    await page.goto('/my-roadmaps/intelligence');
    if (kinds.length === 2) await page.locator('button[aria-controls="career-ai-sidebar"][aria-expanded="false"]').click({ timeout: 15_000 });
    await expect(page.locator(`a[href="/my-roadmaps/${id}"]`)).toBeVisible();
  });
}
test.setTimeout(180_000);
// This suite can process a private CV; never capture source text in artifacts.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

function pdfFixture(text: string, pageCount = 1): Buffer {
  const stream = text ? `BT /F1 12 Tf 20 180 Td (${text}) Tj ET` : '';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${Array.from({ length: pageCount }, (_, index) => `${index + 5} 0 R`).join(' ')}] /Count ${pageCount} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    ...Array.from({ length: pageCount }, () => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 240] /Resources << /Font << /F1 3 0 R >> >> /Contents 4 0 R >>'),
  ];
  let content = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(content)); content += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(content);
  content += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(content);
}
async function login(page: Page, admin = false) {
  await loginAs(page, admin ? process.env.E2E_ADMIN_EMAIL! : process.env.E2E_STUDENT_FREE_EMAIL!, process.env.E2E_PASSWORD!, admin ? '/admin' : '/my-roadmaps/intelligence');
}
async function loginAs(page: Page, email: string, password: string, returnTo = '/my-roadmaps/intelligence') {
  await page.goto(`${origin}/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  try {
    await page.waitForURL(url => url.pathname === returnTo, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  } catch (error) {
    throw new Error(`Login navigation failed at ${page.url()}: ${(await page.locator('body').innerText()).slice(0, 800)}`, { cause: error });
  }
}
async function registerActor(page: Page, name: string) {
  const email = `career-skill-${randomUUID()}@nexedu.test`;
  const password = `Development!${randomUUID()}`;
  const session = await createDevelopmentSession({ email, password, name });
  const userId = session.user.id;
  expect(typeof userId).toBe('string');
  actors.add(userId);
  return { id: userId as string, email, password };
}

test.afterEach(async () => {
  if (process.env.E2E_PRESERVE_CAREER_FIXTURES === 'true') return;
  if (!plans.size && !supportRequests.size && !actors.size) return;
  const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(pathToFileURL(path.resolve('scripts/lib/development-targets.mjs')).href);
  const targets = await resolveAndVerifyDevelopmentTargets(actors.size ? ['learning', 'auth'] : ['learning'], { includeGenericOverrides: false });
  const learning = new pg.Client({ connectionString: targets.find((target: { service: string }) => target.service === 'learning').connectionString, connectionTimeoutMillis: 15_000 });
  await learning.connect();
  try {
    await learning.query('BEGIN');
    if (plans.size) {
      await learning.query('DELETE FROM personal_roadmap_commands WHERE plan_id = ANY($1::text[])', [[...plans]]);
      await learning.query('DELETE FROM personal_roadmaps WHERE id = ANY($1::text[])', [[...plans]]);
    }
    if (supportRequests.size) await learning.query('DELETE FROM skill_support_requests WHERE id = ANY($1::text[])', [[...supportRequests]]);
    if (actors.size) {
      const ids = [...actors];
      await learning.query('DELETE FROM skill_support_requests WHERE owner_id = ANY($1::text[])', [ids]);
      await learning.query('DELETE FROM personal_roadmap_commands WHERE owner_id = ANY($1::text[])', [ids]);
      await learning.query('DELETE FROM personal_roadmaps WHERE owner_id = ANY($1::text[])', [ids]);
      for (const table of ['roadmap_item_progress', 'roadmap_progress_states', 'roadmap_cursors']) {
        await learning.query(`DELETE FROM ${table} WHERE user_id = ANY($1::text[])`, [ids]);
      }
    }
    await learning.query('COMMIT');
    plans.clear();
    supportRequests.clear();
  } catch (error) { await learning.query('ROLLBACK'); throw error; }
  finally { await learning.end(); }
  if (actors.size) {
    const auth = new pg.Client({ connectionString: targets.find((target: { service: string }) => target.service === 'auth').connectionString, connectionTimeoutMillis: 15_000 });
    await auth.connect();
    try {
      await auth.query('BEGIN');
      await auth.query('DELETE FROM refresh_tokens WHERE user_id = ANY($1::text[])', [[...actors]]);
      await auth.query('DELETE FROM users WHERE id = ANY($1::text[])', [[...actors]]);
      await auth.query('COMMIT');
      actors.clear();
    } catch (error) { await auth.query('ROLLBACK'); throw error; }
    finally { await auth.end(); }
  }
});

test('skill composition preview creates one canonical roadmap with safe retries and owner isolation', async ({ page, browser }) => {
  const owner = await registerActor(page, 'Career composition integration fixture A');
  await loginAs(page, owner.email, owner.password, '/my-roadmaps');
  const other = await registerActor(page, 'Career composition integration fixture B');
  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  try {
    await loginAs(otherPage, other.email, other.password, '/my-roadmaps');

    const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
    expect(catalogResponse.status()).toBe(200);
    const dataset = (await catalogResponse.json()).data.dataset;
    const sqlRoute = dataset.roadmaps.find((roadmap: { id: string }) => roadmap.id === 'roadmap.sql');
    const mysqlRoute = dataset.roadmaps.find((roadmap: { id: string }) => roadmap.id === 'roadmap.mysql');
    expect(sqlRoute?.placements).toHaveLength(8);
    expect(sqlRoute.placements.map((placement: { itemId: string }) => placement.itemId)).toContain('sql');
    expect(mysqlRoute?.placements.map((placement: { itemId: string }) => placement.itemId)).toContain('sql');

    const skills = [
      { id: 'goal-sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: sqlRoute.id } },
      { id: 'catalog-mysql', label: 'MySQL', priority: 'NICE', catalogRef: { kind: 'ROADMAP', id: mysqlRoute.id } },
      { id: 'goal-unknown', label: 'UncataloguedQuantumWidget', priority: 'NICE' },
    ];
    const previewResponse = await page.request.post('/api/my-roadmaps/preview', {
      headers: { Origin: origin }, data: { mode: 'SKILLS', skills },
    });
    expect(previewResponse.status()).toBe(200);
    const preview = (await previewResponse.json()).data;
    const composition = preview.skillComposition;
    expect(composition.outcomes.map((outcome: { status: string }) => outcome.status)).toEqual(['FULL_ROADMAP', 'FULL_ROADMAP', 'UNSUPPORTED']);
    expect(composition.outcomes[2].itemIds).toEqual([]);
    const sqlItems = sqlRoute.placements.map((placement: { itemId: string }) => placement.itemId);
    const mysqlItems = mysqlRoute.placements.map((placement: { itemId: string }) => placement.itemId);
    expect(new Set(composition.canonicalItems.map((item: { itemId: string }) => item.itemId))).toEqual(new Set([...sqlItems, ...mysqlItems]));
    expect(composition.canonicalItems.filter((item: { itemId: string }) => item.itemId === 'sql')).toHaveLength(1);
    const sharedSql = composition.canonicalItems.find((item: { itemId: string }) => item.itemId === 'sql');
    expect(sharedSql.sourceSkillIds).toEqual(expect.arrayContaining(['goal-sql', 'catalog-mysql']));
    expect(sharedSql.sourceRoadmapIds).toEqual(expect.arrayContaining([sqlRoute.id, mysqlRoute.id]));
    expect(preview.document.privateItems).toEqual([]);
    expect(preview.document.placements).toHaveLength(new Set([...sqlItems, ...mysqlItems]).size);

    const invalidReference = await page.request.post('/api/my-roadmaps/preview', {
      headers: { Origin: origin },
      data: { mode: 'SKILLS', skills: [{ id: 'manual-kubernetes', label: 'Kubernetes', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: sqlRoute.id } }] },
    });
    expect(invalidReference.status()).toBe(409);
    const staleCreate = await page.request.post('/api/my-roadmaps', {
      headers: { Origin: origin },
      data: { commandId: randomUUID(), title: 'SQL and MySQL development plan', mode: 'SKILLS', skills: skills.map((skill, index) => index === 0 ? { ...skill, priority: 'NICE' } : skill), sourceFingerprint: preview.sourceFingerprint },
    });
    expect(staleCreate.status()).toBe(409);

    const command = { commandId: randomUUID(), title: 'SQL and MySQL development plan', mode: 'SKILLS', skills, sourceFingerprint: preview.sourceFingerprint };
    const createResponse = await page.request.post('/api/my-roadmaps', { headers: { Origin: origin }, data: command });
    expect(createResponse.status()).toBe(201);
    const created = (await createResponse.json()).data;
    plans.add(created.planId);
    expect(created.replayed).toBe(false);
    const replay = await page.request.post('/api/my-roadmaps', { headers: { Origin: origin }, data: command });
    expect(replay.status()).toBe(200);
    expect((await replay.json()).data).toMatchObject({ planId: created.planId, replayed: true });

    const getPlan = async () => page.request.get(`/api/my-roadmaps/${created.planId}`);
    const initialResponse = await getPlan();
    expect(initialResponse.status()).toBe(200);
    const initial = (await initialResponse.json()).data;
    expect(initial.sourceRoadmapId).toBeNull();
    expect(initial.document.privateItems).toEqual([]);
    expect(initial.document.skillSources.find((source: { id: string }) => source.id === 'goal-unknown')).toMatchObject({ support: 'UNSUPPORTED', itemIds: [] });
    expect(new Set(initial.document.placements.map((placement: { ref: { kind: string; itemId?: string } }) => placement.ref.kind === 'CANONICAL' ? placement.ref.itemId : `private:${placement.ref.kind}`))).toEqual(new Set([...sqlItems, ...mysqlItems]));

    const crossOwner = await otherPage.request.get(`${origin}/api/my-roadmaps/${created.planId}`);
    expect(crossOwner.status()).toBe(404);
    const customized = await page.request.put(`/api/my-roadmaps/${created.planId}`, {
      headers: { Origin: origin }, data: { commandId: randomUUID(), expectedRevision: initial.revision, title: `${command.title} — revised`, document: initial.document },
    });
    expect(customized.status()).toBe(200);
    const staleRevision = await page.request.put(`/api/my-roadmaps/${created.planId}`, {
      headers: { Origin: origin }, data: { commandId: randomUUID(), expectedRevision: initial.revision, title: 'Should not overwrite', document: initial.document },
    });
    expect(staleRevision.status()).toBe(409);
    const unchanged = (await (await getPlan()).json()).data;
    expect(unchanged.title).toBe(`${command.title} — revised`);

    const canonical = initial.document.placements.find((placement: { ref: { kind: string; itemId?: string } }) => placement.ref.kind === 'CANONICAL' && placement.ref.itemId === 'sql');
    expect(canonical).toBeTruthy();
    const progress = await page.request.put(`/api/my-roadmaps/${created.planId}/progress`, {
      headers: { Origin: origin },
      data: {
        commandId: randomUUID(), expectedPlanRevision: initial.revision + 1, expectedProgressRevision: initial.progress.progressRevision,
        statusChange: { placementId: canonical.id, status: 'LEARNING' }, cursorPlacementId: canonical.id,
        placementContext: { placementId: canonical.id, note: 'Integration fixture learning note', skipped: false },
      },
    });
    expect(progress.status()).toBe(200);
    const learned = (await (await getPlan()).json()).data;
    expect(learned.progress.statuses[canonical.id]).toBe('LEARNING');
    expect(learned.progress.cursorPlacementId).toBe(canonical.id);
    expect(learned.progress.notes[canonical.id]).toBe('Integration fixture learning note');
    expect(learned.progress.affectsMastery).toBe(false);
    const itemResponse = await page.request.get(`/api/my-roadmaps/${created.planId}/items/${canonical.id}`);
    expect(itemResponse.status()).toBe(200);
    const item = (await itemResponse.json()).data;
    expect(item).toMatchObject({ kind: 'CANONICAL', ref: { kind: 'CANONICAL', itemId: 'sql' } });
    expect(item.view.item.content.coreIdeas.length + item.view.item.content.outcomes.length).toBeGreaterThan(0);
  } finally {
    await otherContext.close();
  }
});

test('synthetic CV, catalog add and skill review create one complete My Roadmap and open Learning @a11y', async ({ page }) => {
  test.setTimeout(180_000);
  const actor = await registerActor(page, 'Career CV browser integration fixture');
  await loginAs(page, actor.email, actor.password, '/my-roadmaps');
  await page.goto('/my-roadmaps/intelligence');

  const marker = `SyntheticCVMarker${randomUUID()}`;
  const pdfText = `TypeScript SQL Docker Elixir ${marker}`;
  const upload = page.getByTestId('career-upload-cv');
  await upload.setInputFiles({ name: 'nexedu-synthetic-cv.pdf', mimeType: 'application/pdf', buffer: pdfFixture(pdfText) });
  const cv = page.getByTestId('career-source-cv');
  await expect(cv).toHaveValue(/TypeScript SQL Docker Elixir/, { timeout: 30_000 });

  const analysisRequest = page.waitForResponse(response => response.url().endsWith('/roadmap-intelligence/analyze') && response.request().method() === 'POST');
  await page.getByTestId('career-analyze').click();
  const analysisResponse = await analysisRequest;
  expect(analysisResponse.status()).toBe(200);
  expect(analysisResponse.request().postDataJSON().useAi).toBe(false);
  const analysis = (await analysisResponse.json()).data;
  expect(analysis.provider.used).toBe(false);
  const extracted = analysis.requirements as Array<{ id: string; label: string; sourceKind: string; sourceText: string; start: number; end: number }>;
  const labels = extracted.map(requirement => requirement.label.toLowerCase());
  expect(labels).toEqual(expect.arrayContaining(['typescript', 'sql', 'docker', 'elixir']));
  expect(extracted.every(requirement => requirement.sourceKind === 'CV')).toBe(true);
  for (const requirement of extracted) {
    expect(requirement.start).toBeGreaterThanOrEqual(0);
    expect(requirement.end).toBeGreaterThan(requirement.start);
    expect(pdfText.slice(requirement.start, requirement.end)).toBe(requirement.sourceText);
    expect(requirement.sourceText.toLowerCase()).toBe(requirement.label.toLowerCase());
  }
  const typeScript = extracted.find(requirement => requirement.label.toLowerCase() === 'typescript');
  const sql = extracted.find(requirement => requirement.label.toLowerCase() === 'sql');
  const elixir = extracted.find(requirement => requirement.label.toLowerCase() === 'elixir');
  if (!typeScript || !sql || !elixir) throw new Error('Synthetic CV did not yield the expected review requirements.');

  await page.getByTestId('career-select-all').click();
  const skippedCheckbox = page.getByTestId(`career-requirement-${typeScript.id}`);
  await expect(skippedCheckbox).toBeChecked();
  await skippedCheckbox.uncheck();
  await expect(page.getByTestId(`career-requirement-${sql.id}`)).toBeChecked();
  await expect(page.getByTestId(`career-requirement-${elixir.id}`)).toBeChecked();

  const catalogSearch = page.getByTestId('career-catalog-search');
  await catalogSearch.fill('UncataloguedQuantumWidget');
  await expect(page.locator('[data-testid^="career-catalog-result-"]')).toHaveCount(0);
  const addCatalogSkill = page.locator('section[aria-labelledby="career-catalog-title"] button').filter({ hasText: /Th.m v.o danh s.ch/ });
  await expect(addCatalogSkill).toBeDisabled();
  await catalogSearch.fill('TypeScript');
  await page.getByTestId('career-catalog-result-roadmap.typescript').click();
  await addCatalogSkill.click();
  await expect(page.getByTestId('career-catalog-feedback')).toContainText('đã có trong danh sách');
  await expect(skippedCheckbox).not.toBeChecked();
  await catalogSearch.fill('MySQL');
  const mysqlResult = page.getByTestId('career-catalog-result-roadmap.mysql');
  await expect(mysqlResult).toBeVisible();
  await mysqlResult.click();
  await expect(mysqlResult).toHaveAttribute('aria-pressed', 'true');
  await addCatalogSkill.click();
  await expect(page.getByTestId('career-catalog-feedback')).toContainText('Đã thêm MySQL vào danh sách kỹ năng');
  await expect(page.getByText('MySQL', { exact: true })).toBeVisible();
  await expect(page.getByTestId('career-skill-row').filter({ has: page.getByText('MySQL', { exact: true }) })).toHaveCount(1);
  await catalogSearch.fill('MySQL');
  await page.getByTestId('career-catalog-result-roadmap.mysql').click();
  await addCatalogSkill.click();
  await expect(page.getByTestId('career-catalog-feedback')).toContainText('Kỹ năng MySQL đã có trong danh sách');
  await expect(page.getByTestId('career-skill-row').filter({ has: page.getByText('MySQL', { exact: true }) })).toHaveCount(1);

  const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
  expect(catalogResponse.status()).toBe(200);
  const dataset = (await catalogResponse.json()).data.dataset;
  const sqlRoute = dataset.roadmaps.find((roadmap: { id: string }) => roadmap.id === 'roadmap.sql');
  const dockerRoute = dataset.roadmaps.find((roadmap: { id: string }) => roadmap.id === 'roadmap.docker');
  const mysqlRoute = dataset.roadmaps.find((roadmap: { id: string }) => roadmap.id === 'roadmap.mysql');
  expect(sqlRoute?.placements).toHaveLength(8);
  expect(dockerRoute?.placements.length).toBeGreaterThan(0);
  expect(mysqlRoute?.placements).toHaveLength(3);
  const expectedItems = new Set(['sql', 'docker', 'mysql-innodb-engine']);

  const previewWait = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps/preview') && response.request().method() === 'POST');
  await page.getByTestId('career-match').click();
  const previewResponse = await previewWait;
  expect(previewResponse.status()).toBe(200);
  const previewBody = previewResponse.request().postDataJSON();
  expect(previewBody.mode).toBe('SKILLS');
  expect(previewBody.skills.some((skill: { label: string; catalogRef?: { kind: string; id: string } }) => skill.label === 'MySQL' && skill.catalogRef?.id === 'roadmap.mysql')).toBe(true);
  expect(previewBody.skills.some((skill: { label: string }) => skill.label === 'TypeScript')).toBe(false);
  expect(JSON.stringify(previewBody)).not.toContain(marker);
  const preview = (await previewResponse.json()).data;
  const outcomes = preview.skillComposition.outcomes as Array<{ label: string; status: string; itemIds: string[]; skillId: string }>;
  const sqlOutcome = outcomes.find(outcome => outcome.label.toLowerCase() === 'sql');
  const dockerOutcome = outcomes.find(outcome => outcome.label.toLowerCase() === 'docker');
  const mysqlOutcome = outcomes.find(outcome => outcome.label.toLowerCase() === 'mysql');
  const elixirOutcome = outcomes.find(outcome => outcome.label.toLowerCase() === 'elixir');
  expect(sqlOutcome).toMatchObject({ status: 'ITEM_ONLY', scopeCoverage: 'FULL', itemIds: ['sql'] });
  expect(dockerOutcome).toMatchObject({ status: 'ITEM_ONLY', scopeCoverage: 'FULL', itemIds: ['docker'] });
  expect(mysqlOutcome).toMatchObject({ status: 'ITEM_ONLY', scopeCoverage: 'PARTIAL', itemIds: ['mysql-innodb-engine'] });
  expect(elixirOutcome).toMatchObject({ status: 'UNSUPPORTED', itemIds: [] });
  expect(preview.document.privateItems).toEqual([expect.objectContaining({ purpose: 'UNSUPPORTED_SKILL', title: 'Elixir' })]);
  expect(new Set(preview.document.placements.flatMap((placement: { ref: { kind: string; itemId?: string } }) => placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []))).toEqual(expectedItems);
  expect(preview.document.placements.filter((placement: { ref: { kind: string; itemId?: string } }) => placement.ref.kind === 'CANONICAL' && placement.ref.itemId === 'sql')).toHaveLength(1);
  expect(preview.document.skillSources.find((source: { id: string }) => source.id === elixirOutcome.skillId)).toMatchObject({ support: 'UNSUPPORTED', itemIds: [] });
  expect(await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }))).not.toContain(marker);

  await page.getByText('Nội dung theo kỹ năng', { exact: false }).click();
  await expect(page.getByTestId(`career-skill-outcome-${elixirOutcome.skillId}`)).toContainText(/Ch.a c. n.i dung/);
  await page.getByTestId('career-back-to-skills').click();
  await expect(skippedCheckbox).not.toBeChecked();
  await expect(page.getByTestId(`career-requirement-${sql.id}`)).toBeChecked();
  await expect(page.getByTestId(`career-requirement-${elixir.id}`)).toBeChecked();
  await expect(page.getByTestId('career-skill-row').filter({ has: page.getByText('MySQL', { exact: true }) })).toHaveCount(1);

  const again = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps/preview') && response.request().method() === 'POST');
  await page.getByTestId('career-match').click();
  expect((await again).status()).toBe(200);
  const titleField = page.getByTestId('career-roadmap-title');
  await expect(titleField).toHaveValue(/CV/);
  const title = await titleField.inputValue();
  const create = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps') && response.request().method() === 'POST');
  await page.getByTestId('career-create-my-roadmap').click();
  await page.getByRole('dialog', { name: 'Lưu lộ trình cá nhân?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
  const createdResponse = await create;
  expect(createdResponse.status()).toBe(201);
  const planId = (await createdResponse.json()).data.planId as string;
  plans.add(planId);
  await page.waitForURL(url => url.pathname === `/my-roadmaps/${planId}` && !url.searchParams.has('edit'));
  await expect(page.locator('a[href*="/items/"]').first()).toBeVisible({ timeout: 30_000 });
  const saved = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data as PersonalRoadmapView;
  expect(saved.title).toBe(title);
  expect(saved.sourceRoadmapId).toBeNull();
  expect(saved.document.privateItems).toEqual(preview.document.privateItems);
  expect(saved.document.careerSource).toEqual({ version: 2, sourceKinds: ['CV'] });
  expect(new Set(saved.document.placements.flatMap(placement => placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []))).toEqual(expectedItems);
  expect(saved.document.skillSources?.find(source => source.id === elixirOutcome.skillId)).toMatchObject({ support: 'UNSUPPORTED', itemIds: [] });
  expect(JSON.stringify(saved)).not.toContain(marker);

  await page.goto(`/my-roadmaps/${planId}`);
  const sqlPlacement = saved.document.placements.find(placement => placement.ref.kind === 'CANONICAL' && placement.ref.itemId === 'sql');
  if (!sqlPlacement) throw new Error('The aggregated My Roadmap did not include canonical SQL.');
  await page.goto(`/my-roadmaps/${planId}/items/${encodeURIComponent(sqlPlacement.id)}`);
  await expect(page.getByRole('heading').filter({ hasText: /Ki.n th.c c.t l.i/ })).toBeVisible();
  await page.getByRole('combobox', { name: 'Trạng thái' }).click();
  await page.getByRole('option', { name: 'Đang học', exact: true }).click();
  const progress = page.waitForResponse(response => response.url().endsWith('/progress') && response.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Lưu tiến độ', exact: true }).click();
  expect((await progress).status()).toBe(200);
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Trạng thái' })).toHaveText('Đang học');
  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.filter(issue => ['serious', 'critical'].includes(issue.impact ?? '')).map(issue => issue.id)).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('placeholder-only V2 roadmap saves notes and remains information-only, with idempotent support', async ({ page }) => {
  test.setTimeout(120_000);
  const actor = await registerActor(page, 'Career unsupported-only browser fixture');
  await loginAs(page, actor.email, actor.password, '/my-roadmaps');
  await page.goto('/my-roadmaps/intelligence');
  const label = 'NexEdu Fixture Language';
  await page.getByTestId('career-source-jd').fill('Skills: ' + label);

  const analysisWait = page.waitForResponse(response => response.url().endsWith('/roadmap-intelligence/analyze') && response.request().method() === 'POST');
  await page.getByTestId('career-analyze').click();
  const analysisResponse = await analysisWait;
  expect(analysisResponse.status()).toBe(200);
  expect(analysisResponse.request().postDataJSON().useAi).toBe(false);
  const requirements = (await analysisResponse.json()).data.requirements as Array<{ id: string; label: string }>;
  const unknown = requirements.find(requirement => requirement.label === label);
  expect(unknown).toBeTruthy();
  await page.getByRole('checkbox', { name: 'Chọn ' + label, exact: true }).check();

  const unsupportedPreviewWait = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps/preview') && response.request().method() === 'POST');
  await page.getByTestId('career-match').click();
  const unsupportedPreviewResponse = await unsupportedPreviewWait;
  expect(unsupportedPreviewResponse.status()).toBe(200);
  const unsupportedPreview = (await unsupportedPreviewResponse.json()).data;
  expect(unsupportedPreview.skillComposition.canonicalItems).toHaveLength(0);
  expect(unsupportedPreview.document.placements).toHaveLength(1);
  expect(unsupportedPreview.document.privateItems).toEqual([expect.objectContaining({ purpose: 'UNSUPPORTED_SKILL', title: label })]);
  const outcome = unsupportedPreview.skillComposition.outcomes.find((item: { label: string }) => item.label === label);
  expect(outcome).toMatchObject({ status: 'UNSUPPORTED', itemIds: [] });
  await page.getByText('Nội dung theo kỹ năng', { exact: false }).click();
  await expect(page.getByTestId('career-skill-outcome-' + outcome.skillId)).toContainText(/Ch.a c. n.i dung/);
  await expect(page.getByTestId('career-create-my-roadmap')).toBeEnabled();

  await page.getByTestId('career-skill-outcome-' + outcome.skillId).getByRole('button', { name: /Y.u c.u b. sung/ }).click();
  const supportSubmit = page.waitForResponse(response => response.url().endsWith('/api/skill-support-requests') && response.request().method() === 'POST');
  await page.getByRole('button', { name: /G.i y.u c.u/ }).click();
  await page.getByRole('dialog', { name: 'Gửi yêu cầu bổ sung?' }).getByRole('button', { name: 'Gửi yêu cầu' }).click();
  const supportResponse = await supportSubmit;
  expect(supportResponse.status()).toBe(201);
  const supportCommand = supportResponse.request().postDataJSON();
  const firstRequest = (await supportResponse.json()).data as SkillSupportRequestView;
  supportRequests.add(firstRequest.id);
  expect(firstRequest).toMatchObject({ label, status: 'OPEN' });
  const replay = await page.request.post('/api/skill-support-requests', { headers: { Origin: origin }, data: supportCommand });
  expect(replay.status()).toBe(201);
  expect((await replay.json()).data.id).toBe(firstRequest.id);
  const listedRequests = (await (await page.request.get('/api/skill-support-requests')).json()).data as SkillSupportRequestView[];
  expect(listedRequests.filter((item) => item.label === label)).toHaveLength(1);
  const emptyPlans = (await (await page.request.get('/api/my-roadmaps')).json()).data;
  expect(emptyPlans.entries).toEqual([]);

  await page.getByRole('button', { name: 'Tùy chỉnh ' + label }).click();
  const note = 'Ghi chú tổng hợp để bổ sung sau';
  await page.getByLabel('Ghi chú riêng').fill(note);
  await page.getByTestId('career-roadmap-title').fill('My Roadmap cho kỹ năng đang bổ sung');
  await page.getByTestId('career-refresh-preview').click();
  const create = page.waitForResponse((response) => response.url().endsWith('/api/my-roadmaps') && response.request().method() === 'POST');
  await page.getByTestId('career-create-my-roadmap').click();
  await page.getByRole('dialog', { name: 'Lưu lộ trình cá nhân?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
  const response = await create;
  expect(response.status()).toBe(201);
  const planId = (await response.json()).data.planId as string;
  plans.add(planId);
  await page.waitForURL((url) => url.pathname === '/my-roadmaps/' + planId);
  const readback = (await (await page.request.get('/api/my-roadmaps/' + planId)).json()).data as PersonalRoadmapView;
  expect(readback.title).toBe('My Roadmap cho kỹ năng đang bổ sung');
  const placement = readback.document.placements[0]!;
  expect(readback.progress.notes?.[placement.id]).toBe(note);
  expect(readback.progress.statuses?.[placement.id]).toBeUndefined();
  expect(readback.summary.percent).toBeNull();
  await page.reload();
  expect((await (await page.request.get('/api/my-roadmaps/' + planId)).json()).data.document).toEqual(readback.document);
});

test('V2 reviews both sources together and opens a system roadmap before any save @a11y', async ({ page }) => {
  const actor = await registerActor(page, 'Career review screenshot fixture');
  await loginAs(page, actor.email, actor.password);
  const count = (await (await page.request.get('/api/my-roadmaps')).json()).data.total;
  await page.setViewportSize({ width: 1280, height: 800 });
  const capture = async (name: string) => {
    if (process.env.CV_JD_SCREENSHOT_DIR) await page.getByRole('main').screenshot({
      path: path.join(process.env.CV_JD_SCREENSHOT_DIR, name), animations: 'disabled',
      style: '.glass-navbar, [aria-label="Thông báo xác thực"], nextjs-portal { visibility: hidden }',
    });
  };
  const cv = page.getByTestId('career-source-cv');
  const jd = page.getByTestId('career-source-jd');
  await expect(cv).toBeVisible();
  await expect(jd).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Mục tiêu' })).toHaveCount(0);
  await cv.focus();
  await expect(cv).toBeFocused();
  await cv.fill('Backend Developer\nSkills: Node.js, NodeJS, Docker, Redis, Redis.');
  await jd.fill('Role: Backend Developer at FPT\nJava and SQL required. Docker preferred. React Native is a plus.\nSkills: NexEdu Fixture Language.');
  await capture('01-cv-jd.png');
  await expect(page.getByTestId('career-analyze')).toBeEnabled();
  const analysis = page.waitForResponse((response) => response.url().endsWith('/roadmap-intelligence/analyze'));
  await page.getByTestId('career-analyze').click();
  const analyzed = await analysis;
  expect(analyzed.status()).toBe(200);
  expect(analyzed.request().postDataJSON()).toMatchObject({ version: 2, useAi: false, sources: [{ kind: 'CV' }, { kind: 'JD' }] });
  await expect(page.getByRole('heading', { name: 'Rà soát kỹ năng' })).toBeFocused();
  const rows = page.getByTestId('career-skill-row');
  const row = (label: string) => rows.filter({ has: page.getByRole('checkbox', { name: 'Chọn ' + label, exact: true }) });
  await expect(row('Node.js')).toHaveCount(1);
  await expect(row('React Native')).toHaveCount(1);
  await expect(row('Docker')).toContainText('Có bằng chứng từ CV');
  await expect(row('Java')).toContainText('Chưa thấy bằng chứng trong CV');
  await page.getByRole('checkbox', { name: 'Chọn NexEdu Fixture Language', exact: true }).check();
  await page.getByTestId('career-select-all').click();
  await capture('02-skill-review.png');

  await page.route('**/api/my-roadmaps/preview', (route) => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, code: 503, message: 'Unavailable', data: null, trace_id: 'career-preview-retry' }),
  }), { times: 1 });
  await page.getByTestId('career-match').click();
  await expect(page.getByText('Chưa thể tạo bản xem trước. Lựa chọn vẫn được giữ để bạn kiểm tra và thử lại.', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở trình tạo lộ trình thủ công' })).toBeVisible();
  await page.getByTestId('career-match').click();
  await expect(page.getByRole('heading', { name: 'Bản xem trước lộ trình cá nhân' })).toBeVisible();
  const recommendation = page.getByRole('link', { name: /^Mở lộ trình /  }).first();
  await expect(recommendation).toHaveAttribute('href', /^\/roadmaps\//);
  await expect(page.getByTestId('career-create-my-roadmap')).toBeEnabled();
  const previewGraph = page.getByRole('region', { name: 'Kỹ năng và các phần trong bản xem trước' });
  await expect(previewGraph.getByText('Chủ đề sql', { exact: true })).toHaveCount(0);
  await expect(previewGraph.getByText('Nhóm chưa có mục.')).toHaveCount(0);
  await expect(previewGraph.getByText('NexEdu Fixture Language', { exact: true }).first()).toBeVisible();
  await capture('03-my-roadmap-preview.png');
  const [publicRoadmap] = await Promise.all([page.waitForEvent('popup'), recommendation.click()]);
  await publicRoadmap.waitForLoadState('domcontentloaded');
  await expect(publicRoadmap).toHaveURL(/\/roadmaps\//);
  await publicRoadmap.close();
  expect((await (await page.request.get('/api/my-roadmaps')).json()).data.total).toBe(count);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await capture('03-my-roadmap-preview-mobile.png');
  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.filter(issue => ['serious', 'critical'].includes(issue.impact ?? '')).map(issue => issue.id)).toEqual([]);
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('Admin triages a learner skill request without publishing content @a11y', async ({ page, browser }) => {
  await login(page);
  const label = `Career triage fixture ${Date.now()}`;
  const request = await page.evaluate(async (skillLabel) => {
    const response = await fetch('/api/skill-support-requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commandId: crypto.randomUUID(), skillLabel }) });
    return { status: response.status, body: await response.json() as ApiResponse<SkillSupportRequestView> };
  }, label);
  expect([200, 201]).toContain(request.status);
  const supportRequestId = request.body.data?.id;
  if (!supportRequestId) throw new Error('Skill support request response did not include an ID.');
  supportRequests.add(supportRequestId);
  const context = await browser.newContext();
  const adminPage = await context.newPage();
  try {
    await login(adminPage, true);
    await adminPage.goto('/admin/skill-support-requests');
    await adminPage.getByRole('row').filter({ has: adminPage.getByText(label, { exact: true }) })
      .getByRole('button', { name: 'Xem & xử lý', exact: true }).click();
    await adminPage.getByLabel('Trạng thái xử lý', { exact: true }).click();
    await adminPage.getByRole('option', { name: /Đã đóng|CLOSED/i }).click();
    await adminPage.getByLabel('Ghi chú nội bộ', { exact: true }).fill('Technical development fixture; no editorial promise.');
    await adminPage.getByRole('button', { name: 'Lưu xử lý', exact: true }).click();
    await expect(adminPage.getByRole('status').filter({ hasText: 'Đã lưu xử lý' })).toBeVisible();
    const response = await page.request.get('/api/skill-support-requests');
    const body = await response.json();
    const listed = body as ApiResponse<SkillSupportRequestView[]>;
    expect(listed.data?.find(item => item.id === supportRequestId)?.status).toBe('CLOSED');
    const axe = await new AxeBuilder({ page: adminPage }).include('main').analyze();
    expect(axe.violations.filter(issue => ['serious', 'critical'].includes(issue.impact ?? '')).map(issue => issue.id)).toEqual([]);
  } finally { await context.close(); }
});

test('extracts CV and JD PDF locally and gives truthful fallback for scan-only or over-limit files', async ({ page, browser }) => {
  await login(page);
  const cvUpload = page.getByTestId('career-upload-cv');
  const jdUpload = page.getByTestId('career-upload-jd');
  await cvUpload.setInputFiles({ name: 'synthetic-cv.pdf', mimeType: 'application/pdf', buffer: pdfFixture('Java SQL developer with API experience') });
  const cv = page.getByTestId('career-source-cv');
  await expect(cv).toHaveValue(/Java SQL/, { timeout: 30_000 });
  await expect(cvUpload).toBeEnabled();
  await jdUpload.setInputFiles({ name: 'synthetic-jd.pdf', mimeType: 'application/pdf', buffer: pdfFixture('Required Java SQL REST API development') });
  const jd = page.getByTestId('career-source-jd');
  await expect(jd).toHaveValue(/Required Java SQL/, { timeout: 30_000 });
  await expect(jdUpload).toBeEnabled();
  const cvFileLabel = page.getByRole('region', { name: 'CV của bạn' });
  const jdFileLabel = page.getByRole('region', { name: 'Mô tả công việc (JD)' });
  await expect(cvFileLabel).toContainText('synthetic-cv.pdf');
  await expect(cvFileLabel).not.toContainText('synthetic-jd.pdf');
  await expect(jdFileLabel).toContainText('synthetic-jd.pdf');
  await expect(jdFileLabel).not.toContainText('synthetic-cv.pdf');

  const pdfContext = await browser.newContext({ offline: true });
  const pdfPage = await pdfContext.newPage();
  const renderTwoColumnPdf = async (title: string, left: { heading: string; paragraphs: [string, string] }, right: { heading: string; paragraphs: [string, string] }) => {
    await pdfPage.setContent(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>
      @page { size: A4; margin: 18mm; }
      body { font-family: Arial, "Segoe UI", sans-serif; font-size: 12pt; color: #111; }
      .columns { display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; }
      h1 { font-size: 18pt; } h2 { font-size: 14pt; }
    </style></head><body><h1>${title}</h1><main class="columns">
      <section><h2>${left.heading}</h2><p>${left.paragraphs[0]}</p><p>${left.paragraphs[1]}</p></section>
      <section><h2>${right.heading}</h2><p>${right.paragraphs[0]}</p><p>${right.paragraphs[1]}</p></section>
    </main></body></html>`);
    await pdfPage.evaluate(async () => { await document.fonts.ready; });
    return pdfPage.pdf({ format: 'A4', printBackground: true });
  };
  let vietnameseCvPdf: Buffer;
  let vietnameseJdPdf: Buffer;
  try {
    vietnameseCvPdf = await renderTwoColumnPdf('Hồ sơ ứng viên', { heading: 'Kinh nghiệm', paragraphs: ['Phát triển ứng dụng với Java và Spring Boot.', 'Tối ưu truy vấn SQL và phân tích dữ liệu.'] }, { heading: 'Kỹ năng', paragraphs: ['Xây dựng API REST và kiểm thử phần mềm.', 'Làm việc với Git và Docker.'] });
    vietnameseJdPdf = await renderTwoColumnPdf('Mô tả công việc', { heading: 'Yêu cầu', paragraphs: ['Phát triển dịch vụ backend bằng Java.', 'Thiết kế API REST có thể mở rộng.'] }, { heading: 'Kỹ năng', paragraphs: ['Truy vấn SQL và tối ưu dữ liệu.', 'Giao tiếp hiệu quả với nhóm kỹ thuật.'] });
  } finally { await pdfContext.close(); }

  await cvUpload.setInputFiles({ name: 'vietnamese-two-column.pdf', mimeType: 'application/pdf', buffer: vietnameseCvPdf });
  await expect(cv).toHaveValue(/Phát triển ứng dụng/, { timeout: 30_000 });
  await expect(cvUpload).toBeEnabled();
  const vietnameseCvText = await cv.inputValue();
  for (const text of ['Java', 'SQL', 'API REST', 'Kinh nghiệm', 'Kỹ năng', 'Phát triển ứng dụng']) expect(vietnameseCvText).toContain(text);

  await jdUpload.setInputFiles({ name: 'vietnamese-jd-two-column.pdf', mimeType: 'application/pdf', buffer: vietnameseJdPdf });
  await expect(jd).toHaveValue(/Phát triển dịch vụ backend/, { timeout: 30_000 });
  await expect(jdUpload).toBeEnabled();
  const vietnameseJdText = await jd.inputValue();
  for (const text of ['Java', 'SQL', 'API REST', 'Yêu cầu', 'Kỹ năng', 'Phát triển dịch vụ backend']) expect(vietnameseJdText).toContain(text);

  await expect(cvUpload).toBeEnabled();
  await cvUpload.setInputFiles({ name: 'malformed.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF') });
  await expect(page.getByText(/Tệp không có chữ ký PDF hợp lệ/)).toBeVisible({ timeout: 30_000 });
  await expect(cv).toHaveValue(vietnameseCvText);

  await expect(cvUpload).toBeEnabled();
  await cvUpload.setInputFiles({ name: 'scan-only.pdf', mimeType: 'application/pdf', buffer: pdfFixture('') });
  await expect(page.getByText(/Không tìm thấy văn bản.*dán nội dung/i)).toBeVisible({ timeout: 30_000 });
  await expect(cvUpload).toBeEnabled();
  await cvUpload.setInputFiles({ name: 'too-many-pages.pdf', mimeType: 'application/pdf', buffer: pdfFixture('Java SQL', 21) });
  await expect(page.getByText(/PDF vượt quá 20 trang/)).toBeVisible({ timeout: 30_000 });
  await expect(cvUpload).toBeEnabled();
  await cvUpload.setInputFiles({ name: 'too-large.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(page.getByText(/PDF vượt quá giới hạn 5 MiB/)).toBeVisible({ timeout: 30_000 });
  await expect(cv).toHaveValue(vietnameseCvText);
  await expect(jd).toHaveValue(vietnameseJdText);
  await expect(page.getByTestId('career-analyze')).toBeEnabled();
});

test('unsupported node opens as information with no lesson, quiz or completion', async ({ page }) => {
  await login(page);
  const created = await page.request.post('/api/my-roadmaps', { headers: { Origin: 'http://localhost:3000' }, data: { commandId: crypto.randomUUID(), mode: 'BLANK', title: 'Career unsupported UI fixture' } });
  expect(created.status()).toBe(201);
  const planId = (await created.json()).data.planId;
  plans.add(planId);
  const plan = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
  const id = crypto.randomUUID();
  plan.document.privateItems.push({ id, title: 'Synthetic unsupported skill', description: '', purpose: 'UNSUPPORTED_SKILL' });
  plan.document.placements.push({ id: `private.${id}`, ref: { kind: 'PRIVATE', privateItemId: id }, groupId: plan.document.groups[0].id, order: 0, importance: 'REQUIRED', context: '' });
  const saved = await page.request.put(`/api/my-roadmaps/${planId}`, { headers: { Origin: 'http://localhost:3000' }, data: { commandId: crypto.randomUUID(), expectedRevision: plan.revision, title: plan.title, document: plan.document } });
  expect(saved.status()).toBe(200);
  await page.goto(`/my-roadmaps/${planId}/items/private.${id}`);
  await expect(page.getByText('Kỹ năng chưa có nội dung chính thức', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi yêu cầu bổ sung nội dung', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đã học', exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Trạng thái', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lưu tiến độ', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Ôn câu hỏi Node này', exact: true })).toHaveCount(0);
  await expect(page.getByText('Chưa có mô tả.', { exact: true })).toHaveCount(0);
  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.filter(issue => ['serious', 'critical'].includes(issue.impact ?? '')).map(issue => ({ id: issue.id, nodes: issue.nodes.map(node => ({ target: node.target, reason: node.failureSummary })) }))).toEqual([]);
});

test('public JD URL import preserves reviewed text on failure and can retry', async ({ page }) => {
  await login(page);
  await page.goto('/my-roadmaps/intelligence');
  const jd = page.getByTestId('career-source-jd');
  await jd.fill('Required Java and SQL. Keep this reviewed text after import failure.');
  await page.getByText('Nạp từ liên kết JD công khai', { exact: true }).click();
  const url = page.locator('input[type="url"]');
  const importButton = page.locator('button').filter({ hasText: /N.p JD/ });
  await url.fill('https://127.0.0.1/private');
  await importButton.click();
  await expect(importButton).toBeEnabled({ timeout: 15_000 });
  await expect(jd).toHaveValue(/Keep this reviewed text/);
  await url.fill('https://example.com/');
  await importButton.click();
  await expect(jd).toHaveValue(/Example Domain/, { timeout: 15_000 });
  await expect(page.getByTestId('career-analyze')).toBeEnabled();
});

test('lost career create ACK survives reload and retries the same aggregate command', async ({ page }) => {
  const actor = await registerActor(page, 'Career lost ACK fixture');
  await loginAs(page, actor.email, actor.password);
  await page.goto('/my-roadmaps/intelligence');
  const marker = 'private-source-marker-' + Date.now();
  await page.getByTestId('career-source-jd').fill('Required SQL and MySQL. Elixir is also required. ' + marker);
  const analysisWait = page.waitForResponse(response => response.url().endsWith('/roadmap-intelligence/analyze') && response.request().method() === 'POST');
  await page.getByTestId('career-analyze').click();
  const analysis = await analysisWait;
  expect(analysis.request().postDataJSON().useAi).toBe(false);
  await page.getByTestId('career-select-all').click();
  const previewWait = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps/preview') && response.request().method() === 'POST');
  await page.getByTestId('career-match').click();
  const preview = await previewWait;
  expect(preview.status()).toBe(200);
  expect(preview.request().postDataJSON().mode).toBe('SKILLS');
  const bodies: string[] = [];
  let createdId = '';
  await page.route('**/api/my-roadmaps', async route => {
    if (route.request().method() !== 'POST') { await route.continue(); return; }
    bodies.push(route.request().postData()!);
    if (bodies.length > 1) { await route.continue(); return; }
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    createdId = (await response.json()).data.planId;
    plans.add(createdId);
    await route.abort('failed');
  });
  const save = page.getByTestId('career-create-my-roadmap');
  const confirmation = page.getByRole('dialog', { name: 'Lưu lộ trình cá nhân?' });
  await save.click();
  await expect(confirmation).toBeVisible();
  expect(bodies).toHaveLength(0);
  await confirmation.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(confirmation).toBeHidden();
  expect(bodies).toHaveLength(0);
  await save.click();
  await confirmation.getByRole('button', { name: 'Xác nhận lưu' }).evaluate((button) => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect(page.getByRole('button', { name: /G.i l.i y.u c.u/ })).toBeVisible();
  expect(bodies).toHaveLength(1);
  const committed = (await (await page.request.get('/api/my-roadmaps/' + createdId)).json()).data;
  expect(committed.revision).toBe(1);
  expect(committed.sourceRoadmapId).toBeNull();
  expect(committed.document.privateItems).toEqual([expect.objectContaining({ purpose: 'UNSUPPORTED_SKILL', title: 'Elixir' })]);
  expect(committed.document.skillSources.some((source: { label: string; support: string; itemIds: string[] }) => source.label === 'Elixir' && source.support === 'UNSUPPORTED' && source.itemIds.length === 0)).toBe(true);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(marker);
  page.once('dialog', dialog => dialog.accept());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: /G.i l.i y.u c.u/ })).toBeVisible();
  await page.getByRole('button', { name: /G.i l.i y.u c.u/ }).click();
  await page.getByRole('dialog', { name: 'Kiểm tra lần lưu trước?' }).getByRole('button', { name: 'Gửi lại yêu cầu' }).click();
  await page.waitForURL(url => url.pathname === '/my-roadmaps/' + createdId && !url.searchParams.has('edit'));
  expect(bodies).toHaveLength(2);
  expect(bodies[1]).toBe(bodies[0]);
  expect(bodies[0]).not.toContain(marker);
  await expect(page.locator('a[href*="/items/"]').first()).toBeVisible({ timeout: 30_000 });
});

import { createDevelopmentSession } from '../../../scripts/lib/development-identities.cjs';
