import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
const mode = process.env.E2E_CREATOR_METADATA_MODE || 'disabled';

test(`Creator metadata ${mode}: UI creation, permissions and explicit draft changes`, async ({ page }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(20_000);
  const s = await creatorScenario();
  try {
    await s.courseBudget(55);
    await s.signIn(page, s.creator.email, '/creator/studio/courses/create');
    await page.getByRole('radio', { name: 'Khóa học nhiều bài', exact: true }).check();
    await page.locator('#creator-topic').fill(`${s.marker} HTTP authoring`);
    await page.locator('#creator-summary').fill('A development Course about safe HTTP requests and bounded retries.');
    await page.getByRole('button', { name: 'Tạo khóa học nhiều bài', exact: true }).click();
    await page.waitForURL(/\/creator\/studio\/courses\/[a-f0-9-]{36}(?:\?|$)/);
    const id = new URL(page.url()).pathname.split('/').at(-1)!;
    s.courses.push(id);
    await page.goto(`/creator/studio/courses/${id}?step=3`);
    await page.getByPlaceholder('Tên chương (hệ thống tự đánh số Chương 1, 2...)').fill('Existing HTTP chapter');
    await page.getByRole('button', { name: 'Thêm chương', exact: true }).click();
    await expect(page.getByText('Existing HTTP chapter', { exact: true }).first()).toBeVisible();
    const endpoint = `/course/api/creator/courses/${id}/metadata-assistance`;
    const capability = await s.ok(s.creator.token, `${endpoint}/capability`);
    expect(capability).toMatchObject({ mode, enabled: mode !== 'disabled', mockOnly: mode !== 'gemini' });
    const context = 'HTTP request safety for beginning backend developers. Explain bounded retries and idempotency keys.';
    const before = await s.readCourse(id);
    const curriculum = await s.ok(s.creator.token, `/course/api/courses/${id}/curriculum`);
    const chapterId = curriculum.chapters[0].id;
    const createInput = { commandId: randomUUID(), expectedRevision: before.draftRevision, context, targets: [{ field: 'courseTitle' }] };

    if (mode === 'disabled') {
      await expect(page.getByRole('button', { name: 'Tạo proposal mock', exact: true })).toBeDisabled();
      const proposals = await s.ok(s.creator.token, `${endpoint}/proposals`);
      expect((await s.call(s.creator.token, `${endpoint}/proposals`, 'POST', createInput)).response.status()).toBe(503);
      expect(await s.ok(s.creator.token, `${endpoint}/proposals`)).toHaveLength(proposals.length);
      expect((await s.readCourse(id)).draftRevision).toBe(before.draftRevision);
      return;
    }

    if (mode === 'gemini') {
      // Opt-in only: the default regression run never dispatches a provider.
      await page.getByRole('checkbox', { name: /Tiêu đề khóa học ·/ }).check();
      await page.getByRole('checkbox', { name: /Mô tả khóa học ·/ }).check();
      await page.getByRole('checkbox', { name: /Existing HTTP chapter/ }).check();
      await page.locator('#metadata-topic').fill('Safe HTTP retries for beginning backend developers');
      await page.locator('#metadata-audience').fill('Beginning backend developers who know HTTP and REST.');
      await page.locator('#metadata-outcomes').fill('Handle uncertain HTTP timeouts with bounded retries and idempotency keys.');
      await page.locator('#metadata-language').selectOption('en');
      await page.locator('#creator-metadata-context').fill(context);
      await page.getByRole('checkbox', { name: /Tôi có quyền sử dụng brief/ }).check();
      await page.getByRole('button', { name: 'Tạo đề xuất bằng AI', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Diff proposal · PROPOSED', exact: true })).toBeVisible({ timeout: 50_000 });
      const proposal = (await s.ok(s.creator.token, `${endpoint}/proposals`))[0];
      expect(proposal).toMatchObject({ mode: 'gemini', usage: { mocked: false, providerCalls: 1, billingPolicy: 'FREE_TIER_ONLY' } });
      expect((await s.readCourse(id)).draftRevision).toBe(before.draftRevision);
      await page.getByRole('textbox', { name: 'Sửa đề xuất Tiêu đề khóa học', exact: true }).fill(`${s.marker} HTTP retries`);
      await page.getByRole('checkbox', { name: 'Chọn áp dụng Tiêu đề khóa học', exact: true }).check();
      await page.getByRole('button', { name: 'Apply (1 trường)', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Diff proposal · APPLIED', exact: true })).toBeVisible();
      const applied = await s.readCourse(id);
      expect(applied).toMatchObject({ title: `${s.marker} HTTP retries`, description: before.description, draftRevision: before.draftRevision + 1 });
      return;
    }

    await expect(page.getByText('Mock development · không gọi AI provider', { exact: true })).toBeVisible();
    await page.getByRole('checkbox', { name: /Tiêu đề khóa học ·/ }).check();
    await page.getByRole('checkbox', { name: /Mô tả khóa học ·/ }).check();
    await page.getByRole('checkbox', { name: /Existing HTTP chapter/ }).check();
    await page.locator('#creator-metadata-context').fill(context);
    await page.getByRole('checkbox', { name: /Tôi đã chọn nội dung context/ }).check();
    await page.getByRole('button', { name: 'Tạo proposal mock', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Diff proposal · PROPOSED', exact: true })).toBeVisible();
    const proposal = (await s.ok(s.creator.token, `${endpoint}/proposals`))[0];
    expect(proposal.usage).toEqual({ providerCalls: 0, inputTokens: 0, outputTokens: 0, cost: 0, mocked: true });
    expect((await s.readCourse(id)).draftRevision).toBe(before.draftRevision);
    await expect(page.getByRole('checkbox', { name: 'Chọn áp dụng Tiêu đề khóa học', exact: true })).not.toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Chọn áp dụng Mô tả khóa học', exact: true })).not.toBeChecked();
    await page.getByRole('button', { name: 'Đóng phần xem proposal', exact: true }).click();
    expect((await s.ok(s.creator.token, `${endpoint}/proposals/${proposal.id}`)).status).toBe('PROPOSED');
    expect((await s.readCourse(id)).draftRevision).toBe(before.draftRevision);
    await page.locator('#creator-metadata-proposal-history').selectOption(proposal.id);

    await test.step('explicit partial apply is atomic and replay-safe', async () => {
      await page.getByRole('checkbox', { name: 'Chọn áp dụng Tiêu đề khóa học', exact: true }).check();
      await page.getByRole('checkbox', { name: /^Chọn áp dụng Tên chương:/ }).check();
      let applyInput: any;
      const capture = (outgoing: any) => {
        if (outgoing.method() !== 'POST') return;
        try {
          const args = JSON.parse(outgoing.postData() || 'null');
          if (Array.isArray(args)) applyInput = args.find(item => item?.commandId && item?.targets && !item?.context) || applyInput;
        } catch { /* unrelated multipart/RSC requests do not contain this command */ }
      };
      page.on('request', capture);
      await page.getByRole('button', { name: 'Apply (2 trường)', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Diff proposal · APPLIED', exact: true })).toBeVisible();
      page.off('request', capture);
      const applied = await s.readCourse(id);
      expect(applied.draftRevision).toBe(before.draftRevision + 1);
      expect(applied.title).toBe(proposal.patch.courseTitle);
      expect(applied.description).toBe(before.description);
      expect(Number(applied.price)).toBe(Number(before.price));
      expect(applied.status).toBe('DRAFT');
      expect(applied.activeVersionId).toBeNull();
      const changedCurriculum = await s.ok(s.creator.token, `/course/api/courses/${id}/curriculum`);
      expect(changedCurriculum.chapters.map((chapter: any) => chapter.id)).toEqual([chapterId]);
      expect(changedCurriculum.chapters[0].title).toBe(proposal.patch.sectionTitles[0].title);
      expect(applyInput, 'the UI must issue a stable owner command').toBeTruthy();
      const replay = await s.ok(s.creator.token, `${endpoint}/proposals/${proposal.id}/apply`, 'POST', applyInput);
      expect(replay).toMatchObject({ replayed: true, appliedDraftRevision: applied.draftRevision });
      expect((await s.call(s.creator.token, `${endpoint}/proposals/${proposal.id}/apply`, 'POST', { ...applyInput, targets: [{ field: 'courseDescription' }] })).response.status()).toBe(409);
      expect((await s.readCourse(id)).draftRevision).toBe(applied.draftRevision);
    });

    await test.step('stale proposal keeps context and cannot overwrite a concurrent draft', async () => {
      await page.getByRole('button', { name: 'Đóng phần xem proposal', exact: true }).click();
      await page.getByRole('checkbox', { name: /Tiêu đề khóa học ·/ }).check();
      await page.locator('#creator-metadata-context').fill(`Network recovery and bounded retry guidance for API authors. ${context}`);
      await page.getByRole('checkbox', { name: /Tôi đã chọn nội dung context/ }).check();
      await page.getByRole('button', { name: 'Tạo proposal mock', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Diff proposal · PROPOSED', exact: true })).toBeVisible();
      const staleProposal = (await s.ok(s.creator.token, `${endpoint}/proposals`)).find((item: any) => item.status === 'PROPOSED');
      await page.getByRole('checkbox', { name: 'Chọn áp dụng Tiêu đề khóa học', exact: true }).check();
      const current = await s.readCourse(id);
      await s.ok(s.creator.token, `/course/api/courses/${id}`, 'PUT', { expectedRevision: current.draftRevision, description: 'Concurrent manual authoring must survive the stale AI apply attempt.' });
      await page.getByRole('button', { name: 'Apply (1 trường)', exact: true }).click();
      await expect(page.getByRole('alert').filter({ hasText: /Không thể Apply hoặc tự rebase/ })).toBeVisible();
      await expect(page.getByText(staleProposal.context, { exact: true })).toBeVisible();
      expect((await s.readCourse(id)).description).toBe('Concurrent manual authoring must survive the stale AI apply attempt.');
      expect((await s.ok(s.creator.token, `${endpoint}/proposals/${staleProposal.id}`)).status).toBe('PROPOSED');
      await page.getByRole('button', { name: 'Từ chối proposal', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Diff proposal · REJECTED', exact: true })).toBeVisible();
    });

    await test.step('a failed generation keeps input and retries without duplicate proposals', async () => {
      await page.reload();
      await page.getByRole('button', { name: 'Đóng phần xem proposal', exact: true }).click();
      await page.getByRole('checkbox', { name: /Mô tả khóa học ·/ }).check();
      await page.locator('#creator-metadata-context').fill(context);
      await page.getByRole('checkbox', { name: /Tôi đã chọn nội dung context/ }).check();
      const count = (await s.ok(s.creator.token, `${endpoint}/proposals`)).length;
      const actionUrl = `**/creator/studio/courses/${id}?step=3`;
      await page.route(actionUrl, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
      await page.getByRole('button', { name: 'Tạo proposal mock', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Thử lại cùng command', exact: true })).toBeVisible();
      await expect(page.locator('#creator-metadata-context')).toHaveValue(context);
      await page.unroute(actionUrl);
      await page.getByRole('button', { name: 'Thử lại cùng command', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Diff proposal · PROPOSED', exact: true })).toBeVisible();
      expect(await s.ok(s.creator.token, `${endpoint}/proposals`)).toHaveLength(count + 1);
      await page.getByRole('button', { name: 'Từ chối proposal', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Diff proposal · REJECTED', exact: true })).toBeVisible();
    });

    await test.step('schema, owner and credential boundaries are enforced by the owner', async () => {
      const current = await s.readCourse(id);
      const invalid = { ...createInput, commandId: randomUUID(), expectedRevision: current.draftRevision, targets: [{ field: 'price' }] };
      expect((await s.call(s.creator.token, `${endpoint}/proposals`, 'POST', invalid)).response.status()).toBe(400);
      expect((await s.call(s.creator.token, `${endpoint}/proposals`, 'POST', { ...invalid, targets: [{ field: 'sectionTitle', sectionId: randomUUID() }] })).response.status()).toBe(404);
      const other = await s.actor('CREATOR');
      expect((await s.call(other.token, `${endpoint}/proposals/${proposal.id}`)).response.status()).toBe(404);
      const pending = await s.actor('CREATOR', false);
      expect((await s.call(pending.token, `${endpoint}/capability`)).response.status()).toBe(403);
      expect((await s.readCourse(id)).draftRevision).toBe(current.draftRevision);
      await s.ok(s.admin, `/auth/admin/users/${s.creator.id}/creator-credential`, 'PATCH', {
        status: 'SUSPENDED', reason: 'Technical UI acceptance of the current credential boundary.',
        commandId: randomUUID(), idempotencyKey: randomUUID(),
      });
      expect((await s.call(s.creator.token, `${endpoint}/capability`)).response.status()).toBe(403);
      await page.goto(`/creator/studio/courses/${id}?step=3`);
      await expect(page).toHaveURL(/\/creator\/status$/);
    });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await s.cleanup();
  }
});
