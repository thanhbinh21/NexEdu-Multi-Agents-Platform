import { expect, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator statements recover from network errors while payout and priced checkout remain disabled', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const s = await creatorScenario();
  const learnerContext = await browser.newContext();
  try {
    await s.signIn(page, s.creator.email, '/creator/studio/analytics');
    await expect(page.getByRole('heading', { name: 'Phân tích kênh', exact: true })).toBeVisible();
    await expect(page.getByText('Chưa có earning theo đơn hàng', { exact: true })).toBeVisible();
    expect(await s.ok(s.creator.token, '/payment/api/instructor/payout-capability')).toEqual({ enabled: false });
    await expect(page.getByText('Payout chưa được bật. Thu nhập vẫn được ghi nhận, nhưng hiện chưa thể rút.')).toBeVisible();
    const analyticsAction = '**/creator/studio/analytics';
    await page.route(analyticsAction, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
    await page.getByRole('button', { name: 'Làm mới số liệu', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Tải lại dữ liệu', exact: true })).toBeVisible();
    await page.unroute(analyticsAction);
    await page.getByRole('button', { name: 'Tải lại dữ liệu', exact: true }).click();
    await expect(page.getByText('Chưa có earning theo đơn hàng', { exact: true })).toBeVisible();
    await page.goto('/creator/studio/settings');
    await expect(page.getByText('Payout chưa khả dụng trong pilot', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gửi yêu cầu rút tiền', exact: true })).toHaveCount(0);
    expect((await s.call(s.creator.token, '/payment/api/instructor/payouts', 'POST', { amount: 50000 })).response.status()).toBe(503);

    const learner = await s.actor('LEARNER');
    expect((await s.call(learner.token, '/payment/api/instructor/earnings')).response.status()).toBe(403);
    const catalog = await s.ok(undefined, '/course/api/courses?minPrice=1&limit=1');
    expect(catalog.courses.length, 'normal development catalog must contain a priced resource').toBe(1);
    const paid = catalog.courses[0];
    const beforeOrders = await s.ok(learner.token, '/payment/api/orders/my');
    const learnerPage = await learnerContext.newPage();
    await s.signIn(learnerPage, learner.email, `/courses/${paid.slug}`);
    await learnerPage.getByRole('button', { name: /^Mua (khóa học|Skill)/ }).click();
    await expect(learnerPage.getByText(/Priced checkout is disabled in development|Thanh toán.*tắt/).first()).toBeVisible();
    expect(await s.ok(learner.token, '/payment/api/orders/my')).toEqual(beforeOrders);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await learnerContext.close();
    await s.cleanup();
  }
});
