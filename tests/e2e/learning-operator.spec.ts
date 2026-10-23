import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.setTimeout(180_000);
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function login(page: Page) {
  await page.goto(`${origin}/login?returnTo=${encodeURIComponent('/my-roadmaps/operator')}`);
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/my-roadmaps/operator', { waitUntil: 'domcontentloaded' });
}

test('D-mode proposal correction to confirmed roadmap uses owner readback and preserves the task receipt', async ({ page, browser }) => {
  const taskCandidate = randomUUID();
  let taskId: string | undefined;
  let archiveTaskId: string | undefined;
  let planId: string | undefined;
  let proposedTitle: string | undefined;
  let confirmBody: Record<string, unknown> | undefined;
  const confirmRequests: string[] = [];

  try {
    await page.goto(`${origin}/my-roadmaps/operator?task=${taskCandidate}`);
    await expect(page.getByRole('heading', { name: 'Cần đăng nhập' })).toBeVisible();

    await login(page);
    const capabilitiesResponse = await page.request.get('/api/learning-operator/capabilities');
    expect(capabilitiesResponse.status()).toBe(200);
    const capabilities = (await capabilitiesResponse.json()).data;
    const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
    expect(catalogResponse.status()).toBe(200);
    const catalog = (await catalogResponse.json()).data.dataset;
    const alternateSkill = catalog.roadmaps.find((roadmap: { id: string }) => capabilities.manifestIds.includes(roadmap.id) && roadmap.id !== 'roadmap.sql');
    expect(alternateSkill, 'the D-mode manifest needs a second public Skill for the proposal correction case').toBeDefined();

    await expect(page.getByRole('heading', { name: 'Tạo lộ trình theo mục tiêu' })).toBeVisible();
    const initialAccessibility = await new AxeBuilder({ page }).include('main').analyze();
    expect(initialAccessibility.violations.filter(issue => issue.impact === 'critical' || issue.impact === 'serious')).toEqual([]);
    const forgedOrigin = await page.request.post('/api/learning-operator/tasks', {
      headers: { Origin: 'https://attacker.invalid' },
      data: { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL', consent: { accepted: true } },
    });
    expect(forgedOrigin.status()).toBe(403);

    await page.getByLabel('Bạn muốn học hoặc đạt được điều gì?').fill('Learn SQL');
    await page.getByLabel(/Tôi đồng ý dùng mục tiêu trên/).check();

    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Tìm Skill phù hợp' }).click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    const createdTaskId: string = (await startResponse.json()).data.taskId;
    taskId = createdTaskId;
    expect(createdTaskId).toBeTruthy();

    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && Boolean(url.searchParams.get('task')));
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('button', { name: /Bỏ chọn SQL/ })).toBeVisible();
    await page.getByRole('button', { name: /Bỏ chọn SQL/ }).click();
    await page.getByLabel('Tìm Skill để bổ sung hoặc thay thế').fill(alternateSkill.title);
    const results = page.getByRole('list', { name: 'Kết quả Skill công khai' });
    const alternative = results.getByRole('checkbox', { name: alternateSkill.title, exact: true });
    await expect(alternative).toBeVisible();
    await alternative.check();
    await expect(alternative).toBeChecked();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await alternative.focus();
    await page.keyboard.press('Space');
    await expect(alternative).not.toBeChecked();
    await page.keyboard.press('Space');
    await expect(alternative).toBeChecked();
    await page.setViewportSize({ width: 1280, height: 900 });
    const uniqueTitle = `Operator development ${createdTaskId.slice(0, 8)}`;
    await page.locator('#operator-title').fill(uniqueTitle);
    const liveTaskPoll = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${createdTaskId}`) && response.request().method() === 'GET');
    await page.getByRole('button', { name: 'Kiểm tra trạng thái' }).click();
    await liveTaskPoll;
    await expect(page.locator('#operator-title')).toHaveValue(uniqueTitle);
    const originalProposalResponse = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
    expect(originalProposalResponse.status()).toBe(200);
    const originalProposal = (await originalProposalResponse.json()).data.proposal;
    const proposalBodies: Record<string, unknown>[] = [];
    await page.route(`**/api/learning-operator/tasks/${createdTaskId}/proposal`, async route => {
      proposalBodies.push(route.request().postDataJSON());
      if (proposalBodies.length === 1) await route.abort('failed');
      else await route.continue();
    });
    const firstProposalFailed = page.waitForEvent('requestfailed', request => request.url().includes(`/api/learning-operator/tasks/${createdTaskId}/proposal`));
    await page.getByRole('button', { name: 'Cập nhật bản xem trước' }).click();
    await firstProposalFailed;
    await expect(page.getByRole('alert').filter({ hasText: 'Kết nối bị gián đoạn' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toBeVisible();
    await expect(page.locator('#operator-title')).toHaveValue(uniqueTitle);
    await expect(alternative).toBeChecked();
    const unchangedProposalResponse = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
    expect(unchangedProposalResponse.status()).toBe(200);
    expect((await unchangedProposalResponse.json()).data.proposal).toMatchObject({ revision: originalProposal.revision, title: originalProposal.title });
    const retryRevised = page.waitForResponse(response => response.url().includes(`/api/learning-operator/tasks/${createdTaskId}/proposal`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Thử lại cùng yêu cầu' }).click();
    expect((await retryRevised).status()).toBe(202);
    expect(proposalBodies).toHaveLength(2);
    expect(proposalBodies[1]).toEqual(proposalBodies[0]);
    await expect.poll(async () => {
      const revisedTaskReadback = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
      expect(revisedTaskReadback.status()).toBe(200);
      return (await revisedTaskReadback.json()).data.proposal;
    }, { timeout: 30_000 }).toMatchObject({ title: uniqueTitle, skillRoadmapIds: [alternateSkill.id] });
    await expect(page.getByRole('button', { name: `Bỏ chọn ${alternateSkill.title}` })).toBeVisible();
    const previewAccessibility = await new AxeBuilder({ page }).include('main').analyze();
    expect(previewAccessibility.violations.filter(issue => issue.impact === 'critical' || issue.impact === 'serious')).toEqual([]);

    const storedOperatorMetadata = await page.evaluate(() => Object.entries(sessionStorage)
      .filter(([key]) => key.startsWith('nexedu-learning-operator:')));
    expect(JSON.stringify(storedOperatorMetadata)).toContain(createdTaskId);
    expect(JSON.stringify(storedOperatorMetadata)).not.toContain('Learn SQL');
    await page.goto('/my-roadmaps/operator');
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === createdTaskId);
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toBeVisible();
    await expect(page.getByRole('button', { name: `Bỏ chọn ${alternateSkill.title}` })).toBeVisible();
    proposedTitle = await page.getByLabel('Tên lộ trình').inputValue();
    let confirmationRejected = false;
    const confirmationPath = '**/api/learning-operator/tasks/' + createdTaskId + '/confirm';
    await page.route(confirmationPath, async route => {
      if (confirmationRejected) return route.continue();
      confirmationRejected = true;
      return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({
        success: false, code: 409, message: 'Proposal changed.', data: { reason: 'STALE_PROPOSAL' }, trace_id: 'e2e-stale-proposal',
      }) });
    });
    const confirmButton = page.getByRole('button', { name: /^X.*l.*tr/ });
    const updateButton = page.getByRole('button', { name: /^C.*b.*xem.*tr/ });
    const rejectedConfirmation = page.waitForResponse(response => response.url().includes('/api/learning-operator/tasks/' + createdTaskId + '/confirm')
      && response.request().method() === 'POST' && response.status() === 409, { timeout: 15_000 });
    await expect(confirmButton).toBeEnabled();
    await confirmButton.click();
    await rejectedConfirmation;
    await expect.poll(async () => (await page.getByRole('alert').allTextContents()).some(text => text.trim().length > 0)).toBe(true);
    const rejectedTaskResponse = await page.request.get('/api/learning-operator/tasks/' + encodeURIComponent(createdTaskId));
    expect(rejectedTaskResponse.status()).toBe(200);
    expect((await rejectedTaskResponse.json()).data).toMatchObject({ status: 'WAITING_CONFIRMATION' });
    const revisedTitle = String(proposedTitle) + ' revised';
    await page.locator('#operator-title').fill(revisedTitle);
    const retriedProposal = page.waitForResponse(response => response.url().includes('/api/learning-operator/tasks/' + createdTaskId + '/proposal')
      && response.request().method() === 'POST' && response.status() === 202);
    await updateButton.click();
    expect((await retriedProposal).status()).toBe(202);
    expect(proposalBodies).toHaveLength(3);
    await expect.poll(async () => {
      const response = await page.request.get('/api/learning-operator/tasks/' + encodeURIComponent(createdTaskId));
      if (!response.ok()) return null;
      const data = (await response.json()).data;
      return data.status === 'WAITING_CONFIRMATION' ? data.proposal?.title ?? null : null;
    }, { timeout: 30_000 }).toBe(revisedTitle);
    proposedTitle = revisedTitle;
    await page.unroute(confirmationPath);
    page.on('request', request => {
      if (request.url().includes(`/api/learning-operator/tasks/${createdTaskId}/confirm`) && request.method() === 'POST') {
        confirmBody = request.postDataJSON();
        confirmRequests.push(request.url());
      }
    });
    await confirmButton.dblclick();

    await expect(page.getByRole('link', { name: 'Mở lộ trình' })).toBeVisible({ timeout: 90_000 });
    expect(confirmRequests).toHaveLength(1);
    planId = new URL(await page.getByRole('link', { name: 'Mở lộ trình' }).getAttribute('href')!, origin).pathname.split('/').at(-1);
    expect(planId).toBeTruthy();
    const ownerReadback = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId!)}`);
    expect(ownerReadback.status()).toBe(200);
    expect((await ownerReadback.json()).data).toMatchObject({ id: planId, title: proposedTitle });
    const receiptReadback = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
    expect(receiptReadback.status()).toBe(200);
    expect((await receiptReadback.json()).data).toMatchObject({ status: 'COMPLETED', outcome: { planId } });
    console.info('Operator browser owner readback', { taskId: createdTaskId, planId, executionMode: 'DETERMINISTIC' });

    const otherActorContext = await browser.newContext();
    try {
      const otherActor = await otherActorContext.newPage();
      await otherActor.goto(`${origin}/login?returnTo=${encodeURIComponent(`/my-roadmaps/operator?task=${createdTaskId}`)}`);
      await otherActor.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
      await otherActor.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
      await otherActor.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await otherActor.waitForURL(url => url.pathname === '/my-roadmaps/operator');
      const foreignRead = await otherActor.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
      expect(foreignRead.status()).toBe(403);
      expect(await foreignRead.text()).not.toContain('Learn SQL');
    } finally { await otherActorContext.close(); }

    expect(confirmBody).toBeDefined();
    const duplicateConfirm = await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}/confirm`, {
      headers: { Origin: origin }, data: confirmBody,
    });
    expect(duplicateConfirm.status()).toBe(202);
    const afterDuplicate = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
    expect(afterDuplicate.status()).toBe(200);
    expect((await afterDuplicate.json()).data).toMatchObject({ status: 'COMPLETED', outcome: { planId } });

    await page.getByRole('link', { name: 'Mở lộ trình' }).click();
    await page.waitForURL(url => url.pathname === `/my-roadmaps/${planId}`);
    await expect(page.getByRole('heading', { name: proposedTitle! })).toBeVisible();

    await page.goto(`${origin}/my-roadmaps/operator?task=${encodeURIComponent(createdTaskId)}`);
    await expect(page.getByRole('button', { name: 'Lưu trữ lộ trình đã tạo' })).toBeVisible();
    const archiveStarted = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Lưu trữ lộ trình đã tạo' }).click();
    const archiveStartResponse = await archiveStarted;
    expect(archiveStartResponse.status()).toBe(202);
    archiveTaskId = (await archiveStartResponse.json()).data.taskId;
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === archiveTaskId);
    await expect(page.getByRole('heading', { name: 'Kiểm tra yêu cầu lưu trữ' })).toBeVisible({ timeout: 60_000 });
    const archiveConfirm = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${archiveTaskId}/confirm`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Xác nhận lưu trữ' }).click();
    expect((await archiveConfirm).status()).toBe(202);
    await expect.poll(async () => {
      const response = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(archiveTaskId!)}`);
      return response.ok() ? (await response.json()).data.status : 'UNAVAILABLE';
    }, { timeout: 90_000 }).toBe('COMPLETED');
    const archiveTask = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(archiveTaskId)}`);
    expect(archiveTask.status()).toBe(200);
    expect((await archiveTask.json()).data).toMatchObject({ status: 'COMPLETED', outcome: { kind: 'COMPLETE', planId } });
    const archivedOwnerPlan = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId!)}`);
    expect(archivedOwnerPlan.status()).toBe(200);
    expect((await archivedOwnerPlan.json()).data).toMatchObject({ id: planId, status: 'ARCHIVED' });
  } finally {
    if (!planId && taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        planId = task.outcome?.planId;
      }
    }
    if (archiveTaskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(archiveTaskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(archiveTaskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
    if (planId) {
      const current = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId)}`);
      if (current.ok()) {
        const roadmap = (await current.json()).data;
        if (roadmap.status === 'ACTIVE') await page.request.post(`/api/my-roadmaps/${encodeURIComponent(planId)}/archive`, {
          headers: { Origin: origin }, data: { commandId: randomUUID(), expectedRevision: roadmap.revision },
        });
      }
    } else if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('a learner can cancel a D-mode task without creating a roadmap', async ({ page }) => {
  let taskId: string | undefined;
  try {
    await login(page);
    await page.getByLabel('Bạn muốn học hoặc đạt được điều gì?').fill('Learn SQL');
    await page.getByLabel(/Tôi đồng ý dùng mục tiêu trên/).check();
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Tìm Skill phù hợp' }).click();
    const response = await started;
    expect(response.status()).toBe(202);
    taskId = (await response.json()).data.taskId;

    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && Boolean(url.searchParams.get('task')));
    const cancel = page.getByRole('button', { name: 'Dừng yêu cầu' });
    await expect(cancel).toBeVisible({ timeout: 30_000 });
    const cancelled = page.waitForResponse(result => result.url().endsWith(`/api/learning-operator/tasks/${taskId}/cancel`) && result.request().method() === 'POST');
    await cancel.click();
    expect((await cancelled).status()).toBe(202);
    await expect(page.getByRole('status').filter({ hasText: 'Đã dừng' })).toBeVisible();
    const task = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
    expect(task.status()).toBe(200);
    const cancelledTask = (await task.json()).data;
    expect(cancelledTask).toMatchObject({ status: 'CANCELLED' });
    expect(cancelledTask.outcome).toBeUndefined();
  } finally {
    if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('a cookie switch in another tab hides the old learner task and prevents its confirmation', async ({ page, context }) => {
  let taskId: string | undefined;
  let adminPage: Page | undefined;
  const uniqueTitle = `Operator session switch ${randomUUID().slice(0, 8)}`;
  try {
    await login(page);
    await page.getByLabel('Bạn muốn học hoặc đạt được điều gì?').fill('Learn SQL');
    await page.getByLabel(/Tôi đồng ý dùng mục tiêu trên/).check();
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Tìm Skill phù hợp' }).click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === taskId);
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toBeVisible({ timeout: 90_000 });
    await page.locator('#operator-title').fill(uniqueTitle);
    await expect.poll(async () => (await (await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId!)}`)).json()).data.status).toBe('WAITING_CONFIRMATION');

    adminPage = await context.newPage();
    await adminPage.goto(`${origin}/login?returnTo=${encodeURIComponent('/my-roadmaps/operator')}`);
    await adminPage.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
    await adminPage.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await adminPage.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await adminPage.waitForURL(url => url.pathname === '/my-roadmaps/operator');

    const sessionCheck = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}`) && response.request().method() === 'GET');
    await page.bringToFront();
    // Headless tab activation does not consistently emit DOM focus; the GET remains real.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const sessionResponse = await sessionCheck;
    expect(sessionResponse.status()).toBe(409);
    expect((await sessionResponse.json()).data).toBeNull();
    await expect(page.getByRole('heading', { name: 'Phiên đăng nhập đã thay đổi' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toHaveCount(0);
    await expect(page.locator('#operator-goal')).toHaveCount(0);
    await expect(page.locator('#operator-title')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Xác nhận và lưu lộ trình' })).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('Learn SQL');

    await adminPage.close();
    adminPage = undefined;
    await login(page);
    const taskResponse = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId!)}`);
    expect(taskResponse.status()).toBe(200);
    const task = (await taskResponse.json()).data;
    expect(task).toMatchObject({ taskId, status: 'WAITING_CONFIRMATION' });
    expect(task.outcome).toBeUndefined();
    const ownerSearch = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(uniqueTitle)}`);
    expect(ownerSearch.status()).toBe(200);
    expect((await ownerSearch.json()).data.entries).toEqual([]);
  } finally {
    if (adminPage && !adminPage.isClosed()) await adminPage.close();
    if (taskId) {
      await login(page);
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('a lost start acknowledgement recovers the accepted task by request ID after reload', async ({ page }) => {
  let taskId: string | undefined;
  let acceptedRequestId: string | undefined;
  try {
    await login(page);
    await page.getByLabel('Bạn muốn học hoặc đạt được điều gì?').fill('Learn SQL');
    await page.getByLabel(/Tôi đồng ý dùng mục tiêu trên/).check();
    await page.route('**/api/learning-operator/tasks', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      acceptedRequestId = route.request().postDataJSON().requestId;
      const serverResponse = await route.fetch();
      expect(serverResponse.status()).toBe(202);
      taskId = (await serverResponse.json()).data.taskId;
      await route.abort('failed');
    });
    await page.getByRole('button', { name: 'Tìm Skill phù hợp' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Kết nối bị gián đoạn' })).toBeVisible();
    expect(acceptedRequestId).toBeTruthy();
    expect(taskId).toBeTruthy();
    await page.unroute('**/api/learning-operator/tasks');

    const lookup = page.waitForResponse(response => response.url().includes(`/api/learning-operator/tasks?requestId=${acceptedRequestId}`) && response.request().method() === 'GET');
    await page.reload();
    const recovered = await lookup;
    expect(recovered.status()).toBe(200);
    expect((await recovered.json()).data.taskId).toBe(taskId);
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === taskId);
    await expect(page.getByRole('button', { name: 'Dừng yêu cầu' })).toBeVisible({ timeout: 60_000 });
    const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId!)}`);
    expect(current.status()).toBe(200);
    expect((await current.json()).data.taskId).toBe(taskId);
    const cancel = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/cancel`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Dừng yêu cầu' }).click();
    expect((await cancel).status()).toBe(202);
  } finally {
    if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('allowApply=false keeps an accepted preview read-only in the browser', async ({ page }) => {
  let taskId: string | undefined;
  let confirmationRequests = 0;
  await page.route('**/api/learning-operator/capabilities', async route => {
    const response = await route.fetch();
    const envelope = await response.json();
    expect(envelope.data.executionMode).toBe('DETERMINISTIC');
    expect(envelope.data.providerEnabled).toBe(false);
    await route.fulfill({ response, json: { ...envelope, data: { ...envelope.data, allowApply: false } } });
  });
  try {
    await login(page);
    const initialPlansResponse = await page.request.get('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50');
    expect(initialPlansResponse.status()).toBe(200);
    const initialPlans = (await initialPlansResponse.json()).data;
    const initialPlanIds = new Set<string>(initialPlans.entries.map((entry: { id: string }) => entry.id));
    for (let pageNumber = 2; (pageNumber - 1) * initialPlans.pageSize < initialPlans.total; pageNumber++) {
      const response = await page.request.get(`/api/my-roadmaps?status=ACTIVE&page=${pageNumber}&pageSize=${initialPlans.pageSize}`);
      expect(response.status()).toBe(200);
      for (const entry of (await response.json()).data.entries as { id: string }[]) initialPlanIds.add(entry.id);
    }
    await page.route('**/api/learning-operator/tasks/*/confirm', async route => {
      confirmationRequests++;
      await route.continue();
    });
    await page.locator('#operator-goal').fill('Learn SQL');
    await page.getByRole('checkbox').check();
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'T\u00ECm Skill ph\u00F9 h\u1EE3p', exact: true }).click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === taskId);
    await expect(page.getByRole('heading', { name: /Xem tr.*xu/ })).toBeVisible({ timeout: 90_000 });
    const proposalTitle = await page.locator('#operator-title').inputValue();
    expect(proposalTitle).toBeTruthy();
    await expect(page.getByRole('button', { name: 'X\u00E1c nh\u1EADn v\u00E0 l\u01B0u l\u1ED9 tr\u00ECnh', exact: true })).toBeDisabled();
    expect(confirmationRequests).toBe(0);
    const ownerSearch = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(proposalTitle)}`);
    expect(ownerSearch.status()).toBe(200);
    const matchingPlans = (await ownerSearch.json()).data.entries as { id: string }[];
    expect(matchingPlans.every(plan => initialPlanIds.has(plan.id))).toBe(true);
  } finally {
    if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('repeated RUNNING poll failures back off and reset after a successful read', async ({ page }) => {
  test.setTimeout(120_000);
  let taskId: string | undefined;
  let phase = 0;
  const readStartedAt: number[] = [];
  try {
    await login(page);
    await page.route('**/api/learning-operator/tasks/*', async route => {
      const requestUrl = new URL(route.request().url());
      if (route.request().method() !== 'GET' || !taskId || !requestUrl.pathname.endsWith(`/tasks/${taskId}`)) return route.continue();
      readStartedAt.push(Date.now());
      if (phase === 0 || phase === 4) {
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        const envelope = await response.json();
        expect(envelope.data.taskId).toBe(taskId);
        phase++;
        // Synthetic status projection exercises browser poll timing only; the task and owner data stay real.
        await route.fulfill({ response, json: { ...envelope, data: { ...envelope.data, status: 'RUNNING' } } });
      } else if (phase <= 3) {
        phase++;
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({
          success: false, code: 503, message: 'Temporary task read failure.', data: null, trace_id: 'e2e-poll-read-failure',
        }) });
      } else {
        phase++;
        await route.continue();
      }
    });
    await page.locator('#operator-goal').fill('Learn SQL');
    await page.getByRole('checkbox').check();
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'T\u00ECm Skill ph\u00F9 h\u1EE3p', exact: true }).click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === taskId);
    await expect.poll(() => phase, { timeout: 100_000 }).toBe(6);
    await expect(page.getByRole('heading', { name: /Xem tr.*xu/ })).toBeVisible({ timeout: 90_000 });
    expect(readStartedAt).toHaveLength(6);
    const intervals = readStartedAt.slice(1).map((time, index) => (time - readStartedAt[index]!) / 1000);
    const expectedIntervals = [[3, 8], [6, 13], [13, 24], [27, 38], [3, 8]] as const;
    for (let index = 0; index < expectedIntervals.length; index++) {
      expect(intervals[index]).toBeGreaterThanOrEqual(expectedIntervals[index]![0]);
      expect(intervals[index]).toBeLessThanOrEqual(expectedIntervals[index]![1]);
    }
    const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
    expect(current.status()).toBe(200);
    expect((await current.json()).data).toMatchObject({ taskId, status: 'WAITING_CONFIRMATION' });
  } finally {
    if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('two mocked clarification turns render paired history and submit each answer', async ({ page }) => {
  const taskId = randomUUID();
  const questions = ['Which outcome matters most to you?', 'How much time can you study each week?', 'What should the first milestone be?'];
  const answers: Array<{ question: string; answer: string }> = [];
  const submitted: Array<{ question: string; answer: string }> = [];
  try {
    await login(page);
    await page.route('**/api/learning-operator/tasks/**', async route => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      if (pathname === `/api/learning-operator/tasks/${taskId}` && request.method() === 'GET') {
        await route.fulfill({ status: 200, json: {
          success: true, code: 200, message: 'Synthetic UI contract fixture.', trace_id: 'e2e-clarification-ui',
          data: { taskId, revision: answers.length + 1, kind: 'GOAL_TO_SKILLS', status: 'WAITING_INPUT',
            executionMode: 'OPERATOR', reviewedGoal: 'Synthetic browser-only clarification fixture.',
            question: questions[answers.length], conversation: answers,
            budget: { reservedUsdMicros: '0', actualUsdMicros: '0' },
            counters: { decisions: answers.length + 1, tools: 0 }, toolTrace: [] },
        } });
        return;
      }
      if (pathname === `/api/learning-operator/tasks/${taskId}/input` && request.method() === 'POST') {
        const input = request.postDataJSON();
        const question = questions[answers.length]!;
        expect(input.expectedTaskRevision).toBe(answers.length + 1);
        expect(input.answer).toBeTruthy();
        const turn = { question, answer: input.answer as string };
        answers.push(turn);
        submitted.push(turn);
        await route.fulfill({ status: 202, json: {
          success: true, code: 202, message: 'Synthetic UI contract fixture.', trace_id: 'e2e-clarification-input',
          data: { taskId, revision: answers.length + 1, status: 'QUEUED' },
        } });
        return;
      }
      await route.continue();
    });
    await page.goto(`/my-roadmaps/operator?task=${encodeURIComponent(taskId)}`);
    await expect(page.locator('#operator-answer')).toBeVisible();
    await page.getByLabel(questions[0]!, { exact: true }).fill('Build a portfolio project.');
    await page.getByRole('button', { name: 'G\u1EEDi th\u00F4ng tin', exact: true }).click();
    await page.getByLabel(questions[1]!, { exact: true }).fill('Four hours each week.');
    await page.getByRole('button', { name: 'G\u1EEDi th\u00F4ng tin', exact: true }).click();
    const history = page.getByRole('region', { name: 'Trao \u0111\u1ED5i tr\u01B0\u1EDBc \u0111\u00E2y' });
    await expect(history.getByText(questions[0]!, { exact: true })).toBeVisible();
    await expect(history.getByText('Build a portfolio project.', { exact: true })).toBeVisible();
    await expect(history.getByText(questions[1]!, { exact: true })).toBeVisible();
    await expect(history.getByText('Four hours each week.', { exact: true })).toBeVisible();
    expect(submitted).toEqual([
      { question: questions[0], answer: 'Build a portfolio project.' },
      { question: questions[1], answer: 'Four hours each week.' },
    ]);
    // All task and input responses above are synthetic; this verifies only the browser contract.
  } finally {
    await page.unroute('**/api/learning-operator/tasks/**');
  }
});
