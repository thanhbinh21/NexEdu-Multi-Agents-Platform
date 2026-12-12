import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, request, test, type BrowserContext, type Page } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

function readPaymentDevelopmentConfig() {
  const envPath = path.resolve(process.cwd(), 'services/payment-service/.env');
  if (!existsSync(envPath)) return null;
  const values = new Map<string, string>();
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const separator = trimmed.indexOf('=');
    const key = trimmed.slice(0, separator).trim();
    const raw = trimmed.slice(separator + 1).trim();
    values.set(key, raw.replace(/^(['"])(.*)\1$/, '$2'));
  }
  const get = (key: string) => process.env[key]?.trim() || values.get(key);
  const accountNumber = get('SEPAY_ACCOUNT_NUMBER');
  const webhookSecret = get('SEPAY_TEST_WEBHOOK_SECRET');
  if (get('NODE_ENV') !== 'development'
    || get('SEPAY_WEBHOOK_MODE') !== 'test'
    || get('PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED') !== 'true'
    || get('PAYMENT_DEVELOPMENT_REFUND_CONFIRM_ENABLED') !== 'true'
    || get('SEPAY_SANDBOX_CONFIRMED') !== 'true'
    || !accountNumber
    || get('SEPAY_SANDBOX_ACCOUNT') !== accountNumber
    || !webhookSecret
    || /^(replace-with|change-this)/i.test(webhookSecret)) return null;
  return { accountNumber, webhookSecret, sandboxQrEnabled: get('SEPAY_SANDBOX_QR_ACCOUNT') === accountNumber };
}

const paymentConfig = readPaymentDevelopmentConfig();

test('two paid Learners keep Q&A private across every Learner surface @finance', async ({ page, browser }) => {
  test.setTimeout(300_000);
  expect(paymentConfig, 'Requires the established Development signed synthetic-payment configuration.').toBeTruthy();
  const s = await creatorScenario();
  const learners = [await s.actor('LEARNER'), await s.actor('LEARNER')];
  const contexts: BrowserContext[] = [];
  try {
    const content = await s.article('CONTENT', false, 'paid private Q&A');
    const path = await s.ok(s.creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(), expectedRevision: 0,
      document: { schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 75000,
        title: `${s.marker} private Q&A`, description: 'Two paid learners exchange privately with their Creator.', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
        stages: [{ id: randomUUID(), title: 'Private questions', entries: [{ id: randomUUID(), kind: 'CONTENT', contentId: content.id, context: 'Ask about safe retries.' }] }] },
    }, 201);
    s.paths.push(path.id);
    await s.ok(s.creator.token, `/course/api/creator/learning-paths/${path.id}/qa-configuration`, 'PATCH', { commandId: randomUUID(), expectedQaConfigurationRevision: 0, enabled: true });
    await s.ok(s.creator.token, `/course/api/creator/learning-paths/${path.id}/publish`, 'POST', { commandId: randomUUID(), expectedRevision: path.draftRevision, expectedFingerprint: path.draftFingerprint });
    const questions: Array<{ id: string; title: string; content: string }> = [];
    const learnerPages: Page[] = [];
    const scopes: string[] = [];
    const lessonIds: string[] = [];
    const replies = ['Private Creator answer for Learner A: retain request key A.', 'Private Creator answer for Learner B: retain request key B.'];
    for (const [index, learner] of learners.entries()) {
      const quote = await s.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`);
      expect(quote.amount).toBe(75000);
      const order = await s.ok(learner.token, `/payment/api/creator-paths/${path.id}/orders`, 'POST', { quoteId: quote.quoteId }, 201);
      const payload = JSON.stringify({ id: `DEV-${randomUUID()}`, accountNumber: paymentConfig!.accountNumber, code: order.paymentInfo.paymentCode,
        transferType: 'in', transferAmount: 75000, referenceCode: `synthetic-private-qa-${index}` });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = `sha256=${createHmac('sha256', paymentConfig!.webhookSecret).update(`${timestamp}.${payload}`).digest('hex')}`;
      const callback = await page.request.post(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/payment/api/sepay/webhook`, {
        data: payload, headers: { 'content-type': 'application/json', 'x-sepay-timestamp': timestamp, 'x-sepay-signature': signature },
      });
      expect(callback.status()).toBe(200);
      await expect.poll(async () => (await s.call(learner.token, `/learning/api/creator-paths/${path.id}/manifest`)).body.data?.sourceOrderId, { timeout: 45_000 }).toBe(order.orderId);
      const manifest = await s.ok(learner.token, `/learning/api/creator-paths/${path.id}/manifest`);
      const learn = await s.ok(learner.token, `/learning/api/learn/${content.id}?creatorPathId=${path.id}&creatorPathRevision=${manifest.pathRevision}`);
      const lessonId = learn.chapters[0].lessons[0].id;
      lessonIds.push(lessonId);
      scopes.push(`courseVersionId=${learn.course.courseVersionId}&creatorPathId=${path.id}&creatorPathRevision=${manifest.pathRevision}`);
      const context = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
      contexts.push(context);
      const learnerPage = await context.newPage();
      learnerPages.push(learnerPage);
      await s.openLearnerPage(learnerPage, learner, `/learn/${content.id}/lesson/${lessonId}?creatorPathId=${path.id}&creatorPathRevision=${manifest.pathRevision}`);
      await learnerPage.getByRole('tab', { name: 'Q&A', exact: true }).click();
      await learnerPage.getByRole('button', { name: 'Đặt câu hỏi', exact: true }).click();
      const title = `${s.marker} Learner ${index === 0 ? 'A' : 'B'} private question`;
      const body = `Private question body ${index}: how should I handle my retry?`;
      await learnerPage.getByLabel('Tiêu đề câu hỏi', { exact: true }).fill(title);
      await learnerPage.getByLabel('Nội dung câu hỏi', { exact: true }).fill(body);
      await learnerPage.getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click();
      await expect(learnerPage.getByText(title, { exact: true }).filter({ visible: true }).first()).toBeVisible();
      const list = await s.ok(learner.token, `/learning/api/courses/${content.id}/qa?${scopes[index]}`);
      expect(list.pagination.total).toBe(1);
      expect(list.items).toHaveLength(1);
      expect(list.items[0].userId).toBe(learner.id);
      questions.push({ id: list.items[0].id, title, content: body });
    }
    console.info('[private-qa] two separate paid orders fulfilled; both Learners posted through lesson UI');

    // The Creator must see both owners and answer each distinct conversation through the UI.
    await s.signIn(page, s.creator.email, '/creator/studio/qa');
    const pending = page.getByRole('table', { name: 'Câu hỏi cần giải quyết', exact: true });
    for (const [index, question] of questions.entries()) {
      const row = pending.getByRole('row').filter({ hasText: question.title });
      await expect(row).toBeVisible();
      const inbox = await s.ok(s.creator.token, '/learning/api/creator/qa-inbox?bucket=needs_reply&sort=oldest');
      expect(inbox.questions.find((item: { id: string }) => item.id === question.id)?.userId).toBe(learners[index].id);
      await row.getByRole('button', { name: 'Trả lời', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Hội thoại hỏi đáp', exact: true });
      await expect(dialog.getByText(question.content, { exact: true })).toBeVisible();
      await expect(dialog.getByText(questions[1 - index].content, { exact: true })).toHaveCount(0);
      await dialog.getByLabel('Phản hồi cho học viên', { exact: true }).fill(replies[index]);
      await dialog.getByRole('button', { name: 'Gửi phản hồi', exact: true }).click();
      await expect(dialog.getByText(replies[index], { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
      await expect(pending.getByRole('row').filter({ hasText: question.title })).toHaveCount(0, { timeout: 30_000 });
      await expect(page.getByRole('table', { name: 'Câu hỏi đã trả lời', exact: true })).toContainText(question.title);
    }
    for (const [index, learner] of learners.entries()) {
      const own = questions[index], other = questions[1 - index];
      // Broad/scoped lists, filters and paging must all enforce ownership server-side.
      for (const endpoint of [
        `/learning/api/qa/my`,
        `/learning/api/qa/my?courseId=${content.id}&${scopes[index]}`,
        `/learning/api/courses/${content.id}/qa?${scopes[index]}`,
        `/learning/api/courses/${content.id}/qa?${scopes[index]}&lessonId=${lessonIds[index]}&status=answered&limit=1`,
      ]) {
        const list = await s.ok(learner.token, endpoint);
        expect(list.pagination.total).toBe(1);
        expect(list.items.map((item: { id: string }) => item.id)).toEqual([own.id]);
      }
      const search = await s.ok(learner.token, `/learning/api/courses/${content.id}/qa?${scopes[index]}&q=${encodeURIComponent(other.title)}`);
      expect(search.items).toEqual([]);
      expect(search.pagination.total).toBe(0);
      const detail = await s.ok(learner.token, `/learning/api/qa/${own.id}`);
      expect(detail.answers.map((answer: { content: string }) => answer.content)).toEqual([replies[index]]);
      expect(detail.answers[0]).toMatchObject({ userId: s.creator.id, isOfficialAnswer: true });
      await expect.poll(async () => {
        const notifications = await s.ok(learner.token, '/notification/api/my?limit=50');
        return notifications.items.some((item: { type: string; metadata?: { questionId?: string } }) => item.type === 'QA_ANSWER_CREATED' && item.metadata?.questionId === own.id);
      }, { timeout: 30_000 }).toBe(true);
      const notifications = await s.ok(learner.token, '/notification/api/my?limit=50');
      expect(notifications.items.some((item: { metadata?: { questionId?: string } }) => item.metadata?.questionId === other.id)).toBe(false);
      for (const endpoint of [`/learning/api/qa/${other.id}`, `/learning/api/qa/${other.id}?page=1&limit=1`]) {
        const denied = await s.call(learner.token, endpoint);
        expect(denied.response.status()).toBe(403);
        expect(denied.body.data).toBeNull();
        expect(JSON.stringify(denied.body)).not.toContain(other.content);
      }
      expect((await s.call(learner.token, `/learning/api/courses/${content.id}/qa/${other.id}/answers`, 'POST', { content: 'Forbidden peer reply', idempotencyKey: randomUUID() })).response.status()).toBe(403);
      expect((await s.call(learner.token, `/learning/api/qa/${other.id}/state`, 'PATCH', { state: 'RESOLVED' })).response.status()).toBe(403);
      for (const endpoint of ['/learning/api/creator/qa-inbox', `/learning/api/creator/questions/${other.id}/history`, `/learning/api/creator/questions/${other.id}/note`, `/learning/api/creator/qa/${other.id}/lesson-preview`]) {
        expect((await s.call(learner.token, endpoint)).response.status()).toBe(403);
      }
      const learnerPage = learnerPages[index];
      await learnerPage.bringToFront();
      await learnerPage.reload();
      await learnerPage.getByRole('tab', { name: 'Q&A', exact: true }).click();
      await expect(learnerPage.getByText(own.title, { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(learnerPage.getByText(other.title, { exact: true })).toHaveCount(0);
      await learnerPage.getByRole('button').filter({ hasText: own.title }).click();
      await expect(learnerPage.getByText(replies[index], { exact: true })).toBeVisible({ timeout: 20_000 });
      await expect(learnerPage.getByText(replies[1 - index], { exact: true })).toHaveCount(0);
      await learnerPage.goto('/dashboard/qa');
      await expect(learnerPage.getByText(own.title, { exact: true })).toBeVisible();
      await expect(learnerPage.getByText(other.title, { exact: true })).toHaveCount(0);
      await learnerPage.getByRole('link').filter({ hasText: own.title }).click();
      await expect(learnerPage.getByText(replies[index], { exact: true })).toBeVisible();
      await expect(learnerPage.getByText(replies[1 - index], { exact: true })).toHaveCount(0);
      await learnerPage.goto(`/qa/${other.id}`);
      await expect(learnerPage.getByText('Bạn không có quyền thực hiện thao tác này hoặc hội thoại đang ở chế độ chỉ xem.', { exact: true })).toBeVisible();
      await expect(learnerPage.getByText(other.title, { exact: true })).toHaveCount(0);
      await expect(learnerPage.getByText(other.content, { exact: true })).toHaveCount(0);
      await expect(learnerPage.getByText(replies[1 - index], { exact: true })).toHaveCount(0);
    }
    // Replacing a real authenticated session in the same browser must not reuse another owner's data.
    await s.openLearnerPage(learnerPages[0], learners[1], '/dashboard/qa');
    await expect(learnerPages[0].getByText(questions[1].title, { exact: true })).toBeVisible();
    await expect(learnerPages[0].getByText(questions[0].title, { exact: true })).toHaveCount(0);
    console.info('[private-qa] lesson, dashboard, direct thread, filtered APIs, cross-owner mutations and account switch isolated for both buyers');
  } finally {
    for (const context of contexts) await context.close();
    await s.cleanup();
  }
});

test('Learner checkout closes automatically and article reader shares the learning workspace @finance', async ({ page, context }) => {
  test.skip(!paymentConfig, 'Requires the established Development synthetic-payment configuration.');
  test.setTimeout(180_000);
  const s = await creatorScenario();
  const learner = await s.actor('LEARNER');
  try {
    const contents = [await s.article('CONTENT', false, 'reader first'), await s.article('CONTENT', false, 'reader next')];
    const created = await s.ok(s.creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(), expectedRevision: 0,
      document: { schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 75000, trialContentId: contents[1].id,
        title: `${s.marker} learner UX`, description: 'Read and apply safe HTTP retries.', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
        stages: [{ id: randomUUID(), title: 'Read and practice', entries: contents.map(content => ({ id: randomUUID(), kind: 'CONTENT', contentId: content.id, context: 'Apply safe retries.' })) }] },
    }, 201);
    s.paths.push(created.id);
    await s.ok(s.creator.token, `/course/api/creator/learning-paths/${created.id}/publish`, 'POST', {
      commandId: randomUUID(), expectedRevision: created.draftRevision, expectedFingerprint: created.draftFingerprint,
    });
    await s.signIn(page, learner.email, `/creator-paths/${created.slug}`);
    await expect(page.getByRole('button', { name: 'Học thử miễn phí', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Mua lộ trình', exact: true }).first().click();
    await expect(page.getByRole('dialog').getByText('Đang chờ xác nhận thanh toán.', { exact: true })).toBeVisible({ timeout: 30_000 });
    const orders = await s.ok(learner.token, '/payment/api/orders/my');
    const order = orders.find((item: { creatorPathId: string }) => item.creatorPathId === created.id);
    expect(order).toBeTruthy();
    const payload = JSON.stringify({ id: `DEV-${randomUUID()}`, accountNumber: paymentConfig!.accountNumber,
      code: order.paymentCode, transferType: 'in', transferAmount: 75000, referenceCode: 'synthetic-learner-ux-event' });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = `sha256=${createHmac('sha256', paymentConfig!.webhookSecret).update(`${timestamp}.${payload}`).digest('hex')}`;
    const callback = await page.request.post(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/payment/api/sepay/webhook`, {
      data: payload, headers: { 'content-type': 'application/json', 'x-sepay-timestamp': timestamp, 'x-sepay-signature': signature },
    });
    expect(callback.status()).toBe(200);
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByRole('link', { name: 'Vào học', exact: true })).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole('button', { name: 'Học thử miễn phí', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Mua lộ trình', exact: true })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('region', { name: 'Giới thiệu và đăng ký lộ trình', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const popup = context.waitForEvent('page');
    await page.getByRole('link', { name: 'Vào học', exact: true }).click();
    const reader = await popup;
    await expect(reader.getByRole('heading', { name: 'Nội dung bài học', exact: true })).toBeVisible();
    await expect(reader.getByRole('complementary', { name: 'Bảng học tập', exact: true })).toBeVisible();
    await expect(reader.getByRole('tab', { name: 'Tổng quan', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(reader.getByRole('tab', { name: 'Transcript', exact: true })).toHaveCount(0);
    await reader.getByRole('tab', { name: 'Tổng quan', exact: true }).focus();
    await reader.keyboard.press('ArrowRight');
    await expect(reader.getByRole('tab', { name: 'Q&A', exact: true })).toBeFocused();
    await reader.getByRole('tab', { name: 'Tổng quan', exact: true }).click();
    await expect(reader.getByRole('navigation', { name: 'Nội dung trong lộ trình', exact: true }).first()).toBeVisible();
    await reader.getByRole('button', { name: 'Xong', exact: true }).click();
    await expect(reader.getByRole('button', { name: 'Đã xong', exact: true })).toBeVisible({ timeout: 20_000 });
    await reader.locator('a[data-nav="next"]').click();
    await expect(reader).toHaveURL(new RegExp(`/learn/${contents[1].id}/lesson/`));
    await reader.setViewportSize({ width: 390, height: 844 });
    await expect(reader.getByRole('heading', { name: 'Nội dung bài học', exact: true })).toBeVisible();
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await reader.close();
    await page.reload();
    await expect(page.getByRole('link', { name: 'Tiếp tục học', exact: true })).toBeVisible();
    await page.goto('/dashboard/orders');
    const action = page.getByRole('link', { name: 'Vào lộ trình', exact: true });
    await expect(action).toBeVisible();
    const alignment = await action.evaluate(element => ({ right: element.getBoundingClientRect().right, parentRight: element.parentElement!.getBoundingClientRect().right }));
    expect(Math.abs(alignment.right - alignment.parentRight)).toBeLessThan(2);
    await page.goto('/creators');
    await expect(page.getByLabel('Tìm tên, chuyên môn hoặc lĩnh vực', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Lĩnh vực chuyên môn', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: 'Bộ lọc Creator' })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await s.cleanup(); }
});

test('fixed Path purchase includes selected trial, future Content and published FAQ/practice updates @finance', async ({ page }) => {
  test.skip(!paymentConfig, 'Requires the established Development synthetic-payment configuration.');
  test.setTimeout(240_000);
  const s = await creatorScenario();
  const learner = await s.actor('LEARNER');
  const trialOnly = await s.actor('LEARNER');
  try {
    const first = await s.article('CONTENT', false, 'fixed first');
    const second = await s.article('CONTENT', false, 'fixed trial');
    const document = { schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 75000, trialContentId: second.id,
      title: `${s.marker} fixed offer`, description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      stages: [{ id: randomUUID(), title: 'Learn APIs', entries: [first, second].map(content => ({ id: randomUUID(), kind: 'CONTENT', contentId: content.id, context: 'Learn this published Content.' })) }] };
    const path = await s.ok(s.creator.token, '/course/api/creator/learning-paths', 'POST', { commandId: randomUUID(), expectedRevision: 0, document }, 201);
    s.paths.push(path.id);
    const readPath = () => s.ok(s.creator.token, `/course/api/creator/learning-paths/${path.id}`);
    const publish = async () => { const current = await readPath(); await s.ok(s.creator.token, `/course/api/creator/learning-paths/${path.id}/publish`, 'POST', { commandId: randomUUID(), expectedRevision: current.draftRevision, expectedFingerprint: current.draftFingerprint }); };
    await publish();
    console.info('[fixed-path] published');
    const trial = await s.ok(learner.token, `/learning/api/creator-paths/${path.id}/trial`, 'POST', { requestKey: randomUUID() });
    expect(trial.trialContentId).toBe(second.id);
    expect((await s.call(learner.token, `/learning/api/learn/${first.id}`)).response.status()).toBe(403);
    expect((await s.call(learner.token, `/learning/api/creator-paths/${path.id}/manifest`)).response.status()).toBe(404);
    const quote = await s.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`);
    expect(quote.amount).toBe(75000);
    const order = await s.ok(learner.token, `/payment/api/creator-paths/${path.id}/orders`, 'POST', { quoteId: quote.quoteId }, 201);
    const payload = JSON.stringify({ id: `DEV-${randomUUID()}`, accountNumber: paymentConfig!.accountNumber,
      code: order.paymentInfo.paymentCode, transferType: 'in', transferAmount: 75000, referenceCode: 'synthetic-development-event' });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = `sha256=${createHmac('sha256', paymentConfig!.webhookSecret).update(`${timestamp}.${payload}`).digest('hex')}`;
    const callback = await page.request.post(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/payment/api/sepay/webhook`, {
      data: payload, headers: { 'content-type': 'application/json', 'x-sepay-timestamp': timestamp, 'x-sepay-signature': signature },
    });
    expect(callback.status()).toBe(200);
    await expect.poll(async () => (await s.call(learner.token, `/learning/api/creator-paths/${path.id}/manifest`)).body.data?.sourceOrderId, { timeout: 30000 }).toBe(order.orderId);
    const bought = await s.ok(learner.token, `/learning/api/learn/${first.id}`);
    const pin = bought.course.courseVersionId;
    expect((await s.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`)).amount).toBe(0);
    console.info('[fixed-path] paid and fulfilled');

    const added = await s.article('CONTENT', false, 'fixed addition');
    document.stages[0].entries.push({ id: randomUUID(), kind: 'CONTENT', contentId: added.id, context: 'Included for existing buyers.' });
    let current = await readPath();
    await s.ok(s.creator.token, `/course/api/creator/learning-paths/${path.id}/draft-save`, 'POST', { commandId: randomUUID(), expectedRevision: current.draftRevision, document });
    await publish();
    const updated = await s.ok(learner.token, `/learning/api/creator-paths/${path.id}/manifest`);
    expect(updated.manifest.entries).toHaveLength(3);
    expect((await s.ok(learner.token, `/learning/api/learn/${added.id}`)).course.courseVersionId).toBeTruthy();
    await s.ok(trialOnly.token, `/learning/api/creator-paths/${path.id}/trial`, 'POST', { requestKey: randomUUID() });
    expect((await s.call(trialOnly.token, `/learning/api/learn/${added.id}`)).response.status()).toBe(403);
    console.info('[fixed-path] future Content included; trial-only denied');

    const source = await s.readCourse(first.id);
    const sourceDocument = source.authoringDraft.creatorContentDocument;
    await s.ok(s.creator.token, `/course/api/courses/${first.id}`, 'PUT', { expectedRevision: source.draftRevision,
      authoringDraft: { promise: source.authoringDraft.promise, completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] }, creatorContentDocument: { ...sourceDocument, practice: [{ key: 'practice:later', title: 'New published practice', prompt: 'Explain why retries must preserve the request key.', successCriteria: ['Mention idempotency.'], starterMaterials: [], order: 0 }] } } });
    current = await readPath();
    await s.ok(s.creator.token, `/course/api/creator/learning-paths/${path.id}/draft-save`, 'POST', { commandId: randomUUID(), expectedRevision: current.draftRevision, document });
    await publish();
    const learned = await s.ok(learner.token, `/learning/api/learn/${first.id}`);
    expect(learned.course.courseVersionId).toBe(pin);
    expect(learned.course.creatorContentDocument.practice).toEqual(expect.arrayContaining([expect.objectContaining({ prompt: 'Explain why retries must preserve the request key.' })]));
    current = await readPath();
    const faq = await s.ok(s.creator.token, `/learning/api/creator-paths/${path.id}/faqs`, 'POST', { commandId: randomUUID(), creatorPathRevision: current.publicRevision, question: 'Do previous buyers receive this update?', answer: 'Yes. The published Path update is included.' }, 201);
    await s.ok(s.creator.token, `/learning/api/creator-paths/${path.id}/faqs/${faq.id}`, 'PUT', { question: faq.question, answer: faq.answer, expectedRevision: faq.revision, displayOrder: 0, isPublished: true });
    const faqs = await s.ok(learner.token, `/learning/api/creator-paths/${path.id}/faqs`);
    expect(faqs).toEqual(expect.arrayContaining([expect.objectContaining({ id: faq.id })]));
    console.info('[fixed-path] published FAQ/practice visible; original pin retained');

    await s.openLearnerPage(page, learner, `/creator-paths/${path.slug}`);
    await expect(page.getByRole('link', { name: 'Vào học', exact: true }).first()).toBeVisible({ timeout: 20000 });
    expect(await page.locator('#creator-path-price').count()).toBe(0);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const pathEditorUrl = `/creator/studio/learning-paths/${path.id}`;
    await s.openLearnerPage(page, s.creator, pathEditorUrl);
    await expect(page.getByLabel('Giá lộ trình (VND)', { exact: true })).toHaveValue('75000');
    await expect(page.getByRole('combobox', { name: 'Bài học thử', exact: true })).toHaveText(second.title);
    await page.getByLabel('Giá lộ trình (VND)', { exact: true }).fill('86000');
    await page.getByRole('combobox', { name: 'Bài học thử', exact: true }).click();
    await page.getByRole('option', { name: first.title, exact: true }).click();
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).first().click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bản nháp lộ trình. Bạn có thể xuất bản khi sẵn sàng.' })).toBeVisible();
    await page.goto(pathEditorUrl);
    await expect.poll(async () => (await readPath()).document.priceVnd).toBe(86000);
    await page.reload();
    await expect(page.getByLabel('Giá lộ trình (VND)', { exact: true })).toHaveValue('86000');
    await expect(page.getByRole('combobox', { name: 'Bài học thử', exact: true })).toHaveText(first.title);
    expect((await s.ok(learner.token, `/payment/api/orders/${order.orderId}`)).amount).toBe(75000);
  } finally { await s.cleanup(); }
});

test('one development Creator Path order unlocks and navigates its unique pinned Content once @finance', async ({ browser }, testInfo) => {
  test.skip(!paymentConfig, 'Creator Path checkout/refund acceptance requires explicitly confirmed local development sandbox configuration.');
  test.setTimeout(360_000);
  const scenario = await creatorScenario();
  const creator = scenario.creator;
  const learner = await scenario.actor('LEARNER');
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const checkoutContent: Array<{ id: string; versionId: string }> = [];
  let callbackClient: Awaited<ReturnType<typeof request.newContext>> | null = null;
  let orderContext: BrowserContext | null = null;
  let orderPage: Page | null = null;

  try {
    const categories = await scenario.ok(creator.token, '/course/api/categories');
    expect(categories.length).toBeGreaterThan(0);
    const categoryId = categories[0].id as string;
    const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;

    async function publishPaidArticle(suffix: string, price: number) {
      const title = `${scenario.marker} ${suffix}`;
      const description = `Development-only paid Creator Content used to verify one-time multi-Content path checkout. ${suffix}.`;
      const created = await scenario.ok(creator.token, '/course/api/courses', 'POST', {
        title,
        description,
        level: 'BEGINNER',
        categoryId,
        creatorResourceKind: 'CONTENT',
        contentFormat: 'ARTICLE',
        idempotencyKey: randomUUID(),
      }, 201);
      scenario.courses.push(created.id);
      const curriculum = await scenario.ok(creator.token, `/course/api/courses/${created.id}/curriculum`);
      const primaryLesson = curriculum.chapters.flatMap((chapter: { lessons: Array<{ id: string }> }) => chapter.lessons)[0];
      expect(primaryLesson, `${suffix} Content must have its single system-managed lesson`).toBeTruthy();

      const document = {
        title,
        description,
        lesson: {
          stableLessonKey: `lesson:${primaryLesson.id}`,
          title: `${suffix} article`,
          format: 'ARTICLE',
          source: {
            kind: 'TEXT',
          body: `This ${suffix} development article explains the one-time access boundary for a Creator Path. The purchase pins this exact Content version and grants access through the order source.`,
          },
        },
        practice: [],
      };
      const promise = {
        outcomes: [],
        targetLearners: ['Development learner scenario'],
        prerequisites: [],
        workload: 'Five minutes of reading',
        guidedLearningMinutes: 5,
        optionalPracticeMinutes: null,
        language: 'en',
        completionSummary: 'Read the paid Content article.',
        accessibilitySummary: 'Text article with a single primary reading source.',
      };
      const current = await scenario.readCourse(created.id);
      await scenario.ok(creator.token, `/course/api/instructor/courses/${created.id}/draft-save`, 'POST', {
        commandId: randomUUID(),
        expectedRevision: current.draftRevision,
        metadata: { title, description, thumbnail, level: 'BEGINNER', categoryId },
        authoringDraft: {
          creatorContentFormat: 'ARTICLE',
          creatorContentDocument: document,
          promise,
          completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
        },
      });

      return { id: created.id as string, versionId: '' };
    }

    await scenario.courseBudget(65);
    checkoutContent.push(await publishPaidArticle('Bundle first Content', 1_000));
    checkoutContent.push(await publishPaidArticle('Bundle second Content', 2_000));

    const pathTitle = `${scenario.marker} multi-Content checkout`;
    const pathDocument = {
      schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 5_000, trialContentId: checkoutContent[1].id,
      title: pathTitle,
      description: 'Development scenario for a single order that grants multiple Creator Content entitlements.',
      goal: 'Read both Content articles with one purchase.',
      targetAudience: 'Development learners verifying Creator Path checkout.',
      prerequisites: [],
      estimatedHours: 0.2,
      stages: [{
        id: randomUUID(),
        title: 'Paid Content',
        entries: [
          { id: randomUUID(), kind: 'CONTENT', contentId: checkoutContent[0].id, context: 'First paid article in the bundle.' },
          { id: randomUUID(), kind: 'CONTENT', contentId: checkoutContent[1].id, context: 'Second paid article in the bundle.' },
          { id: randomUUID(), kind: 'CONTENT', contentId: checkoutContent[1].id, context: 'Repeated reference must not create a second purchase line.' },
        ],
      }],
    };
    const path = await scenario.ok(creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(),
      expectedRevision: 0,
      document: pathDocument,
    }, 201);
    scenario.paths.push(path.id);

    const readPath = () => scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}`);
    let ownerPath = await readPath();
    await scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}/publish`, 'POST', {
      commandId: randomUUID(), expectedRevision: ownerPath.draftRevision, expectedFingerprint: ownerPath.draftFingerprint,
    });
    ownerPath = await readPath();
    expect(ownerPath.status).toBe('PUBLISHED');
    const pathSlug = ownerPath.slug as string;
    for (const content of checkoutContent) content.versionId = (await scenario.readCourse(content.id)).activeVersionId;

    const trial = await scenario.ok(learner.token, `/learning/api/creator-paths/${path.id}/trial`, 'POST', { requestKey: randomUUID() });
    expect(trial.trialContentId).toBe(checkoutContent[1].id);
    expect((await scenario.call(learner.token, `/learning/api/learn/${checkoutContent[0].id}`)).response.status()).toBe(403);
    expect((await scenario.call(learner.token, `/learning/api/creator-paths/${path.id}/manifest`)).response.status()).toBe(404);
    const quote = await scenario.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`);
    expect(quote.amount).toBe(5_000);
    expect(quote.contents).toHaveLength(2);
    expect(quote.contents.map((line: { contentId: string }) => line.contentId).sort())
      .toEqual(checkoutContent.map((content) => content.id).sort());
    expect(quote.contents.map((line: { chargedAmountVnd: number }) => line.chargedAmountVnd).sort((a: number, b: number) => a - b))
      .toEqual([0, 0]);

    const orderPath = `/payment/api/creator-paths/${path.id}/orders`;
    let orderId = '';
    let paymentCode = '';
    let orderAmount = 0;
    orderContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    try {
      orderPage = await orderContext.newPage();
      await scenario.signIn(orderPage, learner.email, `/creator-paths/${pathSlug}`);
      await expect(orderPage).toHaveURL(new RegExp(`/creator-paths/${pathSlug}`));
      await expect(orderPage.getByRole('heading', { name: 'Mua lộ trình', exact: true })).toBeVisible();
      const initialOrders = await scenario.ok(learner.token, '/payment/api/orders/my');
      expect(initialOrders.filter((order: { productType: string; creatorPathId: string }) =>
        order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id)).toHaveLength(0);
      const checkoutUrl = new URL(`/creator-paths/${pathSlug}`, orderPage.url()).href;
      let quoteTransportFailed = false;
      await orderPage.route(checkoutUrl, async (route) => {
        const request = route.request();
        if (!quoteTransportFailed && request.method() === 'POST'
          && request.headers()['next-action'] && request.postData()?.includes(path.id)) {
          quoteTransportFailed = true;
          await route.abort('failed');
          return;
        }
        await route.continue();
      });
      try {
        await orderPage.getByRole('button', { name: 'Mua lộ trình', exact: true }).first().click();
        const failedCheckout = orderPage.getByRole('dialog');
        await expect(failedCheckout.getByRole('alert')).toContainText('Không thể kết nối để kiểm tra giá lộ trình.');
        expect(quoteTransportFailed).toBe(true);
        const staleCreateAction = failedCheckout.getByRole('button', { name: 'Tạo đơn và thanh toán một lần', exact: true });
        await expect.poll(async () => await staleCreateAction.count() === 0 || await staleCreateAction.isDisabled()).toBe(true);
        const ordersAfterFailure = await scenario.ok(learner.token, '/payment/api/orders/my');
        expect(ordersAfterFailure.filter((order: { productType: string; creatorPathId: string }) =>
          order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id)).toHaveLength(0);
      } finally {
        await orderPage.unroute(checkoutUrl);
      }
      testInfo.annotations.push({ type: 'ui-fault-boundary', description: 'One quote server-action transport is aborted; no shared database outage or fake backend response.' });
      await orderPage.getByRole('dialog').getByRole('button', { name: 'Lấy báo giá mới', exact: true }).click();
      const checkoutDialog = orderPage.getByRole('dialog');
      await expect(checkoutDialog.getByText('Đang chờ xác nhận thanh toán.', { exact: true })).toBeVisible();
      if (paymentConfig!.sandboxQrEnabled) {
        await expect(checkoutDialog.getByRole('img', { name: 'Mã QR thanh toán lộ trình' })).toBeVisible();
      } else {
        await expect(checkoutDialog.getByText('Thanh toán kiểm thử · Không chuyển tiền thật', { exact: true })).toBeVisible();
        await expect(checkoutDialog.locator('img')).toHaveCount(0);
      }
      await orderPage.getByRole('button', { name: 'Thoát', exact: true }).click();
      await expect(orderPage.getByRole('dialog')).toHaveCount(0);
      await orderPage.getByRole('button', { name: 'Mua lộ trình', exact: true }).first().click();
      await expect(orderPage.getByRole('dialog').getByText('Đang chờ xác nhận thanh toán.', { exact: true })).toBeVisible();
      await orderPage.getByRole('button', { name: 'Đóng', exact: true }).click();
      await expect(orderPage.getByRole('dialog')).toHaveCount(0);
      await orderPage.getByRole('button', { name: 'Mua lộ trình', exact: true }).first().click();
      const pathOrders = await scenario.ok(learner.token, '/payment/api/orders/my');
      const matchingPathOrders = pathOrders.filter((order: { productType: string; creatorPathId: string }) =>
        order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id);
      expect(matchingPathOrders).toHaveLength(1);
      const listedOrder = matchingPathOrders[0];
      expect(listedOrder.amount).toBe(5_000);
      expect(listedOrder.productType).toBe('CREATOR_PATH');
      orderId = listedOrder.id as string;
      testInfo.annotations.push({ type: 'payment-order-id', description: orderId });
      const createdOrder = await scenario.ok(learner.token, `/payment/api/orders/${orderId}`);
      expect(createdOrder.status).toBe('PENDING');
      expect(createdOrder.lines).toHaveLength(2);
      expect(createdOrder.lines.map((line: { courseVersionId: string }) => line.courseVersionId).sort())
        .toEqual(checkoutContent.map((content) => content.versionId).sort());
      paymentCode = (await orderPage.getByRole('dialog').getByText(/^NEX[A-Z0-9]+$/).textContent())?.trim() || '';
      orderAmount = createdOrder.amount;
      expect(paymentCode).toBeTruthy();
      const concurrentAttempts = await Promise.all([
        scenario.call(learner.token, orderPath, 'POST', { quoteId: quote.quoteId }),
        scenario.call(learner.token, orderPath, 'POST', { quoteId: quote.quoteId }),
      ]);
      expect(concurrentAttempts.some((attempt) => attempt.response.status() === 200)).toBe(true);
      expect(concurrentAttempts.every((attempt) => [200, 409].includes(attempt.response.status()))).toBe(true);
      const staleAttempt = concurrentAttempts.find((attempt) => attempt.response.status() === 409);
      if (staleAttempt) {
        expect(staleAttempt.body.data.quote?.quoteId).toBeTruthy();
        const retriedOrder = await scenario.ok(learner.token, orderPath, 'POST', {
          quoteId: staleAttempt.body.data.quote.quoteId,
        }, 200);
        expect(retriedOrder.orderId).toBe(orderId);
      }
      for (const attempt of concurrentAttempts.filter((entry) => entry.response.status() === 200)) {
        expect(attempt.body.data.orderId).toBe(orderId);
      }
      const afterPendingRetry = await scenario.ok(learner.token, '/payment/api/orders/my');
      expect(afterPendingRetry.filter((order: { productType: string; creatorPathId: string }) =>
        order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id)).toHaveLength(1);
    } catch (error) {
      await orderContext.close();
      orderContext = null;
      orderPage = null;
      throw error;
    }

    const callbackPayload = {
      id: `DEV-${randomUUID()}`,
      accountNumber: paymentConfig!.accountNumber,
      code: paymentCode!,
      transferType: 'in',
      transferAmount: orderAmount,
      transactionDate: new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' '),
      referenceCode: 'synthetic-development-event',
    };
    const rawBody = JSON.stringify(callbackPayload);
    const timestamp = String(Math.floor(Date.now() / 1_000));
    const signature = `sha256=${createHmac('sha256', paymentConfig!.webhookSecret)
      .update(`${timestamp}.${rawBody}`).digest('hex')}`;
    callbackClient = await request.newContext({ timeout: 30_000 });
    const staleTimestamp = String(Number(timestamp) - 601);
    const rejectedHeaders = [
      {},
      { 'x-sepay-timestamp': timestamp, 'x-sepay-signature': `sha256=${'0'.repeat(64)}` },
      { 'x-sepay-timestamp': staleTimestamp, 'x-sepay-signature': `sha256=${createHmac('sha256', paymentConfig!.webhookSecret).update(`${staleTimestamp}.${rawBody}`).digest('hex')}` },
    ];
    for (const headers of rejectedHeaders) {
      const rejected = await callbackClient.post(`${gateway}/payment/api/sepay/webhook`, {
        data: rawBody,
        headers: { 'content-type': 'application/json', 'x-trace-id': randomUUID(), ...headers },
      });
      expect(rejected.status()).toBe(401);
      expect((await scenario.ok(learner.token, '/payment/api/orders/' + orderId)).status).toBe('PENDING');
    }
    const sendSyntheticSandboxCallback = async () => callbackClient!.post(`${gateway}/payment/api/sepay/webhook`, {
      data: rawBody,
      headers: {
        'content-type': 'application/json',
        'x-sepay-timestamp': timestamp,
        'x-sepay-signature': signature,
        'x-trace-id': randomUUID(),
      },
    });
    testInfo.annotations.push(
      { type: 'synthetic-sepay-test-callback', description: 'Signed local SePay Test Mode callback; not a provider callback.' },
      { type: 'synthetic-provider-transaction-id', description: callbackPayload.id },
    );
    const firstCallback = await sendSyntheticSandboxCallback();
    if (firstCallback.status() !== 200) throw new Error('Synthetic development webhook was rejected (' + firstCallback.status() + ').');
    expect(await firstCallback.json()).toEqual({ success: true });
    const duplicateCallback = await sendSyntheticSandboxCallback();
    if (duplicateCallback.status() !== 200) throw new Error('Duplicate development webhook was rejected (' + duplicateCallback.status() + ').');
    expect(await duplicateCallback.json()).toEqual({ success: true });

    await expect.poll(async () => {
      const order = await scenario.ok(learner.token, '/payment/api/orders/' + orderId);
      return order.status;
    }, { timeout: 60_000 }).toBe('COMPLETED');

    if (!orderPage) throw new Error('The checkout browser page was not available for fulfillment verification.');
    await expect(orderPage.getByRole('status').filter({ hasText: 'Thanh toán thành công' }))
      .toBeVisible({ timeout: 30_000 });
    await expect.poll(async () => {
      const currentManifest = await scenario.call(learner.token, '/learning/api/creator-paths/' + path.id + '/manifest');
      expect([200, 404]).toContain(currentManifest.response.status());
      return currentManifest.body.data?.sourceOrderId ?? null;
    }, { timeout: 60_000, intervals: [500, 1_000, 2_000] }).toBe(orderId);

    await scenario.signIn(orderPage, learner.email, '/creator-paths/' + pathSlug);
    await expect(orderPage.getByRole('link', { name: 'Vào học', exact: true })).toBeVisible({ timeout: 30_000 });
    const initialPage = await orderPage.request.get('/creator-paths/' + pathSlug);
    expect(initialPage.ok()).toBe(true);
    const initialHtml = await initialPage.text();
    expect(/<a\b[^>]*href="\/learn\/[^"]+"[^>]*>(?:(?!<\/a>)[\s\S])*?Vào học<\/a>/.test(initialHtml)).toBe(true);
    expect(initialHtml.includes('Mua trọn lộ trình một lần')).toBe(false);
    await orderContext?.close();
    orderContext = null;
    orderPage = null;

    const manifest = await scenario.ok(learner.token, `/learning/api/creator-paths/${path.id}/manifest`);
    expect(manifest.sourceOrderId).toBe(orderId);
    expect(manifest.manifest.entries).toHaveLength(2);
    expect(manifest.manifest.entries.map((entry: { contentId: string }) => entry.contentId).sort())
      .toEqual(checkoutContent.map((content) => content.id).sort());
    expect(manifest.manifest.entries.map((entry: { requestedCourseVersionId: string }) => entry.requestedCourseVersionId).sort())
      .toEqual(checkoutContent.map((content) => content.versionId).sort());
    expect(manifest.manifest.entries.map((entry: { learnedCourseVersionId: string }) => entry.learnedCourseVersionId).sort())
      .toEqual(checkoutContent.map((content) => content.versionId).sort());

    for (const content of checkoutContent) {
      const learning = await scenario.ok(learner.token, `/learning/api/learn/${content.id}`);
      expect(learning.course.courseVersionId).toBe(content.versionId);
    }

    const publicPath = await scenario.ok(learner.token, `/course/api/creator-learning-paths/${pathSlug}`);
    const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000';
    const readerContext = await browser.newContext({ baseURL });
    const readerErrors: string[] = [];
    try {
      const reader = await readerContext.newPage();
      reader.on('pageerror', (error) => readerErrors.push(error.message));
      await scenario.signIn(reader, learner.email, `/creator-paths/${publicPath.slug}?view=sections`);
      await expect(reader.getByRole('heading', { name: pathTitle })).toBeVisible();
      const firstContentLink = reader.locator(`a[id^="creator-path-entry-"][href^="/learn/${checkoutContent[0].id}/lesson/"]`).first();
      await expect(firstContentLink).toBeVisible({ timeout: 30_000 });
      const [learningPage] = await Promise.all([
        reader.waitForEvent('popup'),
        firstContentLink.click(),
      ]);
      learningPage.on('pageerror', (error) => readerErrors.push(error.message));
      await expect(learningPage).toHaveURL(new RegExp(`/learn/${checkoutContent[0].id}/lesson/`));
      await expect(reader).toHaveURL(new RegExp(`/creator-paths/${publicPath.slug}`));
      const firstReaderUrl = learningPage.url();

      // Exercise consecutive in-reader transitions before any explicit reload or return to the Path.
      await learningPage.locator('[data-nav="next"]').click();
      await expect(learningPage).toHaveURL(new RegExp(`/learn/${checkoutContent[1].id}/lesson/`));
      await expect(learningPage.locator('[data-nav="prev"]')).toBeVisible();
      await learningPage.locator('[data-nav="prev"]').click();
      await expect(learningPage).toHaveURL(new RegExp(`/learn/${checkoutContent[0].id}/lesson/`));
      await learningPage.locator('[data-nav="next"]').click();
      await expect(learningPage).toHaveURL(new RegExp(`/learn/${checkoutContent[1].id}/lesson/`));
      await expect(learningPage.getByText(/This Bundle second Content development article explains/)).toBeVisible({ timeout: 15_000 });
      expect(learningPage.url()).not.toBe(firstReaderUrl);
      expect(readerErrors).toEqual([]);

      await learningPage.goto('/dashboard/creator-paths');
      await expect(learningPage.getByRole('heading', { name: 'Nội dung Creator của tôi', exact: true })).toBeVisible();
      const purchasedPath = learningPage.locator('details').filter({ hasText: pathTitle }).first();
      await expect(purchasedPath).toBeVisible();
      if (await purchasedPath.getAttribute('open') === null) await purchasedPath.locator('summary').click();
      await expect(purchasedPath).toHaveAttribute('open', '');
      const continueFirstContent = purchasedPath.locator(`a[href^="/learn/${checkoutContent[0].id}?"]`).first();
      await expect(continueFirstContent).toBeVisible();
      const continueUrl = new URL((await continueFirstContent.getAttribute('href'))!, baseURL);
      expect(continueUrl.searchParams.get('creatorVersionId')).toBe(checkoutContent[0].versionId);
      expect(continueUrl.searchParams.get('creatorPathId')).toBe(path.id);
      const [continuedContentPage] = await Promise.all([
        learningPage.waitForEvent('popup'),
        continueFirstContent.click(),
      ]);
      await expect(continuedContentPage).toHaveURL(new RegExp(`/learn/${checkoutContent[0].id}/lesson/`));
      await expect(continuedContentPage.getByText(/This Bundle first Content development article explains/)).toBeVisible({ timeout: 15_000 });
      await continuedContentPage.close();
      await learningPage.close();
    } finally {
      await readerContext.close();
    }

    await expect.poll(async () => {
      const earnings = await scenario.ok(creator.token, '/payment/api/instructor/earnings');
      return earnings.filter((earning: { orderId: string }) => earning.orderId === orderId).length;
    }, { timeout: 60_000 }).toBe(1);

    await scenario.courseBudget(65);
    const purchasedPathRevision = manifest.manifest.pathRevision;
    const addedContent = await publishPaidArticle('Added after Path purchase', 500);
    const pathDraft = await readPath();
    const amendedDocument = structuredClone(pathDocument);
    amendedDocument.stages[0].entries.push({
      id: randomUUID(), kind: 'CONTENT', contentId: addedContent.id,
      context: 'Added after the learner purchased the previous Path revision.',
    });
    const savedAmendment = await scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}/draft-save`, 'POST', {
      commandId: randomUUID(), expectedRevision: pathDraft.draftRevision, document: amendedDocument,
    });
    await scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}/publish`, 'POST', {
      commandId: randomUUID(), expectedRevision: savedAmendment.draftRevision, expectedFingerprint: savedAmendment.draftFingerprint,
    });

    addedContent.versionId = (await scenario.readCourse(addedContent.id)).activeVersionId;
    const pinnedManifest = await scenario.ok(learner.token, `/learning/api/creator-paths/${path.id}/manifest`);
    expect(pinnedManifest.manifest.pathRevision).toBeGreaterThan(purchasedPathRevision);
    expect(pinnedManifest.manifest.entries).toHaveLength(3);
    expect(pinnedManifest.manifest.entries.some((entry: { contentId: string }) => entry.contentId === addedContent.id)).toBe(true);
    expect((await scenario.call(learner.token, `/learning/api/learn/${addedContent.id}`)).response.status()).toBe(200);
    const addedContentQuote = await scenario.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`);
    expect(addedContentQuote.amount).toBe(0);
    expect(addedContentQuote.contents).toHaveLength(3);
    expect(addedContentQuote.contents.find((line: { contentId: string }) => line.contentId === addedContent.id))
      .toMatchObject({ accessAtQuote: 'ALREADY_OWNED', chargedAmountVnd: 0 });

    await scenario.courseBudget(65);
    const freeSharedContent = await publishPaidArticle('Free shared-Path Content', 0);
    const secondPathTitle = `${scenario.marker} shared Content free registration`;
    const secondPath = await scenario.ok(creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(), expectedRevision: 0,
      document: {
        schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 0,
        title: secondPathTitle,
        description: 'A second Path shares one already-owned Content without adding another enrollment.',
        goal: 'Verify shared Content access and register one free Content.',
        targetAudience: 'Development learners verifying shared Path entitlements.',
        prerequisites: [],
        estimatedHours: 0.1,
        stages: [{
          id: randomUUID(), title: 'Shared and free Content', entries: [
            { id: randomUUID(), kind: 'CONTENT', contentId: checkoutContent[0].id, context: 'Already purchased from the first Path.' },
            { id: randomUUID(), kind: 'CONTENT', contentId: freeSharedContent.id, context: 'Free Content added by this second Path.' },
          ],
        }],
      },
    }, 201);
    scenario.paths.push(secondPath.id);
    let secondOwnerPath = await scenario.ok(creator.token, `/course/api/creator/learning-paths/${secondPath.id}`);
    await scenario.ok(creator.token, `/course/api/creator/learning-paths/${secondPath.id}/publish`, 'POST', {
      commandId: randomUUID(), expectedRevision: secondOwnerPath.draftRevision, expectedFingerprint: secondOwnerPath.draftFingerprint,
    });

    const orderHistoryBeforeFreeRegistration = await scenario.ok(learner.token, '/payment/api/orders/my');
    const enrollmentBeforeFreeRegistration = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    expect(enrollmentBeforeFreeRegistration.filter((entry: { id: string }) => entry.id === checkoutContent[0].id)).toHaveLength(1);
    await scenario.ok(learner.token, `/learning/api/creator-paths/${secondPath.id}/register`, 'POST', { requestKey: randomUUID() }, 201);
    const sharedPathManifest = await scenario.ok(learner.token, `/learning/api/creator-paths/${secondPath.id}/manifest`);
    expect(sharedPathManifest.sourceOrderId).toBeNull();
    expect(sharedPathManifest.manifest.entries.map((entry: { contentId: string }) => entry.contentId).sort())
      .toEqual([checkoutContent[0].id, freeSharedContent.id].sort());
    const enrollmentAfterFreeRegistration = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    expect(enrollmentAfterFreeRegistration.filter((entry: { id: string }) => entry.id === checkoutContent[0].id)).toHaveLength(1);
    expect(enrollmentAfterFreeRegistration.filter((entry: { id: string }) => entry.id === freeSharedContent.id)).toHaveLength(1);
    expect(await scenario.ok(learner.token, '/payment/api/orders/my')).toHaveLength(orderHistoryBeforeFreeRegistration.length);

    const refund = await scenario.ok(scenario.admin, `/payment/api/admin/orders/${orderId}/refund`, 'POST', {
      refundReason: 'Synthetic development acceptance refund; no provider operation is performed.',
    });
    testInfo.annotations.push({ type: 'payment-refund-id', description: refund.id });
    expect(refund.status).toBe('EXECUTION_PENDING');
    const settlementReference = `DEV-UNVERIFIED-${randomUUID()}`;
    const refundConfirmation = await scenario.call(scenario.admin, `/payment/api/admin/refunds/${refund.id}/confirm`, 'POST', { settlementReference });
    expect(refundConfirmation.response.status()).toBe(200);
    expect(refundConfirmation.body.message).toContain('provider settlement remains unverified');
    expect(refundConfirmation.body.data).toMatchObject({ id: refund.id, status: 'CONFIRMED' });
    const duplicateRefundConfirmation = await scenario.call(scenario.admin, `/payment/api/admin/refunds/${refund.id}/confirm`, 'POST', { settlementReference });
    expect(duplicateRefundConfirmation.response.status()).toBe(200);
    expect(duplicateRefundConfirmation.body.message).toContain('already recorded');

    await expect.poll(async () => (await scenario.ok(learner.token, `/payment/api/orders/${orderId}`)).status, { timeout: 60_000 }).toBe('REFUNDED');
    for (const content of [addedContent]) {
      await expect.poll(async () => (await scenario.call(learner.token, `/learning/api/learn/${content.id}`)).response.status(), { timeout: 60_000 }).toBe(403);
    }
    for (const retained of checkoutContent) expect((await scenario.call(learner.token, `/learning/api/learn/${retained.id}`)).response.status()).toBe(200);
    await expect.poll(async () => (await scenario.call(learner.token, `/learning/api/learn/${freeSharedContent.id}`)).response.status(), { timeout: 60_000 }).toBe(200);
    const refundedEarnings = await scenario.ok(creator.token, '/payment/api/instructor/earnings');
    expect(refundedEarnings.find((earning: { orderId: string }) => earning.orderId === orderId)).toMatchObject({ status: 'REFUNDED' });
  } finally {
    await orderContext?.close().catch(() => undefined);
    await callbackClient?.dispose();
    await scenario.cleanup();
  }
});
