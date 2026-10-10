import { test, expect, request } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test('Learner reads scoped SQL learning references from a pinned path', async ({ page }) => {
  test.setTimeout(90_000);
  const gateway = process.env.E2E_GATEWAY_URL || 'http://localhost:8000';
  await page.goto('/login?returnTo=%2Fdashboard%2Fknowledge-paths');
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname.startsWith('/dashboard'));
  const token = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')?.value;
  expect(token).toBeTruthy();
  // Separate request context keeps exact fixture cleanup available after a browser timeout.
  const api = await request.newContext({ baseURL: gateway, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
  const fixtureKey = `learning-reference-browser-${randomUUID()}`;
  const fixtureTitle = `Technical ${fixtureKey}`;
  let id = '';
  let createAttempted = false;
  try {
    const graphResponse = await api.get('/course/api/public/knowledge/nodes/unit.sql');
    expect(graphResponse.status()).toBe(200);
    const unit = (await graphResponse.json()).data;
    createAttempted = true;
    const created = await api.post('/learning/api/knowledge-learning-paths', { data: {
      idempotencyKey: fixtureKey,
      title: fixtureTitle,
      graphRevision: unit.graphRevision,
      orderedUnitIds: ['unit.sql'],
    } });
    expect(created.status()).toBe(201);
    id = (await created.json()).data.id;
    await page.goto(`/dashboard/knowledge-paths/${id}?unit=unit.sql`);
    await expect(page.getByRole('heading', { name: 'SQL', exact: true })).toBeVisible();
    const references = page.getByRole('region', { name: 'Nguồn tham khảo', exact: true });
    await expect(references.getByRole('heading', { name: 'Học thêm để hiểu rõ', exact: true })).toBeVisible();
    await expect(references.getByRole('link', { name: 'SQLBolt: SELECT queries 101', exact: true }))
      .toHaveAttribute('href', 'https://sqlbolt.com/lesson/select_queries_introduction');
    await expect(references.getByText('Tiếng Anh', { exact: true }).first()).toBeVisible();
    await expect(references.getByText(`Graph r${unit.graphRevision}`, { exact: true })).toBeVisible();
    const pinnedResponse = await api.get(`/learning/api/knowledge-learning-paths/${id}`);
    expect(pinnedResponse.status()).toBe(200);
    const pinned = (await pinnedResponse.json()).data;
    expect(pinned.items[0].content.learningReferences).toEqual(unit.content.learningReferences);
    expect(pinned.graphRevision).toBe(unit.graphRevision);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  } finally {
    // A create can commit even if its HTTP response is interrupted. Recover only
    // this run's UUID-named fixture; never archive another test's learning path.
    if (!id && createAttempted) {
      const listed = await api.get('/learning/api/knowledge-learning-paths');
      expect(listed.status()).toBe(200);
      const matches = (await listed.json()).data.filter((path: { title: string }) => path.title === fixtureTitle);
      expect(matches.length).toBeLessThanOrEqual(1);
      id = matches[0]?.id ?? '';
    }
    if (id) {
      const current = await api.get(`/learning/api/knowledge-learning-paths/${id}`);
      expect(current.status()).toBe(200);
      const path = (await current.json()).data;
      if (path.status === 'ACTIVE') {
        const archived = await api.post(`/learning/api/knowledge-learning-paths/${id}/archive`, { data: { expectedRevision: path.revision } });
        expect(archived.status()).toBe(200);
      }
    }
    await api.dispose();
  }
});
