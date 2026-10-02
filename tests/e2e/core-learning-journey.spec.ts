import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const password = process.env.E2E_PASSWORD || '12345678';
const studentEmail = process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test';
const instructorEmail = process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test';
const adminEmail = process.env.E2E_ADMIN_EMAIL || 'admin@nexedu.test';
const gatewayUrl = process.env.E2E_GATEWAY_URL || 'http://localhost:8000';
const foundationPrefix = 'nexedu-demo';

async function login(page: Page, email: string, destination: RegExp) {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL(destination, { timeout: 60_000 });
}

async function accessToken(page: Page) {
  const webOrigin = new URL(page.url()).origin;
  return (await page.context().cookies(webOrigin)).find((cookie) => cookie.name === 'accessToken')?.value;
}

async function gatewayRequest(page: Page, method: string, path: string, data?: unknown) {
  const token = await accessToken(page);
  expect(token).toBeTruthy();
  const trace = `core-learning-browser-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const response = await page.request.fetch(`${gatewayUrl}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'x-trace-id': trace, 'x-idempotency-key': `core-learning-${trace}` },
    data,
  });
  const body = await response.json();
  expect(body).toEqual(expect.objectContaining({ success: true, code: expect.any(Number), data: expect.anything(), trace_id: expect.any(String) }));
  return body as { data: any; trace_id: string };
}

test.describe.configure({ mode: 'serial', timeout: 60_000 });

test.describe('Core learning browser and Kong evidence', () => {
  test('runs the goal-to-next-action journey through Kong', async ({ page, context }) => {
    await login(page, studentEmail, /\/dashboard/);

    const framework = await gatewayRequest(page, 'GET', '/course/api/skill-frameworks/current');
    expect(framework.data.version).toBe(1);
    expect(framework.data.skills).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: `${foundationPrefix}.command-safety` }),
      expect.objectContaining({ key: `${foundationPrefix}.distributed-workflow` }),
    ]));

    const paths = await gatewayRequest(page, 'GET', '/course/api/learning-path-versions?goalId=FOUNDATION&topicKey=web-foundations');
    const path = paths.data[0];
    expect(path.frameworkVersion).toBe(1);
    expect(path.items.every((item: { courseVersionId: string | null; courseVersion: { status: string } | null }) => item.courseVersionId && item.courseVersion?.status === 'PUBLISHED')).toBe(true);

    const goal = await gatewayRequest(page, 'POST', '/learning/api/goal-plans', {
      goalId: 'FOUNDATION',
      timeframe: 'ONE_MONTH',
      experience: 'BEGINNER',
      topicKey: 'web-foundations',
      targetOutcome: 'Explain a retry-safe command with reviewable evidence.',
      weeklyBudgetMinutes: 120,
      implementationIntention: { obstacle: 'Limited evening time', action: 'Study for 25 minutes before work' },
      packVersionId: `${foundationPrefix}-foundation-pack-v1`,
    });
    expect(goal.data.goalId).toBe('FOUNDATION');
    expect(goal.data.policyVersion).toBe('evidence-weighted-v1');

    const gaps = await gatewayRequest(page, 'POST', '/learning/api/skill-gaps/project', {
      goalPlanId: goal.data.id,
      targets: [
        { skillKey: `${foundationPrefix}.command-safety`, requiredLevel: 2 },
        { skillKey: `${foundationPrefix}.distributed-workflow`, requiredLevel: 3 },
      ],
      selfReports: [
        { skillKey: `${foundationPrefix}.command-safety`, observedLevel: 0 },
        { skillKey: `${foundationPrefix}.distributed-workflow`, observedLevel: 0 },
      ],
    });
    expect(gaps.data.projections).toEqual(expect.arrayContaining([
      expect.objectContaining({ skillKey: `${foundationPrefix}.command-safety`, confidence: expect.stringMatching(/LOW|MEDIUM|HIGH/), evidenceRefs: expect.any(Array) }),
      expect.objectContaining({ skillKey: `${foundationPrefix}.distributed-workflow`, gapStatus: 'GAP', confidence: 'LOW' }),
    ]));

    const learnerPath = await gatewayRequest(page, 'POST', '/learning/api/learner-paths', { pathVersionId: path.id });
    expect(learnerPath.data.projection.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ eligibility: 'ELIGIBLE' }),
      expect.objectContaining({ eligibility: 'BLOCKED', blockedReason: 'NOT_ENTITLED' }),
    ]));

    const tasks = await gatewayRequest(page, 'GET', '/learning/api/practical-tasks?goalId=FOUNDATION');
    const task = tasks.data.find((item: { id: string }) => item.id === `${foundationPrefix}-practical-task`);
    expect(task).toBeTruthy();
    const submission = await gatewayRequest(page, 'POST', `/learning/api/practical-tasks/${encodeURIComponent(task.id)}/submissions`, {
      textContent: `Browser evidence ${Date.now()}: one stable idempotency key is used at the command boundary and the retry result is recorded.`,
    });
    expect(submission.data.status).toBe('SUBMITTED');

    await context.clearCookies();
    await login(page, instructorEmail, /\/instructor/);
    const queue = await gatewayRequest(page, 'GET', '/learning/api/instructor/practical-reviews/queue?limit=25');
    const queued = queue.data.find((item: { userId: string; taskId: string }) => item.userId === 'nexedu-demo-student-free' && item.taskId === task.id);
    expect(queued).toBeTruthy();
    const reviewed = await gatewayRequest(page, 'POST', `/learning/api/practical-submissions/${queued.id}/review`, {
      score: 85,
      reviewNotes: 'Stable retry key and evidence boundary are explicit.',
      rubricResult: { idempotency: { score: 85, note: 'Stable retry key is explicit.' } },
    });
    expect(reviewed.data.status).toBe('APPROVED');

    await context.clearCookies();
    await login(page, studentEmail, /\/dashboard/);
    const mastery = await gatewayRequest(page, 'GET', '/learning/api/mastery');
    expect(mastery.data.evidence).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceType: 'PRACTICAL_TASK', skillKey: `${foundationPrefix}.command-safety`, score: 85, verifiedAt: null }),
    ]));

    const reviewSourceId = `${foundationPrefix}-e2e-retrieval-${Date.now()}`;
    const createdReviewItem = await gatewayRequest(page, 'POST', '/learning/api/spaced-review/items', {
      skillKey: `${foundationPrefix}.command-safety`,
      prompt: 'What makes a command safe to retry?',
      expectedAnswer: 'An idempotency key',
      sourceType: 'PRACTICAL_TASK',
      sourceId: reviewSourceId,
    });
    expect(createdReviewItem.data.expectedAnswer).toBeUndefined();
    const retrieval = await gatewayRequest(page, 'GET', '/learning/api/spaced-review/queue?limit=5');
    const reviewItem = retrieval.data.find((item: { sourceId: string }) => item.sourceId === reviewSourceId);
    expect(reviewItem).toBeTruthy();
    expect(reviewItem.expectedAnswer).toBeUndefined();
    const review = await gatewayRequest(page, 'POST', `/learning/api/spaced-review/${reviewItem.id}/review`, { response: 'An idempotency key' });
    expect(review.data.item.expectedAnswer).toBeUndefined();
    expect(review.data.grading).toMatchObject({ isCorrect: true, serverGraded: true, attemptType: 'TRAINING' });

    const journey = await gatewayRequest(page, 'GET', '/learning/api/learning-journey/current');
    const recommendation = await gatewayRequest(page, 'GET', '/learning/api/recommendations/next');
    expect(recommendation.data.action).toBe(journey.data.nextAction.action);
    expect(recommendation.data.targetId).toBe(journey.data.nextAction.targetId);
    expect(recommendation.data.policyVersion).toBe(journey.data.actionPolicyVersion);

    await context.clearCookies();
    await login(page, adminEmail, /\/admin/);
    const supportMetrics = await gatewayRequest(page, 'GET', '/auth/admin/support/metrics?enrollmentDenominator=2');
    expect(supportMetrics.data.ratePer100Enrollments).toEqual(expect.objectContaining({ status: 'AVAILABLE', denominator: 2 }));
  });

  test('renders role-complete Student, Instructor and Admin surfaces', async ({ page, context }) => {
    await login(page, studentEmail, /\/dashboard/);
    await expect(page.getByRole('heading', { name: /NexEdu Learner/ })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Retry-Safe Backend Foundations', { exact: true })).toBeVisible({ timeout: 15_000 });

    await context.clearCookies();
    await login(page, instructorEmail, /\/instructor/);
    await page.goto('/instructor/reviews');
    await expect(page.getByRole('heading', { name: 'Practical review' })).toBeVisible();
    await expect(page.getByText('Practical review queue')).toBeVisible();

    await context.clearCookies();
    await login(page, adminEmail, /\/admin/);
    await page.goto('/admin/learning-foundation');
    await expect(page.getByRole('heading', { name: 'Learning foundation' })).toBeVisible();
    await expect(page.getByText('Published skill framework')).toBeVisible();
    await expect(page.getByText('Reliable Workflow Foundations')).toBeVisible({ timeout: 15_000 });
  });

  test('supports keyboard traversal, 200% visual zoom and an accessibility tree smoke @a11y-manual', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(error.message));

    await login(page, studentEmail, /\/dashboard/);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /NexEdu Learner/ })).toBeVisible({ timeout: 15_000 });

    const focusedElements: Array<{ tag: string; visible: boolean }> = [];
    for (let index = 0; index < 12; index += 1) {
      await page.keyboard.press('Tab');
      const focused = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return { tag: element.tagName, visible: rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' };
      });
      if (focused) focusedElements.push(focused);
    }
    expect(focusedElements.some((element) => ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(element.tag))).toBe(true);
    expect(focusedElements.every((element) => element.visible)).toBe(true);

    const client = await page.context().newCDPSession(page);
    const accessibilityTree = await client.send('Accessibility.getFullAXTree');
    const roles = new Set((accessibilityTree.nodes ?? []).map((node: { role?: { value?: string } }) => node.role?.value));
    expect(roles.has('button')).toBe(true);
    expect(roles.has('link')).toBe(true);

    await page.setViewportSize({ width: 640, height: 900 });
    await client.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
    await expect(page.getByRole('heading', { name: /NexEdu Learner/ })).toBeVisible();
    const layout = await page.evaluate(() => ({ viewportWidth: window.innerWidth, documentWidth: document.documentElement.scrollWidth }));
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth * 2 + 16);
    await client.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
    expect(consoleErrors).toEqual([]);
  });

  for (const [label, email, destination, route, heading] of [
      ['Student dashboard', studentEmail, /\/dashboard/, '/dashboard', 'NexEdu Learner'],
    ['Instructor review queue', instructorEmail, /\/instructor/, '/instructor/reviews', 'Practical review'],
    ['Admin learning foundation', adminEmail, /\/admin/, '/admin/learning-foundation', 'Learning foundation'],
  ] as const) {
    test(`${label} has no axe violations @a11y`, async ({ page }) => {
      await login(page, email, destination);
      await page.goto(route);
      const surfaceHeading = label === 'Student dashboard'
        ? page.getByRole('heading', { name: /NexEdu Learner/ })
        : page.getByText(heading, { exact: true }).first();
      await expect(surfaceHeading).toBeVisible({ timeout: 15_000 });
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
