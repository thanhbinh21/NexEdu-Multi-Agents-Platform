import { expect, test, type Page } from '@playwright/test';

const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function login(page: Page, email: string, returnTo = '/ai') {
  await page.goto(`${origin}/login?returnTo=${encodeURIComponent(returnTo)}`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const targetPath = new URL(returnTo, origin).pathname;
  await page.waitForURL((url) => url.pathname === targetPath, { waitUntil: 'domcontentloaded', timeout: 60_000 });
}

async function aiRequest(page: Page, path: string, method = 'GET', data?: unknown) {
  return page.request.fetch(path, { method, data, headers: { Origin: origin }, timeout: 55_000 });
}

async function submitChatMessage(page: Page, text: string) {
  const composer = page.locator('#workspace-composer');
  await expect(composer).toBeEditable({ timeout: 25_000 });
  await composer.fill(text);
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const consentDlg = page.getByRole('dialog', { name: /Đồng ý sử dụng NexEdu AI|Bắt đầu trò chuyện/ });
  if (await consentDlg.isVisible({ timeout: 2_500 }).catch(() => false)) {
    const confirmBtn = consentDlg.getByRole('button', { name: /Đồng ý và tiếp tục/ });
    await expect(confirmBtn).toBeEnabled({ timeout: 10_000 });
    await confirmBtn.click();
  }
}

test('Suite 1 LIVE — User Understanding & AI Profile across multiple conversations (Admin binhdev)', async ({ page }) => {
  test.skip(process.env.E2E_P0_ACCEPTANCE_LIVE !== 'true', 'Requires E2E_P0_ACCEPTANCE_LIVE=true.');
  test.setTimeout(240_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, process.env.E2E_ADMIN_EMAIL!, '/ai');
  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });

  // 1. Open AI Profile modal, save structured V2 fields
  await page.getByRole('button', { name: 'Mở Hồ sơ AI', exact: true }).click();
  const profileDialog = page.getByRole('dialog', { name: 'Hồ sơ AI' });
  await expect(profileDialog).toBeVisible({ timeout: 15_000 });

  const runTag = String(Date.now()).slice(-4);
  const goalMarker = `Trở thành Backend Engineer chuyên PostgreSQL và Spring Boot (${runTag})`;
  const bgMarker = `Đã biết JavaScript cơ bản và Node.js, muốn học sâu SQL indexing #${runTag}`;
  await profileDialog.locator('#profile-v2-goal').fill(goalMarker);
  await profileDialog.locator('#profile-v2-bg').fill(bgMarker);
  await profileDialog.locator('#profile-v2-level').selectOption('FAMILIAR');
  await profileDialog.locator('#profile-v2-style').selectOption('STEP_BY_STEP');
  await profileDialog.getByRole('checkbox').check();
  await profileDialog.getByRole('button', { name: 'Lưu Hồ sơ AI', exact: true }).click();
  await expect(profileDialog.getByText(/Đã lưu Hồ sơ AI/)).toBeVisible({ timeout: 15_000 });
  await profileDialog.getByRole('button', { name: 'Đóng', exact: true }).first().click();

  // 2. Fresh conversation 1: verify localized PROFILE_READ shortcut (no raw English enums)
  await page.getByRole('button', { name: 'Hội thoại mới', exact: true }).click();
  await submitChatMessage(page, 'Hồ sơ AI của tôi đang lưu gì?');
  const firstArticle = page.locator('article').filter({ hasText: 'Hồ sơ AI của tôi' });
  await expect(firstArticle.getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 45_000 });
  const profileReadText = await firstArticle.innerText();
  expect(profileReadText).toContain('Backend Engineer');
  expect(profileReadText).not.toContain('FAMILIAR');
  expect(profileReadText).not.toContain('STEP_BY_STEP');

  // 3. Fresh conversation 2: verify cross-conversation profile adaptation
  await page.getByRole('button', { name: 'Hội thoại mới', exact: true }).click();
  await submitChatMessage(page, 'Giải thích ngắn cách dùng EXPLAIN ANALYZE trong PostgreSQL sao cho hợp với mình.');
  await expect(page.locator('article').filter({ hasText: 'EXPLAIN ANALYZE' }).getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 60_000 });
  const conv2Text = await page.locator('article').filter({ hasText: 'EXPLAIN ANALYZE' }).innerText();
  expect(conv2Text.length).toBeGreaterThan(80);

  // 4. Reopen AI Profile, clear BACKGROUND and save -> verify clear-to-forget removes it
  await page.getByRole('button', { name: 'Mở Hồ sơ AI', exact: true }).click();
  await expect(profileDialog.locator('#profile-v2-bg')).toHaveValue(bgMarker, { timeout: 15_000 });
  await profileDialog.locator('#profile-v2-bg').fill('');
  await profileDialog.getByRole('checkbox').check();
  await profileDialog.getByRole('button', { name: 'Lưu Hồ sơ AI', exact: true }).click();
  await expect(profileDialog.getByText(/Đã lưu Hồ sơ AI|Đã cập nhật/)).toBeVisible({ timeout: 15_000 });
  await profileDialog.getByRole('button', { name: 'Đóng', exact: true }).first().click();

  // Reload to confirm persistence of FORGET
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Mở Hồ sơ AI', exact: true }).click();
  await expect(profileDialog.locator('#profile-v2-bg')).toHaveValue('', { timeout: 15_000 });
  await profileDialog.getByRole('button', { name: 'Đóng', exact: true }).first().click();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  console.log(JSON.stringify({ evidence: 'P0_ACCEPTANCE_SUITE1_PROFILE_PASS' }));
});

test('Suite 2 LIVE — Selected Source & Knowledge Understanding: ground, unrelated honesty, mid-chat source switch (Learner)', async ({ page }) => {
  test.skip(process.env.E2E_P0_ACCEPTANCE_LIVE !== 'true', 'Requires E2E_P0_ACCEPTANCE_LIVE=true.');
  test.setTimeout(300_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });

  // 1. Select first available public catalog source via Source Picker UI (search >= 2 chars)
  await page.getByRole('button', { name: /Quản lý nguồn học đã chọn/ }).click();
  const pickerDlg = page.getByRole('dialog', { name: 'Nguồn cho câu hỏi' });
  await expect(pickerDlg).toBeVisible({ timeout: 15_000 });
  const searchInput = pickerDlg.locator('#companion-context-search');
  await expect(searchInput).toBeVisible({ timeout: 15_000 });
  await searchInput.fill('SQL');
  const resultsList = pickerDlg.getByRole('list', { name: 'Kết quả Roadmap và Skill công khai' });
  await expect(resultsList).toBeVisible({ timeout: 20_000 });
  await resultsList.locator('button').first().click();
  const addSourceBtn = pickerDlg.getByRole('button', { name: 'Thêm nguồn', exact: true });
  await expect(addSourceBtn).toBeVisible({ timeout: 15_000 });
  await addSourceBtn.click();
  await expect(pickerDlg.getByRole('heading', { name: /Thêm nguồn học \(1\/5\)/ })).toBeVisible({ timeout: 10_000 });
  await pickerDlg.getByRole('button', { name: 'Hoàn tất', exact: true }).click();
  await expect(page.getByRole('group', { name: /Nguồn học đã chọn \(1\/5\)/ })).toBeVisible({ timeout: 10_000 });

  // 2. Ask overview/detail question grounded in selected source
  await submitChatMessage(page, 'Nguồn học mình vừa chọn bao gồm những chủ đề chính nào và trọng tâm là gì?');
  const firstTurnArticle = page.locator('article').filter({ hasText: 'Nguồn học mình vừa chọn' });
  await expect(firstTurnArticle.getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 75_000 });
  const groundedText = await firstTurnArticle.innerText();
  expect(groundedText.length).toBeGreaterThan(80);
  const hasCitationAnchor = await firstTurnArticle.locator('a[href^="#source-"]').count();
  expect(hasCitationAnchor).toBeGreaterThan(0);

  // 3. Ask completely unrelated question while source 1 stays selected -> must NOT fabricate citations for BGP
  await submitChatMessage(page, 'Giao thức định tuyến BGP giữa các Autonomous System trên Internet hoạt động thế nào?');
  const secondTurnArticle = page.locator('article').filter({ hasText: 'Giao thức định tuyến BGP' });
  await expect(secondTurnArticle.getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 75_000 });
  const unrelatedCitations = await secondTurnArticle.locator('a[href^="#source-"]').count();
  expect(unrelatedCitations).toBe(0);

  // 4. Switch selected source mid-conversation to a different source ("Node")
  await page.getByRole('group', { name: /Nguồn học đã chọn \(1\/5\)/ }).getByRole('button', { name: /^Bỏ / }).first().click();
  await page.getByRole('button', { name: /Quản lý nguồn học đã chọn \(0\/5\)/ }).click();
  await expect(pickerDlg).toBeVisible({ timeout: 15_000 });
  await pickerDlg.locator('#companion-context-search').fill('Node');
  await expect(resultsList.locator('button').first()).toBeVisible({ timeout: 20_000 });
  await resultsList.locator('button').first().click();
  await expect(addSourceBtn).toBeVisible({ timeout: 15_000 });
  await addSourceBtn.click();
  await expect(pickerDlg.getByRole('heading', { name: /Thêm nguồn học \(1\/5\)/ })).toBeVisible({ timeout: 10_000 });
  await pickerDlg.getByRole('button', { name: 'Hoàn tất', exact: true }).click();
  await expect(page.getByRole('group', { name: /Nguồn học đã chọn \(1\/5\)/ })).toBeVisible({ timeout: 10_000 });

  await submitChatMessage(page, 'Với nguồn mới mình vừa đổi sang, hãy tóm tắt nhanh nội dung cốt lõi của nó.');
  const thirdTurnArticle = page.locator('article').filter({ hasText: 'nguồn mới mình vừa đổi sang' });
  await expect(thirdTurnArticle.getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 75_000 });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  console.log(JSON.stringify({ evidence: 'P0_ACCEPTANCE_SUITE2_KNOWLEDGE_PASS' }));
});

test('Suite 3 LIVE — Multi-Agent Handoff, P0 #1/#2/#3, Durability, Responsive (320/375/768/1280) & Auth Boundary', async ({ page, browser }) => {
  test.skip(process.env.E2E_P0_ACCEPTANCE_LIVE !== 'true', 'Requires E2E_P0_ACCEPTANCE_LIVE=true.');
  test.setTimeout(480_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, process.env.E2E_ADMIN_EMAIL!, '/ai');
  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });

  // Snapshot saved My Roadmaps count to prove P0 #2 preserves My Roadmap plans
  const roadmapsBeforeRes = await aiRequest(page, '/api/my-roadmaps');
  expect(roadmapsBeforeRes.status()).toBe(200);
  const roadmapsBeforeCount = ((await roadmapsBeforeRes.json()).data?.items ?? []).length;

  // 1. Trigger combined Knowledge Analyst -> JOIN -> Study Coach handoff with long descriptive prompt
  const longCombinedPrompt = 'Phân tích chuyên sâu kiến trúc MVCC và cơ chế VACUUM trong PostgreSQL cho hệ thống giao dịch thực tế, sau đó tự động tạo một phiên ôn tập cùng Study Coach cho tôi.';
  await submitChatMessage(page, longCombinedPrompt);

  // Verify inline Multi-Agent activity appears and test non-blocking Q&A in parallel
  const activityCard = page.getByTestId('inline-agent-activity-card').first();
  await expect(activityCard).toBeVisible({ timeout: 45_000 });
  await expect(activityCard).toContainText('Knowledge Analyst');

  // Send concurrent Q&A while Analyst runs/hands off
  await submitChatMessage(page, 'VACUUM trong PostgreSQL giải quyết vấn đề gì một câu ngắn?');
  await expect(page.locator('article').filter({ hasText: 'VACUUM trong PostgreSQL giải quyết' }).getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 60_000 });

  // Wait for both Knowledge Analyst artifact and Study Coach handoff session to finish
  const viewArtifactBtn = page.getByRole('button', { name: 'Xem kết quả phân tích' }).first();
  const openCoachBtn = page.getByRole('button', { name: /Mở phiên ôn tập/ }).first();
  await expect(viewArtifactBtn).toBeVisible({ timeout: 150_000 });
  await expect(openCoachBtn).toBeVisible({ timeout: 150_000 });
  await expect(openCoachBtn).toBeEnabled({ timeout: 120_000 });

  // 2. Open Analyst artifact and verify durability across page.reload()
  await viewArtifactBtn.click();
  const focusSection = page.locator('[aria-labelledby="unified-workspace-focus-title"]');
  await expect(focusSection).toBeVisible({ timeout: 20_000 });
  await expect(focusSection).not.toContainText('không còn khả dụng');
  const artifactUrl = new URL(page.url());
  const convId = artifactUrl.searchParams.get('conversation')!;
  const artifactId = artifactUrl.searchParams.get('artifact')!;
  expect(convId).toBeTruthy();
  expect(artifactId).toBeTruthy();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(focusSection).toBeVisible({ timeout: 25_000 });
  await expect(focusSection).not.toContainText('không còn khả dụng');

  // 3. Open Study Coach session -> P0 #1 (MUST be ACTIVE, NOT EXPIRED)
  await openCoachBtn.click();
  await expect(focusSection.getByRole('heading', { level: 3, name: /Câu hỏi 1/ })).toBeVisible({ timeout: 30_000 });
  const sessionUrl = new URL(page.url());
  const sessionId = sessionUrl.searchParams.get('session')!;
  expect(sessionId).toBeTruthy();

  const sessRes1 = await aiRequest(page, `/api/learning-companion/conversations/${convId}/sessions/${sessionId}`);
  expect(sessRes1.status()).toBe(200);
  const sessJson1 = (await sessRes1.json()).data;
  expect(sessJson1.status).toBe('ACTIVE');
  expect(sessJson1.quizMode).toBe('BATCH_MCQ_V1');
  expect(sessJson1.quizItems).toBeUndefined();

  // Answer Q1 deterministically -> reload -> confirm STILL ACTIVE & resumes state
  await focusSection.getByRole('group', { name: 'Các lựa chọn trắc nghiệm' }).getByRole('button').first().click();
  await expect(focusSection.getByText('Kết quả chấm nhanh')).toBeVisible({ timeout: 10_000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(focusSection.getByText('Kết quả chấm nhanh')).toBeVisible({ timeout: 25_000 });

  const sessResAfterReload = await aiRequest(page, `/api/learning-companion/conversations/${convId}/sessions/${sessionId}`);
  expect(sessResAfterReload.status()).toBe(200);
  expect((await sessResAfterReload.json()).data.status).toBe('ACTIVE');

  // Finish session cleanly & confirm COMPLETED persists across reload
  await focusSection.getByRole('button', { name: 'Kết thúc & Tổng kết', exact: true }).click();
  await expect(focusSection.getByText('Tổng kết phiên ôn tập')).toBeVisible({ timeout: 10_000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(focusSection.getByText('Tổng kết phiên ôn tập')).toBeVisible({ timeout: 25_000 });
  const sessCompletedRes = await aiRequest(page, `/api/learning-companion/conversations/${convId}/sessions/${sessionId}`);
  expect(sessCompletedRes.status()).toBe(200);
  expect((await sessCompletedRes.json()).data.status).toBe('COMPLETED');

  // 4. Auth Boundary: Learner cannot read or delete Admin's conversation/session
  const learnerContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const learnerPage = await learnerContext.newPage();
  await login(learnerPage, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  const unauthorizedRead = await aiRequest(learnerPage, `/api/learning-companion/conversations/${convId}`);
  expect([403, 404]).toContain(unauthorizedRead.status());
  const unauthorizedSess = await aiRequest(learnerPage, `/api/learning-companion/conversations/${convId}/sessions/${sessionId}`);
  expect([403, 404]).toContain(unauthorizedSess.status());
  const unauthorizedDel = await aiRequest(learnerPage, `/api/learning-companion/conversations/${convId}`, 'DELETE');
  expect([403, 404]).toContain(unauthorizedDel.status());
  await learnerContext.close();

  // 5. P0 #3 & Responsive Check (320px, 375px, 768px, 1280px) + Delete button visibility
  const desktopSidebar = page.locator('#agent-workspace-sidebar');
  if (!(await desktopSidebar.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Mở thanh bên' }).click();
  }
  await expect(desktopSidebar).toBeVisible({ timeout: 10_000 });
  const targetDeleteBtn = desktopSidebar.locator(`li`)
    .filter({ has: page.locator(`a[href*="conversation=${convId}"]`) })
    .getByRole('button', { name: /^Xóa / }).first();
  await expect(targetDeleteBtn).toBeVisible({ timeout: 10_000 });

  const sidebarBounds = await desktopSidebar.boundingBox();
  const deleteBounds = await targetDeleteBtn.boundingBox();
  expect(sidebarBounds).toBeTruthy();
  expect(deleteBounds).toBeTruthy();
  expect(deleteBounds!.x + deleteBounds!.width).toBeLessThanOrEqual(sidebarBounds!.x + sidebarBounds!.width + 2);
  expect(deleteBounds!.width).toBeGreaterThanOrEqual(24);

  const backToChatBtn = page.getByRole('button', { name: 'Quay lại hội thoại' });
  if (await backToChatBtn.isVisible().catch(() => false)) {
    await backToChatBtn.click();
  }

  for (const vp of [
    { width: 320, height: 740 },
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(vp);
    if (vp.width < 768) {
      const openDrawerBtn = page.getByRole('button', { name: 'Mở thanh bên', exact: true });
      await expect(openDrawerBtn).toBeVisible({ timeout: 5_000 });
      await openDrawerBtn.click();
      const closeDrawerBtn = page.getByRole('button', { name: 'Đóng thanh bên', exact: true });
      await expect(closeDrawerBtn).toBeVisible({ timeout: 5_000 });
      const overflowWithDrawer = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowWithDrawer, `Horizontal overflow with mobile drawer open at ${vp.width}px`).toBeLessThanOrEqual(1);
      await closeDrawerBtn.click();
      await expect(openDrawerBtn).toBeVisible({ timeout: 5_000 });
    }
    await expect(page.locator('#workspace-composer')).toBeVisible({ timeout: 10_000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `Horizontal overflow at ${vp.width}px`).toBeLessThanOrEqual(1);
  }

  // 6. P0 #2: Delete Conversation with child tasks, study session & artifact -> succeeds & disappears cleanly
  await page.setViewportSize({ width: 1280, height: 800 });
  const openSidebarBtn = page.getByRole('button', { name: 'Mở thanh bên' });
  if (await openSidebarBtn.isVisible().catch(() => false)) {
    await openSidebarBtn.click();
  }
  await targetDeleteBtn.click();
  const confirmDelDlg = page.getByRole('dialog', { name: 'Xóa hội thoại này?' });
  await expect(confirmDelDlg).toBeVisible({ timeout: 10_000 });
  const delResponsePromise = page.waitForResponse((res) =>
    res.url().includes(`/api/learning-companion/conversations/${convId}`) && res.request().method() === 'DELETE');
  await confirmDelDlg.getByRole('button', { name: 'Xóa hội thoại', exact: true }).click();
  const delResponse = await delResponsePromise;
  expect(delResponse.status()).toBe(200);
  await expect(confirmDelDlg).toBeHidden({ timeout: 15_000 });

  // Disappears from sidebar immediately and after reload, plus excluded from /history and /tasks
  await expect(desktopSidebar.locator(`a[href*="conversation=${convId}"]`)).toHaveCount(0, { timeout: 10_000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator(`a[href*="conversation=${convId}"]`)).toHaveCount(0, { timeout: 10_000 });

  const historyAfter = await (await aiRequest(page, '/api/learning-companion/history?limit=25')).json();
  expect((historyAfter.data?.items ?? []).some((i: { conversationId?: string; id?: string }) =>
    i.conversationId === convId || i.id === convId)).toBe(false);
  const tasksAfter = await (await aiRequest(page, '/api/learning-companion/tasks?limit=25')).json();
  expect((tasksAfter.data?.items ?? []).some((t: { conversationId?: string }) =>
    t.conversationId === convId)).toBe(false);

  // Verify saved My Roadmaps preserved intact
  const roadmapsAfterRes = await aiRequest(page, '/api/my-roadmaps');
  expect(roadmapsAfterRes.status()).toBe(200);
  expect(((await roadmapsAfterRes.json()).data?.items ?? []).length).toBe(roadmapsBeforeCount);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  console.log(JSON.stringify({
    evidence: 'P0_ACCEPTANCE_SUITE3_MULTIAGENT_DELETE_RESPONSIVE_PASS',
    deletedConvId: convId,
    sessionId,
    artifactId,
  }));
});
