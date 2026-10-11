# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: pre-m6-product-journey.spec.ts >> guest public navigation preserves topics and identifies development discussions
- Location: tests\e2e\pre-m6-product-journey.spec.ts:80:5

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('link', { name: 'Khám phá lộ trình học', exact: true })

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e2]:
    - banner [ref=e3]:
      - generic [ref=e4]:
        - link "Về trang chủ NEXT Edu" [ref=e5] [cursor=pointer]:
          - /url: /
          - generic [ref=e6]: NEXT Edu
        - button "Mở menu điều hướng" [ref=e8]
    - main [ref=e9]:
      - generic [ref=e10]:
        - generic [ref=e11]:
          - heading "Học theo lộ trình NEXT Edu" [level=1] [ref=e12]
          - paragraph [ref=e13]: Chọn chủ đề và lộ trình phù hợp với điều bạn muốn học. Kiến thức nền được cung cấp miễn phí; nội dung Creator là lựa chọn học sâu hơn, có thể miễn phí hoặc trả phí.
        - generic [ref=e14]:
          - link "Chọn lộ trình học" [ref=e15] [cursor=pointer]:
            - /url: /learning-packs
          - link "Khám phá nội dung Creator" [ref=e16] [cursor=pointer]:
            - /url: /courses
      - region [ref=e19]:
        - generic [ref=e20]:
          - generic [ref=e21]:
            - heading "Lộ trình học theo chủ đề" [level=2] [ref=e22]
            - paragraph [ref=e23]: Xem chủ đề, đối tượng phù hợp và phạm vi nội dung đã công bố trước khi chọn lộ trình.
          - link "Tìm nội dung" [ref=e24] [cursor=pointer]:
            - /url: /search
        - generic [ref=e25]:
          - generic [ref=e26]:
            - generic [ref=e27]:
              - generic [ref=e28]:
                - generic [ref=e29]: Backend
                - generic [ref=e30]: HTTP
                - generic [ref=e31]: SQL
              - generic [ref=e32]: "Backend: hợp đồng và độ tin cậy"
              - generic [ref=e33]: Subset về HTTP outcome, relational invariant, authorization và duplicate/unknown side effects. Java được dùng làm context hiện có; language-neutral curriculum đầy đủ vẫn cần author thêm.
            - generic [ref=e34]:
              - paragraph [ref=e35]: "Phù hợp với: Người đã làm endpoint và muốn reasoning rõ về quyền, retry, transaction và failure."
              - paragraph [ref=e36]: Nội dung khám phá, chưa xác nhận hỗ trợ cho toàn lộ trình (0/4 chủ đề kiến thức).
            - link "Xem lộ trình" [ref=e38] [cursor=pointer]:
              - /url: /learning-packs/backend-development?catalogVersion=1&returnTo=%2F
          - generic [ref=e39]:
            - generic [ref=e40]:
              - generic [ref=e41]:
                - generic [ref=e42]: SQL
                - generic [ref=e43]: PostgreSQL
                - generic [ref=e44]: Cơ sở dữ liệu quan hệ
              - generic [ref=e45]: Nền tảng Database và SQL
              - generic [ref=e46]: Có subset thật về relational constraints, join/cardinality và transaction boundary. Query plans, indexing, migration, backup và database operations sâu hơn còn planned.
            - generic [ref=e47]:
              - paragraph [ref=e48]: "Phù hợp với: Người biết CRUD và muốn thiết kế relational invariant, đọc join/query và transaction."
              - paragraph [ref=e49]: Nội dung khám phá, chưa xác nhận hỗ trợ cho toàn lộ trình (0/3 chủ đề kiến thức).
            - link "Xem lộ trình" [ref=e51] [cursor=pointer]:
              - /url: /learning-packs/database-sql-foundations?catalogVersion=1&returnTo=%2F
          - generic [ref=e52]:
            - generic [ref=e53]:
              - generic [ref=e54]: Git
              - generic [ref=e56]: Git và quy trình làm việc trong dự án
              - generic [ref=e57]: Subset có thể học về working tree, index, commit, branch và thao tác history an toàn. Team remote workflow, conflict lab và collaborative review rộng hơn vẫn chưa được claim.
            - generic [ref=e58]:
              - paragraph [ref=e59]: "Phù hợp với: Người biết code và muốn đọc thay đổi, lưu lịch sử và tránh thao tác phá hủy ngoài ý muốn."
              - paragraph [ref=e60]: Nội dung khám phá, chưa xác nhận hỗ trợ cho toàn lộ trình (0/1 chủ đề kiến thức).
            - link "Xem lộ trình" [ref=e62] [cursor=pointer]:
              - /url: /learning-packs/git-project-workflow?catalogVersion=1&returnTo=%2F
          - generic [ref=e63]:
            - generic [ref=e64]:
              - generic [ref=e65]:
                - generic [ref=e66]: HTTP
                - generic [ref=e67]: REST
                - generic [ref=e68]: Web API
              - generic [ref=e69]: Nền tảng HTTP và API
              - generic [ref=e70]: Exact O1–O4 v6 đã được nhóm thành một Knowledge Module với bốn Unit, quiz, giải thích và nguồn. Các bài URL/DNS/auth/pagination chuyên sâu ngoài contract này không được suy ra thành supported.
            - generic [ref=e71]:
              - paragraph [ref=e72]: "Phù hợp với: Người xây hoặc kiểm tra client/backend API và cần reasoning về status, state, timeout và retry."
              - paragraph [ref=e73]: NEXT Edu hỗ trợ trong phạm vi đã công bố (1/1 chủ đề kiến thức).
            - link "Xem lộ trình" [ref=e75] [cursor=pointer]:
              - /url: /learning-packs/http-api-fundamentals?catalogVersion=1&returnTo=%2F
          - generic [ref=e76]:
            - generic [ref=e77]:
              - generic [ref=e78]:
                - generic [ref=e79]: Luyện phỏng vấn
                - generic [ref=e80]: Java
                - generic [ref=e81]: Spring Boot
                - generic [ref=e82]: Spring MVC
              - generic [ref=e83]: Java Backend với Spring
              - generic [ref=e84]: Usable free core đi từ Java/HTTP/SQL tới Spring REST, validation, persistence, testing, security và deployment basics. Không cấp chứng nhận production readiness; Creator Course chỉ là lựa chọn học sâu hơn.
            - generic [ref=e85]:
              - paragraph [ref=e86]: "Phù hợp với: Java Backend"
              - paragraph [ref=e87]: Nội dung khám phá, chưa xác nhận hỗ trợ cho toàn lộ trình (0/9 chủ đề kiến thức).
            - link "Xem lộ trình" [ref=e89] [cursor=pointer]:
              - /url: /learning-packs/java-backend-with-spring?catalogVersion=2&mode=INTERVIEW&role=java-backend&returnTo=%2F
          - generic [ref=e90]:
            - generic [ref=e91]:
              - generic [ref=e92]:
                - generic [ref=e93]: Học và ôn
                - generic [ref=e94]: Java
              - generic [ref=e95]: Nền tảng Java
              - generic [ref=e96]: Free subset về Java types, object/equality, generics, exceptions và testing. Java Backend với Spring là path riêng; không claim interview readiness hoặc JVM expertise.
            - generic [ref=e97]:
              - paragraph [ref=e98]: "Phù hợp với: Người đã đọc code cơ bản và muốn học Java trước khi chuyên sâu backend."
              - paragraph [ref=e99]: Nội dung khám phá, chưa xác nhận hỗ trợ cho toàn lộ trình (0/4 chủ đề kiến thức).
            - link "Xem lộ trình" [ref=e101] [cursor=pointer]:
              - /url: /learning-packs/java-foundations?catalogVersion=2&mode=KNOWLEDGE&topic=java&returnTo=%2F
      - region [ref=e102]:
        - generic [ref=e103]:
          - generic [ref=e104]:
            - heading "Học kinh nghiệm thực tế từ Creator" [level=2] [ref=e105]
            - paragraph [ref=e106]: Nội dung theo chủ đề do Creator xuất bản; xem giá, tài liệu và điều kiện hỗ trợ cụ thể trên từng khóa học.
          - link "Xem tất cả nội dung" [ref=e107] [cursor=pointer]:
            - /url: /courses
        - generic [ref=e108]:
          - generic [ref=e109]:
            - generic [ref=e110]:
              - generic [ref=e111]:
                - generic [ref=e112]: Trả phí
                - generic [ref=e113]: Video
              - generic [ref=e114]: "Timeout HTTP: Bản thực hành nâng cao (Demo phát triển)"
              - generic [ref=e115]: Dữ liệu demo phát triển NEXT Edu. Course có giá để kiểm tra trạng thái entitlement; không tạo order, checkout hay payment.
            - generic [ref=e116]:
              - paragraph [ref=e117]:
                - generic [ref=e121]: "Creator: NexEdu Creator"
              - paragraph [ref=e122]:
                - generic [ref=e125]: "Theo Creator, nội dung phù hợp với: Backend developers validating retry behavior."
              - paragraph [ref=e126]:
                - generic [ref=e130]: "Tài liệu học: video."
              - paragraph [ref=e131]: Không có hỗ trợ trực tiếp đi kèm theo nội dung Creator này.
            - generic [ref=e132]:
              - paragraph [ref=e133]: 99.000 ₫
              - link "Xem nội dung" [ref=e134] [cursor=pointer]:
                - /url: /courses/timeout-http-bn-thc-hnh-nng-cao-demo-pht-trin?resourceVersionId=7026e1f6-5354-45ff-a71f-3b17ea88285a&returnTo=%2F
          - generic [ref=e135]:
            - generic [ref=e136]:
              - generic [ref=e137]:
                - generic [ref=e138]: Miễn phí
                - generic [ref=e139]: Video
              - generic [ref=e140]: "Timeout HTTP: Xác minh trước khi thử lại (Demo phát triển)"
              - generic [ref=e141]: Dữ liệu demo phát triển NEXT Edu. Technical scenario về timeout, kết quả chưa rõ và retry có kiểm soát; không phải human validation.
            - generic [ref=e142]:
              - paragraph [ref=e143]:
                - generic [ref=e147]: "Creator: NexEdu Creator"
              - paragraph [ref=e148]:
                - generic [ref=e151]: "Theo Creator, nội dung phù hợp với: Backend developers validating retry behavior."
              - paragraph [ref=e152]:
                - generic [ref=e156]: "Tài liệu học: video."
              - paragraph [ref=e157]: Không có hỗ trợ trực tiếp đi kèm theo nội dung Creator này.
            - generic [ref=e158]:
              - paragraph [ref=e159]: Miễn phí
              - link "Xem nội dung" [ref=e160] [cursor=pointer]:
                - /url: /courses/timeout-http-xc-minh-trc-khi-th-li-demo-pht-trin?resourceVersionId=fd943970-fa74-49f8-a08e-f37593c88a66&returnTo=%2F
          - generic [ref=e161]:
            - generic [ref=e162]:
              - generic [ref=e163]:
                - generic [ref=e164]: Trả phí
                - generic [ref=e165]: Bài đọc
              - generic [ref=e166]: Triển khai ứng dụng với Docker Compose
              - generic [ref=e167]: Dữ liệu demo phát triển NexEdu. Course paid-demo, content-first theo policy phiên bản; checkout development tắt nên không mua được.
            - generic [ref=e168]:
              - paragraph [ref=e169]:
                - generic [ref=e173]: "Creator: Vũ Huy"
              - paragraph [ref=e174]:
                - generic [ref=e177]: "Theo Creator, nội dung phù hợp với: Người học phát triển phần mềm đang xây nền tảng và muốn tự kiểm tra trade-off bằng ví dụ nhỏ."
              - paragraph [ref=e178]:
                - generic [ref=e182]: "Tài liệu học: bài đọc."
              - paragraph [ref=e183]: Không có cam kết hỗ trợ trực tiếp được công bố. Quyền Hỏi đáp của khóa học hiện hữu vẫn theo chính sách phiên bản và quyền truy cập.
            - generic [ref=e184]:
              - paragraph [ref=e185]: 29.000 ₫
              - link "Xem nội dung" [ref=e186] [cursor=pointer]:
                - /url: /courses/trin-khai-ng-dng-vi-docker-compose?resourceVersionId=76fd8e5e-c29d-44bb-894c-85a40aea0c47&returnTo=%2F
    - contentinfo [ref=e187]:
      - generic [ref=e188]:
        - generic [ref=e189]:
          - paragraph [ref=e191]: NEXT Edu
          - paragraph [ref=e192]: Học kiến thức nền miễn phí theo lộ trình của NEXT Edu. Nội dung Creator giúp bạn học sâu hơn; phạm vi và điều kiện hiển thị trên từng tài nguyên.
        - generic [ref=e193]:
          - paragraph [ref=e194]: Học tập
          - list [ref=e195]:
            - listitem [ref=e196]:
              - link "Giới thiệu" [ref=e197] [cursor=pointer]:
                - /url: /about
            - listitem [ref=e198]:
              - link "Lộ trình học" [ref=e199] [cursor=pointer]:
                - /url: /learning-packs
            - listitem [ref=e200]:
              - link "Nội dung Creator" [ref=e201] [cursor=pointer]:
                - /url: /courses
        - generic [ref=e202]:
          - paragraph [ref=e203]: Khám phá
          - list [ref=e204]:
            - listitem [ref=e205]:
              - link "Cộng đồng" [ref=e206] [cursor=pointer]:
                - /url: /community
            - listitem [ref=e207]:
              - link "Công nghệ" [ref=e208] [cursor=pointer]:
                - /url: /technology
            - listitem [ref=e209]:
              - link "Người sáng tạo" [ref=e210] [cursor=pointer]:
                - /url: /instructors
        - generic [ref=e211]:
          - paragraph [ref=e212]: Hỗ trợ
          - list [ref=e213]:
            - listitem [ref=e214]:
              - link "Trung tâm hỗ trợ" [ref=e215] [cursor=pointer]:
                - /url: /support
            - listitem [ref=e216]:
              - link "Trở thành Creator" [ref=e217] [cursor=pointer]:
                - /url: /creator/apply
            - listitem [ref=e218]:
              - link "Tuyển dụng" [ref=e219] [cursor=pointer]:
                - /url: /careers
            - listitem [ref=e220]:
              - link "Điều khoản sử dụng" [ref=e221] [cursor=pointer]:
                - /url: /terms
            - listitem [ref=e222]:
              - link "Chính sách bảo mật" [ref=e223] [cursor=pointer]:
                - /url: /privacy
      - generic [ref=e224]:
        - paragraph [ref=e225]: © 2026 NEXT Edu. Bảo lưu mọi quyền.
        - generic [ref=e226]:
          - link "Bảo mật" [ref=e227] [cursor=pointer]:
            - /url: /privacy
          - link "Điều khoản" [ref=e228] [cursor=pointer]:
            - /url: /terms
  - button "Open Next.js Dev Tools" [ref=e234] [cursor=pointer]
  - alert [ref=e238]
  - status "Thông báo"
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | import AxeBuilder from '@axe-core/playwright';
  3   | 
  4   | // Preserve historical data: these checks only read the reusable learner account.
  5   | // Authentication traces are disabled so credentials never enter artifacts.
  6   | test.use({ trace: 'off', video: 'off', screenshot: 'off' });
  7   | 
  8   | test('public Creator discovery hides technical actors and preserves accessible cards', async ({ page, request }) => {
  9   |   const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  10  |   const response = await request.get(`${gateway}/course/api/instructors`);
  11  |   expect(response.status()).toBe(200);
  12  |   const body = await response.json();
  13  |   expect(body.success).toBe(true);
  14  |   const names = body.data.items.map((item: { displayName: string }) => item.displayName);
  15  |   expect(names.some((name: string) => /M3 Matrix|P2 Course|M3 Journey Acceptance|Plan 2 Creator/.test(name))).toBe(false);
  16  |   await page.goto('/instructors');
  17  |   await expect(page.getByRole('contentinfo')).toBeAttached();
  18  |   const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  19  |   expect(scan.violations.filter(item => item.impact === 'critical' || item.impact === 'serious').map(item => item.id)).toEqual([]);
  20  | });
  21  | 
  22  | test('email authentication retains discovery intent and opens learner activity', async ({ page }) => {
  23  |   test.setTimeout(90_000);
  24  |   const intent = '/search?q=Java&kind=PATH&price=FREE';
  25  |   await page.goto(`/login?returnTo=${encodeURIComponent(intent)}`);
  26  |   await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  27  |   await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  28  |   await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  29  |   await page.waitForURL(url => url.pathname === '/search', { timeout: 60_000 });
  30  |   expect(new URL(page.url()).searchParams.get('kind')).toBe('PATH');
  31  |   expect(new URL(page.url()).searchParams.get('price')).toBe('FREE');
  32  |   const accessCookie = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken');
  33  |   expect(accessCookie).toBeDefined();
  34  |   const wrongRole = await page.request.post(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/course/api/admin/learning-path-catalog`, {
  35  |     headers: { Authorization: `Bearer ${accessCookie!.value}` },
  36  |     data: { key: 'pre-m6-learner-cannot-publish' },
  37  |   });
  38  |   expect(wrongRole.status()).toBe(403);
  39  |   expect(await wrongRole.json()).toMatchObject({ success: false, data: null });
  40  |   await page.reload();
  41  |   await expect(page.getByRole('heading', { name: 'Khám phá', exact: true })).toBeVisible();
  42  |   await page.goto('/dashboard/activity');
  43  |   await expect(page.getByRole('heading', { name: 'Tiến trình & hoạt động', exact: true })).toBeVisible();
  44  |   await expect(page.getByRole('heading', { name: 'Lịch sử mục tiêu', exact: true })).toBeVisible({ timeout: 30_000 });
  45  |   await expect(page.getByText('Hoạt động tự luyện không tự xác nhận thành thạo.', { exact: false })).toBeVisible();
  46  |   await page.goto('/dashboard/paths');
  47  |   await expect(page.getByRole('heading', { name: 'Lộ trình có nội dung trong mục tiêu đã lưu', exact: true })).toBeVisible();
  48  |   await expect(page.getByText('Phiên bản kiến thức đã lưu chưa nằm trong danh mục hiện tại; lịch sử được giữ nguyên.', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  49  |   // This retained learner is pinned to historical v5; today's catalog uses v6.
  50  |   // A matching topic or pack key must not silently substitute the newer version.
  51  |   await expect(page.locator('[data-goal-plan-id="5ee279f7-4981-4a95-852b-7f9586d9c086"] a')).toHaveCount(0);
  52  |   await page.goto('/search');
  53  |   await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  54  |   await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  55  |   await page.waitForURL(url => url.pathname === '/login', { timeout: 30_000 });
  56  |   await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  57  |   await page.goto('/dashboard/activity');
  58  |   await page.waitForURL(url => url.pathname === '/login', { timeout: 30_000 });
  59  | });
  60  | 
  61  | for (const width of [360, 390]) {
  62  |   test(`guest discovery is usable at ${width}px`, async ({ page }) => {
  63  |     await page.setViewportSize({ width, height: 844 });
  64  |     await page.goto('/search?q=Java&price=FREE');
  65  |     await expect(page.getByRole('heading', { name: 'Khám phá', exact: true })).toBeVisible();
  66  |     await expect(page.getByLabel('Giá khóa học')).toHaveValue('FREE');
  67  |     const dimensions = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, inputWidth: document.querySelector('#search-query')!.getBoundingClientRect().width }));
  68  |     expect(dimensions.overflow).toBe(false);
  69  |     expect(dimensions.inputWidth).toBeGreaterThan(250);
  70  |     await expect(page.getByRole('contentinfo')).toBeAttached();
  71  |     await page.getByRole('link', { name: 'Xóa bộ lọc', exact: true }).click();
  72  |     await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
  73  |     await page.goBack();
  74  |     await expect(page.getByLabel('Giá khóa học')).toHaveValue('FREE');
  75  |     await page.goForward();
  76  |     await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
  77  |   });
  78  | }
  79  | 
  80  | test('guest public navigation preserves topics and identifies development discussions', async ({ page }) => {
  81  |   await page.setViewportSize({ width: 390, height: 844 });
  82  |   await page.goto('/');
> 83  |   await page.getByRole('link', { name: 'Khám phá lộ trình học', exact: true }).click();
      |                                                                                ^ Error: locator.click: Test timeout of 30000ms exceeded.
  84  |   await expect(page.getByRole('contentinfo')).toBeAttached();
  85  |   await page.goto('/community?topic=REQUEST_RACE');
  86  |   await expect(page.getByRole('link', { name: 'Xử lý yêu cầu bất đồng bộ', exact: true })).toBeVisible();
  87  |   await expect(page.getByText('Dữ liệu demo phát triển', { exact: true }).first()).toBeVisible();
  88  |   await Promise.all([
  89  |     page.waitForURL(url => url.pathname === '/community' && url.searchParams.has('search') && url.searchParams.get('topic') === 'REQUEST_RACE'),
  90  |     page.getByRole('button', { name: 'Lọc', exact: true }).click(),
  91  |   ]);
  92  |   await page.getByRole('heading', { level: 2 }).first().getByRole('link').click();
  93  |   await expect(page.getByText('Dữ liệu demo phát triển; không phải xác nhận từ người học thật.')).toBeVisible();
  94  |   await page.getByRole('link', { name: 'Quay lại nhu cầu trước', exact: true }).click();
  95  |   await page.waitForURL(url => url.pathname === '/community');
  96  |   expect(new URL(page.url()).searchParams.get('topic')).toBe('REQUEST_RACE');
  97  |   await page.goto('/technology');
  98  |   await expect(page.getByRole('contentinfo')).toBeAttached();
  99  |   expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  100 |   await page.goto('/support');
  101 |   await expect(page.getByRole('heading', { name: 'Trung tâm trợ giúp NexEdu' })).toBeVisible();
  102 |   await expect(page.getByRole('button', { name: 'Gửi yêu cầu' })).toBeDisabled();
  103 |   await expect(page.getByRole('link', { name: 'đăng nhập', exact: true })).toHaveAttribute('href', /returnTo=/);
  104 | });
  105 | 
  106 | test('guest Foundation practice remains free and email login returns to the exact Unit context', async ({ page }) => {
  107 |   const unitId = 'f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a';
  108 |   const intent = `/learn/unit/${unitId}?returnTo=%2Flearning-packs`;
  109 |   await page.setViewportSize({ width: 360, height: 844 });
  110 |   await page.goto(intent);
  111 |   await expect(page.getByRole('heading', { name: 'Đọc ranh giới request và response', exact: true })).toBeVisible();
  112 |   await expect(page.getByRole('banner')).toBeAttached();
  113 |   await expect(page.getByRole('contentinfo')).toBeAttached();
  114 |   expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  115 |   await page.getByRole('radio').first().check();
  116 |   await page.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).click();
  117 |   await expect(page.getByText('Đáp án: A', { exact: true })).toBeVisible();
  118 |   await expect(page.getByRole('link', { name: 'MDN — Overview of HTTP', exact: true })).toHaveAttribute('href', /^https:\/\/developer.mozilla.org\//);
  119 |   await page.getByRole('link', { name: 'Đăng nhập để lưu lượt tự kiểm tra', exact: true }).click();
  120 |   await page.waitForURL(url => url.pathname === '/login');
  121 |   expect(new URL(page.url()).searchParams.get('returnTo')).toBe(intent);
  122 |   await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  123 |   await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  124 |   await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  125 |   await page.waitForURL(url => url.pathname === `/learn/unit/${unitId}`, { timeout: 60_000 });
  126 |   expect(new URL(page.url()).searchParams.get('returnTo')).toBe('/learning-packs');
  127 |   await page.reload();
  128 |   await expect(page.getByRole('heading', { name: 'Đọc ranh giới request và response', exact: true })).toBeVisible();
  129 | });
  130 | 
  131 | test('invalid bookmarked discovery facets recover to supported browse filters', async ({ page }) => {
  132 |   await page.goto('/search?level=INVALID&price=INVALID&availability=INVALID');
  133 |   await expect(page.getByRole('heading', { name: 'Khám phá', exact: true })).toBeVisible();
  134 |   await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
  135 |   await expect(page.getByText('Chưa thể tải kết quả khám phá', { exact: false })).toHaveCount(0);
  136 |   await expect(page.locator('main ul li').first()).toBeVisible();
  137 | });
  138 | 
  139 | test('two guest tabs keep independent Unit answers and unavailable Units offer recovery', async ({ context, page }) => {
  140 |   const unit = '/learn/unit/f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a?returnTo=%2Flearning-packs';
  141 |   const second = await context.newPage();
  142 |   await page.goto(unit);
  143 |   await second.goto(unit);
  144 |   await page.getByRole('radio').first().check();
  145 |   await second.getByRole('radio').nth(1).check();
  146 |   await expect(page.getByRole('radio').first()).toBeChecked();
  147 |   await expect(second.getByRole('radio').nth(1)).toBeChecked();
  148 |   await page.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).click();
  149 |   await second.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).click();
  150 |   await expect(page.getByText('Đúng: đây là response thành công với hình dạng body đã công bố.', { exact: true })).toBeVisible();
  151 |   await expect(second.getByText('Chưa đúng. Hãy so câu trả lời với lời giải bên dưới.', { exact: true })).toBeVisible();
  152 |   await second.goto('/learn/unit/pre-m6-missing-unit?returnTo=%2Flearning-packs');
  153 |   await expect(second.getByRole('button', { name: 'Thử lại phần này', exact: true })).toBeVisible();
  154 |   await expect(second.getByRole('contentinfo')).toBeAttached();
  155 |   await expect(second.getByRole('link', { name: 'Quay lại nội dung trước', exact: true })).toHaveAttribute('href', '/learning-packs');
  156 |   await second.close();
  157 | });
  158 | 
  159 | test('gateway enforces public version validation and prevents guest catalog authoring', async ({ request }) => {
  160 |   const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  161 |   const invalidVersion = await request.get(`${gateway}/course/api/public/learning-paths/java-foundations?version=0`);
  162 |   expect(invalidVersion.status()).toBe(400);
  163 |   expect(await invalidVersion.json()).toMatchObject({ success: false, data: null });
  164 |   const guestWrite = await request.post(`${gateway}/course/api/admin/learning-path-catalog`, { data: { key: 'pre-m6-guest-denied' } });
  165 |   expect([401, 403]).toContain(guestWrite.status());
  166 |   const invalidFilters = await request.get(`${gateway}/course/api/public/discovery/v2?price=INVALID`);
  167 |   expect(invalidFilters.status()).toBe(400);
  168 |   const browse = await request.get(`${gateway}/course/api/public/discovery/v2?limit=20`);
  169 |   expect(browse.status()).toBe(200);
  170 |   const body = await browse.json();
  171 |   expect(body).toMatchObject({ success: true, data: { sourceVersion: 'course-public-discovery.catalog.v2' } });
  172 |   expect(body.data.items.some((item: { id: string }) => item.id === 'CREATOR_MUTATION_OUTCOME_COMPANION')).toBe(false);
  173 | });
  174 | 
  175 | test('public learning and discovery surfaces support keyboard focus and accessibility', async ({ page }) => {
  176 |   test.setTimeout(120_000);
  177 |   await page.setViewportSize({ width: 768, height: 1024 });
  178 |   for (const route of ['/search', '/learn/unit/f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a', '/community', '/technology', '/support']) {
  179 |     await page.goto(route);
  180 |     await expect(page.getByRole('contentinfo')).toBeAttached();
  181 |     const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  182 |     expect(scan.violations.filter(item => item.impact === 'critical' || item.impact === 'serious').map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) })), route).toEqual([]);
  183 |     expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), route).toBe(false);
```