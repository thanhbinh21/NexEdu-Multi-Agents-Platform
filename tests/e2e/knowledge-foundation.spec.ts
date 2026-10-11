import { test, expect } from '@playwright/test';

test('Guest browses canonical SQL, references and free answered self-review',async({page})=>{
  test.setTimeout(90_000);
  await page.goto('/knowledge?kind=UNIT&q=SQL');
  await expect(page.getByRole('heading',{name:'Khám phá nền tảng kiến thức'})).toBeVisible();
  await page.locator('a[href="/knowledge/unit.sql"]').click();
  await expect(page.getByRole('heading',{name:'SQL',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Kiến thức trọng tâm'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Nguồn tham khảo'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Học thêm để hiểu rõ',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'SQLBolt: SELECT queries 101'})).toHaveAttribute('href','https://sqlbolt.com/lesson/select_queries_introduction');
  await expect(page.getByText('Tiếng Anh',{exact:true}).first()).toBeVisible();
  await page.getByRole('radio',{name:'COUNT(*) counts rows; COUNT(column) skips NULL values.',exact:true}).check();
  await page.getByRole('button',{name:'Kiểm tra',exact:true}).click();
  await expect(page.getByText('Chính xác.',{exact:true})).toBeVisible();
  await page.getByText('Đáp án và giải thích',{exact:true}).first().click();
  await expect(page.locator('details[open] p').first()).toContainText('The unmatched columns are NULL, the predicate becomes unknown/false for filtering, and WHERE keeps only true rows.');
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
});

test('Guest sees a reviewed Python video before lookup, with direct chapter timestamps',async({page})=>{
  await page.goto('/knowledge/unit.python-fundamentals');
  await expect(page.getByRole('heading',{name:'Python Fundamentals',exact:true})).toBeVisible();
  const references=page.getByRole('region',{name:'Nguồn tham khảo'});
  const video=references.getByRole('link',{name:'CS50P Lecture 0: Functions, Variables'});
  await expect(video).toHaveAttribute('href','https://www.youtube.com/watch?v=JP7ITIXGpHk&t=28s');
  await expect(references.locator('ol > li').first().getByRole('link')).toHaveText('CS50P Lecture 0: Functions, Variables');
  await expect(references.getByText('Bắt đầu 0:28 · đến 1:45:37',{exact:true})).toBeVisible();
  await expect(references.getByText('Video',{exact:true})).toBeVisible();
  await expect(references.getByText(/Phần nên học:.*14:47 return values/)).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('Guest can distinguish language alternatives, optional React and Node.js prerequisites',async({page})=>{
  const relationships=page.getByRole('region',{name:'Nội dung liên quan và điều kiện học'});

  await page.goto('/knowledge/module.language-foundations');
  await expect(relationships.getByText('Nhóm lựa chọn 1 · chọn một · bắt buộc',{exact:true})).toHaveCount(5);

  await page.goto('/knowledge/module.web-platform');
  const react=relationships.getByRole('link',{name:/React Fundamentals/});
  await expect(react).toContainText('Tùy chọn');

  await page.goto('/knowledge/unit.nodejs-backend-fundamentals');
  const typescript=relationships.getByRole('link',{name:/TypeScript Fundamentals/});
  await expect(typescript).toContainText('Kiến thức cần học trước');
  await expect(typescript).toContainText('Cần học trước · cùng các điều kiện bắt buộc khác');
});

test('Admin can open persisted canonical registry and structured Unit editor',async({page})=>{
  await page.goto('/login?returnTo=%2Fadmin%2Fknowledge');
  await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.waitForURL(url=>url.pathname.startsWith('/admin'));
  await page.goto('/admin/knowledge');
  await expect(page.getByRole('heading',{name:'Quản lý tri thức chuẩn'})).toBeVisible();
  await page.getByRole('button',{name:/SQL.*Knowledge Unit.*unit.sql/}).click();
  await expect(page.getByLabel('Tên kiến thức',{exact:true})).toHaveValue('SQL');
  await expect(page.getByLabel('Phạm vi học phần',{exact:true})).toHaveValue(/foundational/);
  await expect(page.getByRole('heading',{name:/^Câu hỏi ôn tập/})).toBeVisible();
  await expect(page.getByRole('heading',{name:/Tài liệu giúp hiểu Unit/})).toBeVisible();
  await expect(page.getByLabel('Nguồn học 1',{exact:true})).toHaveValue('src.learn.sqlbolt-select');
  await expect(page.getByText('Quan hệ giữa node',{exact:true})).toBeVisible();
  await page.getByText('JSON nâng cao (tùy chọn)',{exact:true}).click();
  await page.getByLabel('JSON nâng cao',{exact:true}).fill('null');
  await expect(page.getByRole('alert').filter({hasText:/JSON/})).toBeVisible();
  await expect(page.getByLabel('Tên kiến thức',{exact:true})).toHaveValue('SQL');
  await page.getByLabel('Tên kiến thức',{exact:true}).fill('SQL');
  await expect(page.getByLabel('Phạm vi học phần',{exact:true})).toHaveValue(/foundational/);
  await page.getByLabel('Node đích',{exact:true}).selectOption('unit.sql');
  const sourceOptions=await page.getByLabel('Node nguồn',{exact:true}).locator('option').evaluateAll(options=>options.map(option=>(option as HTMLOptionElement).value).filter(Boolean));
  expect(sourceOptions.length).toBeGreaterThan(0);
  expect(sourceOptions.every(value=>value.startsWith('module.'))).toBe(true);
  await page.getByLabel('Node nguồn',{exact:true}).selectOption('module.relational-data');
  await expect(page.getByText('Nhánh tri thức chứa Unit đang chọn',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Nhóm điều kiện tiên quyết',{exact:true})).toBeDisabled();
  await page.getByLabel('Quan hệ',{exact:true}).selectOption('Requires');
  await expect(page.getByLabel('Node nguồn',{exact:true}).locator('option[value="unit.sql"]')).toHaveCount(0);
  await page.getByLabel('Node đích',{exact:true}).selectOption('');
  await page.getByLabel('Node nguồn',{exact:true}).selectOption('unit.sql');
  const prerequisiteTargets=await page.getByLabel('Node đích',{exact:true}).locator('option').evaluateAll(options=>options.map(option=>(option as HTMLOptionElement).value).filter(Boolean));
  expect(prerequisiteTargets.length).toBeGreaterThan(0);
  expect(prerequisiteTargets.every(value=>value.startsWith('unit.')&&value!=='unit.sql')).toBe(true);
  await expect(page.getByLabel('Nhóm lựa chọn',{exact:true})).toBeDisabled();
  await expect(page.getByLabel('Quan hệ tùy chọn',{exact:true})).toBeDisabled();
  await expect(page.getByLabel('Nhóm điều kiện tiên quyết',{exact:true})).toBeEnabled();
});

test('Admin creates and edits a structured draft, reloads it and archives the technical fixture',async({page})=>{
  test.setTimeout(90_000);
  await page.goto('/login?returnTo=%2Fadmin%2Fknowledge');
  await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.waitForURL(url=>url.pathname.startsWith('/admin'));
  await page.goto('/admin/knowledge');
  const id=`role.browser-${Date.now().toString(36)}`;
  let created=false;
  try{
    await page.getByLabel('ID',{exact:true}).fill(id);
    await page.getByLabel('Cấp',{exact:true}).selectOption('ROLE');
    await page.getByLabel('Tên kiến thức',{exact:true}).fill(`Technical browser ${id}`);
    await page.getByLabel('Mô tả ngắn',{exact:true}).fill('Development editorial fixture; no canonical publication claim.');
    await page.getByLabel('Lĩnh vực',{exact:true}).fill('development');
    await page.getByLabel('Lĩnh vực',{exact:true}).press('End');
    await page.getByLabel('Lĩnh vực',{exact:true}).press('Enter');
    await page.getByLabel('Lĩnh vực',{exact:true}).pressSequentially('editorial');
    await expect(page.getByLabel('Lĩnh vực',{exact:true})).toHaveValue('development\neditorial');
    await page.getByLabel('Năng lực',{exact:true}).fill('Verify structured draft persistence');
    await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();
    await expect(page.getByText('Đã tạo bản nháp kiến thức.',{exact:true})).toBeVisible({timeout:30_000});
    created=true;
    await expect(page.getByRole('button',{name:'Lưu bản nháp',exact:true})).toBeEnabled();
    await expect(page.getByLabel('Tên kiến thức',{exact:true})).toHaveValue(`Technical browser ${id}`);
    await page.getByLabel('Mô tả ngắn',{exact:true}).fill('Edited technical fixture with persisted structured metadata.');
    await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();
    await expect(page.getByText('Đã lưu bản nháp kiến thức.',{exact:true})).toBeVisible({timeout:30_000});
    await page.reload();
    await page.getByRole('button',{name:new RegExp(`Technical browser ${id}`)}).click();
    await expect(page.getByLabel('Mô tả ngắn',{exact:true})).toHaveValue('Edited technical fixture with persisted structured metadata.');
    await page.getByRole('button',{name:'Publish kiến thức',exact:true}).click();
    await expect(page.getByRole('alert').filter({hasText:/review/i})).toBeVisible();
    await expect(page.getByLabel('Mô tả ngắn',{exact:true})).toHaveValue('Edited technical fixture with persisted structured metadata.');
  }finally{
    if(created){
      await page.getByRole('button',{name:'Lưu trữ node',exact:true}).click();
      const archiveDialog=page.getByRole('dialog');
      await expect(archiveDialog).toBeVisible();
      await archiveDialog.getByLabel('Lý do lưu trữ',{exact:true}).fill('Archive bounded browser fixture after editor regression.');
      await archiveDialog.getByRole('button',{name:'Lưu trữ node',exact:true}).click();
      await expect(page.getByText('Đã lưu trữ node.',{exact:true})).toBeVisible({timeout:30_000});
    }else{
      // A request may commit before a slow UI refresh completes. Cleanup uses
      // the exact task fixture ID even when the browser assertion failed.
      const token=(await page.context().cookies()).find(cookie=>cookie.name==='accessToken')?.value;
      if(token){
        const gateway=process.env.E2E_GATEWAY_URL||'http://localhost:8000';
        const headers={Authorization:`Bearer ${token}`};
        const rows=await page.request.get(`${gateway}/course/api/admin/knowledge/nodes`,{headers});
        expect(rows.status()).toBe(200);
        if((await rows.json()).data.some((row:{id:string,status:string})=>row.id===id&&row.status!=='ARCHIVED')){
          const state=await page.request.get(`${gateway}/course/api/admin/knowledge/state`,{headers});
          expect(state.status()).toBe(200);
          const archived=await page.request.post(`${gateway}/course/api/admin/knowledge/nodes/${id}/archive`,{headers,data:{expectedGraphRevision:(await state.json()).data.revision,reason:'Bounded browser fixture cleanup after interrupted UI refresh.'}});
          expect(archived.status()).toBe(200);
        }
      }
    }
  }
});
