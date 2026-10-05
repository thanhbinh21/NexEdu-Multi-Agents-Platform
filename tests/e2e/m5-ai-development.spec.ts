import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';

process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.describe.configure({ mode: 'serial', retries: 0 });

const fixturePath = path.resolve('scripts/fixtures/m5-v4-dev-runtime-fixture.json');
const uiLedgerPath = path.resolve('scripts/fixtures/m5-v4-ui-acceptance.jsonl');
const apiLedgerPath = path.resolve('scripts/fixtures/m5-v4-runtime-acceptance.jsonl');
const protocolPath = path.resolve('scripts/fixtures/m5-v4-development-protocol.json');
const uiRunClaimPath = `${uiLedgerPath}.run-claimed`;
const measurementEnabled = process.env.M5_V4_UI_MEASURE === 'true';
const maxRenderedEvidenceCharacters = 16_000;
const fixture = fs.existsSync(fixturePath)
  ? JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as {
      versionId: string;
      unitId: string;
      learnerUnitId: string;
      ownerEmailEnv: string;
      corpusSha256: string;
    }
  : null;

function requireFixture() {
  if (!fixture?.versionId || !fixture.unitId || !fixture.learnerUnitId || fixture.ownerEmailEnv !== 'E2E_INSTRUCTOR_EMAIL') {
    throw new Error('M5_RUNTIME_FIXTURE_INVALID');
  }
  if (process.env.E2E_SKIP_SEED !== 'true') throw new Error('M5_UI_REQUIRES_E2E_SKIP_SEED');
  return fixture;
}

function sha256File(filePath: string) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function readJsonLines(filePath: string) {
  return fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>);
}

function verifyCompletedApiRun() {
  if (!fs.existsSync(apiLedgerPath) || !fs.existsSync(protocolPath)) throw new Error('M5_API_RUN_NOT_COMPLETE');
  const protocol = JSON.parse(fs.readFileSync(protocolPath, 'utf8')) as {
    status: string;
    frozenFiles?: Record<string, string>;
    plan: { generationTasks: string[]; apiGenerations: number };
  };
  const rows = readJsonLines(apiLedgerPath);
  const start = rows.find((row) => row.event === 'RUN_START');
  const expectedTasks = protocol.plan.generationTasks.filter((id) => !id.includes('-UI-'));
  const results = rows.filter((row) => row.event === 'TASK_RESULT').map((row) => row.taskId);
  if (expectedTasks.length !== protocol.plan.apiGenerations || results.length !== expectedTasks.length
    || new Set(results).size !== expectedTasks.length || expectedTasks.some((id) => !results.includes(id))
    || rows.some((row) => ['RUN_FAILED', 'TASK_LOCAL_ERROR', 'TASK_NOT_RUN'].includes(String(row.event)))) {
    throw new Error('M5_API_RUN_INCOMPLETE');
  }
  if (rows.at(-1)?.event !== 'RUN_END' || !start || protocol.status !== 'MAIN_REVIEWED_FROZEN'
    || typeof start.protocolSha256 !== 'string' || start.protocolSha256 !== sha256File(protocolPath)
    || !protocol.frozenFiles || JSON.stringify(start.frozenFiles) !== JSON.stringify(protocol.frozenFiles)) {
    throw new Error('M5_API_RUN_PROTOCOL_MISMATCH');
  }
  for (const [file, expectedHash] of Object.entries(protocol.frozenFiles)) {
    const filePath = path.resolve(file);
    if (!fs.existsSync(filePath) || sha256File(filePath) !== expectedHash) throw new Error('M5_FROZEN_SOURCE_CHANGED');
  }
  return rows;
}

async function login(page: Page, email: string, destination: RegExp) {
  const password = process.env.E2E_PASSWORD;
  if (!email || !password) throw new Error('E2E_IDENTITY_NOT_CONFIGURED');
  const passwordInput = page.getByLabel('Mật khẩu');
  try {
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await passwordInput.fill(password);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(destination, { timeout: 60_000 });
  } finally {
    if (await passwordInput.count()) await passwordInput.fill('', { timeout: 1_000 }).catch(() => undefined);
  }
}

async function claimUiCase(caseId: string) {
  const fixtureData = requireFixture();
  const apiRows = verifyCompletedApiRun();
  const previousUiRows = fs.existsSync(uiLedgerPath) ? readJsonLines(uiLedgerPath) : [];
  const latestStart = [...apiRows, ...previousUiRows]
    .filter((row) => row.event === 'TASK_START' || row.event === 'UI_CASE_CLAIM')
    .map((row) => typeof row.observedAt === 'string' ? Date.parse(row.observedAt) : 0)
    .filter(Number.isFinite)
    .reduce((latest, at) => Math.max(latest, at), 0);
  const delayMs = Math.max(0, 65_000 - (Date.now() - latestStart));
  if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  fs.mkdirSync(path.dirname(uiLedgerPath), { recursive: true });
  const lockPath = `${uiLedgerPath}.${caseId}.claimed`;
  const claim = {
    event: 'UI_CASE_CLAIM',
    classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE',
    caseId,
    observedAt: new Date().toISOString(),
    corpusSha256: fixtureData.corpusSha256,
    requestId: 'UI_GENERATED_AT_CLICK',
    retryAllowed: false,
  };
  const fd = fs.openSync(lockPath, 'wx');
  try {
    fs.writeFileSync(fd, JSON.stringify(claim) + '\n', 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.appendFileSync(uiLedgerPath, JSON.stringify(claim) + '\n', 'utf8');
}

test.beforeAll(() => {
  if (!measurementEnabled) return;
  verifyCompletedApiRun();
  const fd = fs.openSync(uiRunClaimPath, 'wx');
  try {
    fs.writeFileSync(fd, JSON.stringify({ event: 'UI_RUN_CLAIM', classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', observedAt: new Date().toISOString(), retryAllowed: false }) + '\n', 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
});

function recordUiCase(result: Record<string, unknown>) {
  fs.appendFileSync(uiLedgerPath, JSON.stringify({
    event: 'UI_CASE_RESULT',
    classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE',
    observedAt: new Date().toISOString(),
    ...result,
  }) + '\n', 'utf8');
}

function boundRenderedEvidence(text: string, citationHrefs: string[]) {
  const evidence = {
    text,
    citationHrefs: [...new Set(citationHrefs)],
    textTruncated: false,
    citationsTruncated: false,
  };

  while (JSON.stringify(evidence).length > maxRenderedEvidenceCharacters && evidence.text.length > 0) {
    const excess = JSON.stringify(evidence).length - maxRenderedEvidenceCharacters;
    evidence.text = evidence.text.slice(0, Math.max(0, evidence.text.length - Math.max(excess, 1)));
    evidence.textTruncated = true;
  }
  while (JSON.stringify(evidence).length > maxRenderedEvidenceCharacters && evidence.citationHrefs.length > 0) {
    evidence.citationHrefs.pop();
    evidence.citationsTruncated = true;
  }

  return evidence;
}

async function captureRenderedEvidence(panel: Locator) {
  const [text, citationHrefs] = await Promise.all([
    panel.innerText(),
    panel.locator('a[href^="http://"], a[href^="https://"]').evaluateAll((links) =>
      links.map((link) => (link as HTMLAnchorElement).href)),
  ]);
  const safeCitationHrefs = citationHrefs.flatMap((href) => {
    try {
      const parsed = new URL(href);
      if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password) return [];
      parsed.search = '';
      parsed.hash = '';
      return [parsed.href];
    } catch {
      return [];
    }
  });
  const safeText = text.replace(/https?:\/\/[^\s]+/gi, '[source URL]');
  return boundRenderedEvidence(safeText, safeCitationHrefs);
}

function requestIdsFromActionRequests(requests: Array<{ body: string }>, excludedIds: string[]) {
  return [...new Set(requests.flatMap(({ body }) => body.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi) ?? [])
    .filter((id) => !excludedIds.some((excluded) => excluded.toLowerCase() === id.toLowerCase())))];
}

test('M5 default Creator UI keeps manual editing available with assistance safe-off', async ({ page }) => {
  test.skip(measurementEnabled, 'Manual-only default check runs with M5_V4_UI_MEASURE unset.');
  test.skip(!fixture || process.env.E2E_SKIP_SEED !== 'true', 'Requires the prepared M5 development fixture and E2E_SKIP_SEED=true.');
  test.setTimeout(120_000);
  const fixtureData = requireFixture();

  await login(page, process.env[fixtureData.ownerEmailEnv] || '', /\/(?:studio|instructor)/);
  await page.goto(`/instructor/learning-packs?versionId=${encodeURIComponent(fixtureData.versionId)}`);
  await expect(page.getByText(/Tính năng hỗ trợ đang tắt/)).toBeVisible({ timeout: 30_000 });
  const creatorSummary = page.getByPlaceholder('Giải thích ý chính và điều người đọc sẽ hiểu.');
  await expect(creatorSummary).toBeEnabled();
  const savedText = await creatorSummary.inputValue();
  await creatorSummary.fill(`${savedText} `);
  await expect(creatorSummary).toHaveValue(`${savedText} `);
  await creatorSummary.fill(savedText);
  await expect(page.getByRole('button', { name: 'Lưu draft' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Tạo nháp 7 trường' })).toHaveCount(0);
});

test('M5 default learner UI leaves published Unit reading available without generation', async ({ page }) => {
  test.skip(measurementEnabled, 'Manual-only default check runs with M5_V4_UI_MEASURE unset.');
  test.skip(!fixture || process.env.E2E_SKIP_SEED !== 'true', 'Requires the prepared M5 development fixture and E2E_SKIP_SEED=true.');
  test.setTimeout(120_000);
  const fixtureData = requireFixture();
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL || '', /\/dashboard/);
  await page.goto(`/learn/unit/${encodeURIComponent(fixtureData.learnerUnitId)}`);
  const unitPage = page.locator('main');
  await expect(unitPage.getByRole('heading', { name: 'Mô hình tư duy', exact: true })).toBeVisible();
  const assistancePanel = page.locator('section[aria-labelledby="unit-assistance-title"]');
  await expect(assistancePanel.getByRole('heading', { name: 'Hỗ trợ đọc có nguồn', exact: true })).toBeVisible();
  const assistanceButton = assistancePanel.getByRole('button', { name: 'Tạo câu trả lời có trích dẫn' });
  await expect(assistanceButton).toBeEnabled();
  await assistanceButton.click();
  const manualFallback = assistancePanel.getByRole('status');
  await expect(manualFallback).toContainText('Đọc Unit thủ công');
  await expect(manualFallback).toContainText('Hỗ trợ AI hiện đang tắt');
  await expect(assistancePanel.getByText('AI hỗ trợ · cần tự đối chiếu', { exact: true })).toHaveCount(0);
  await expect(unitPage.getByRole('heading', { name: 'Mô hình tư duy', exact: true })).toBeVisible();
});

test('M5 Creator summary UI repeat shows source titles and safe citation links when proposed', async ({ page }) => {
  test.skip(!measurementEnabled, 'Provider generation is opt-in with M5_V4_UI_MEASURE=true.');
  test.skip(!fixture || process.env.E2E_SKIP_SEED !== 'true', 'Requires the prepared M5 development fixture and E2E_SKIP_SEED=true.');
  test.setTimeout(180_000);
  const fixtureData = requireFixture();
  await login(page, process.env[fixtureData.ownerEmailEnv] || '', /\/(?:studio|instructor)/);
  await page.goto(`/instructor/learning-packs?versionId=${encodeURIComponent(fixtureData.versionId)}`);
  const creatorPanel = page.getByRole('heading', { name: 'Hỗ trợ biên soạn từ nguồn đã duyệt', exact: true }).locator('xpath=../..');
  await expect(creatorPanel).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Tải excerpt đã duyệt' }).click();
  await expect(page.getByRole('button', { name: 'Thu hồi quyền xử lý excerpt' })).toHaveCount(2, { timeout: 30_000 });
  await page.getByLabel('Thao tác').selectOption('summary');

  await claimUiCase('M5V4-UI-S2-SOURCE-SUMMARY');
  const actionRequests: Array<{ body: string }> = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.headers()['next-action']) actionRequests.push({ body: request.postData() ?? '' });
  });
  await page.getByRole('button', { name: 'Tóm tắt nguồn đã duyệt' }).click();
  const proposal = creatorPanel.locator('section[aria-labelledby="draft-assistance-review-title"]');
  const proposalHeading = proposal.getByRole('heading', { name: /So sánh và rà soát proposal · PROPOSED/ });
  const alert = creatorPanel.getByRole('alert');
  try {
    await expect.poll(async () => (await proposalHeading.count()) > 0 ? 'PROPOSED' : (await alert.count()) > 0 ? 'ERROR' : 'PENDING', { timeout: 150_000 }).not.toBe('PENDING');
  } catch (error) {
    recordUiCase({ caseId: 'M5V4-UI-S2-SOURCE-SUMMARY', requestId: requestIdsFromActionRequests(actionRequests, [fixtureData.versionId, fixtureData.unitId])[0] ?? null, actionRequestCount: actionRequests.length, outcome: 'LOCAL_TIMEOUT', uiProviders: 'UNKNOWN', uiAttempts: 'UNKNOWN' });
    throw error;
  }

  const requestIds = requestIdsFromActionRequests(actionRequests, [fixtureData.versionId, fixtureData.unitId]);
  const outcome = await proposalHeading.count() ? 'PROPOSED' : 'ERROR';
  const requestId = requestIds.length === 1 ? requestIds[0] : null;
  expect(actionRequests).toHaveLength(1);
  expect(requestIds).toHaveLength(1);

  if (outcome === 'PROPOSED') {
    await expect(proposal.getByText('Claim và source locator để Creator đối chiếu')).toBeVisible();
    expect(await proposal.locator('a[href^="http://"], a[href^="https://"]').count()).toBeGreaterThan(0);
    await expect(proposal).not.toContainText(/source hash|gemini|groq|source id/i);
    await expect(page.getByRole('button', { name: 'Apply to DRAFT' })).toBeEnabled();
    const renderedEvidence = await captureRenderedEvidence(proposal);
    const reviewedFields = {
      summary: await proposal.getByLabel('Proposal · Summary').inputValue(),
    };
    expect(renderedEvidence.textTruncated).toBe(false);
    expect(renderedEvidence.citationsTruncated).toBe(false);
    recordUiCase({
      caseId: 'M5V4-UI-S2-SOURCE-SUMMARY',
      requestId,
      actionRequestCount: actionRequests.length,
      outcome,
      renderedEvidence,
      reviewedFields,
      reviewedFieldsClassification: 'SYNTHETIC_DEVELOPMENT_EVIDENCE',
      uiProviders: 'UNKNOWN',
      uiAttempts: 'UNKNOWN',
    });
  } else {
    await expect(alert).toBeVisible();
    await expect(page.getByPlaceholder('Giải thích ý chính và điều người đọc sẽ hiểu.')).toBeEnabled();
    recordUiCase({
      caseId: 'M5V4-UI-S2-SOURCE-SUMMARY',
      requestId,
      actionRequestCount: actionRequests.length,
      outcome,
      renderedEvidence: await captureRenderedEvidence(alert),
      reviewedFields: null,
      reviewedFieldsClassification: 'SYNTHETIC_DEVELOPMENT_EVIDENCE',
      uiProviders: 'UNKNOWN',
      uiAttempts: 'UNKNOWN',
    });
  }
});

test('M5 learner EXPLAIN UI repeat records proposal or truthful manual fallback', async ({ page }) => {
  test.skip(!measurementEnabled, 'Provider generation is opt-in with M5_V4_UI_MEASURE=true.');
  test.skip(!fixture || process.env.E2E_SKIP_SEED !== 'true', 'Requires the prepared M5 development fixture and E2E_SKIP_SEED=true.');
  test.setTimeout(180_000);
  const fixtureData = requireFixture();
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL || '', /\/dashboard/);
  await page.goto(`/learn/unit/${encodeURIComponent(fixtureData.learnerUnitId)}`);
  const assistancePanel = page.locator('section[aria-labelledby="unit-assistance-title"]');
  await expect(assistancePanel.getByRole('heading', { name: 'Hỗ trợ đọc có nguồn', exact: true })).toBeVisible({ timeout: 30_000 });
  await assistancePanel.getByLabel('Bạn muốn hỗ trợ điều gì?').selectOption('EXPLAIN');

  await claimUiCase('M5V4-UI-S5-EXPLAIN');
  const actionRequests: Array<{ body: string }> = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.headers()['next-action']) actionRequests.push({ body: request.postData() ?? '' });
  });
  await assistancePanel.getByRole('button', { name: 'Tạo câu trả lời có trích dẫn' }).click();
  const proposedPanel = assistancePanel.getByRole('status').filter({ hasText: 'AI hỗ trợ · cần tự đối chiếu' });
  const answer = proposedPanel.getByText('AI hỗ trợ · cần tự đối chiếu', { exact: true });
  const fallback = assistancePanel.getByRole('status').filter({ hasText: 'Đọc Unit thủ công' });
  const alert = assistancePanel.getByRole('alert');
  try {
    await expect.poll(async () => (await answer.count()) > 0 ? 'PROPOSED' : (await fallback.count()) > 0 ? 'FALLBACK' : (await alert.count()) > 0 ? 'ERROR' : 'PENDING', { timeout: 150_000 }).not.toBe('PENDING');
  } catch (error) {
    recordUiCase({ caseId: 'M5V4-UI-S5-EXPLAIN', requestId: null, actionRequestCount: actionRequests.length, outcome: 'LOCAL_TIMEOUT', uiProviders: 'UNKNOWN', uiAttempts: 'UNKNOWN' });
    throw error;
  }

  const outcome = await answer.count() ? 'PROPOSED' : await fallback.count() ? 'FALLBACK' : 'ERROR';
  expect(actionRequests).toHaveLength(1);
  await expect(page.getByRole('heading', { name: 'Mô hình tư duy', exact: true })).toBeVisible();
  if (outcome === 'PROPOSED') {
    await expect(proposedPanel.getByText(/What is the central idea in this Unit\?/)).toBeVisible();
    const citations = proposedPanel.locator('a[href^="http://"], a[href^="https://"]');
    expect(await citations.count()).toBeGreaterThan(0);
  } else if (outcome === 'FALLBACK') {
    await expect(fallback).toContainText(/nội dung Unit bên dưới|đọc nội dung Unit/i);
    await expect(answer).toHaveCount(0);
  } else {
    await expect(alert).toContainText(/Unit|nội dung/i);
  }
  const renderedPanel = outcome === 'PROPOSED' ? proposedPanel : outcome === 'FALLBACK' ? fallback : alert;
  const renderedEvidence = await captureRenderedEvidence(renderedPanel);
  expect(renderedEvidence.textTruncated).toBe(false);
  expect(renderedEvidence.citationsTruncated).toBe(false);
  recordUiCase({
    caseId: 'M5V4-UI-S5-EXPLAIN',
    requestId: null,
    actionRequestCount: actionRequests.length,
    outcome,
    renderedEvidence,
    uiProviders: 'UNKNOWN',
    uiAttempts: 'UNKNOWN',
  });
});
