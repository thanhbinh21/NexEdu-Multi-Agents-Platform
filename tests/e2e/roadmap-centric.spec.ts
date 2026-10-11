import { test, expect } from '@playwright/test';
test('Guest reads direct skill core and resources on mobile and desktop',async({page})=>{
 await page.goto('/roadmaps/sql');await expect(page.getByRole('heading',{name:'SQL',exact:true})).toBeVisible();
 await page.getByRole('link',{name:'SQL',exact:true}).first().click();await page.getByRole('link',{name:'Mở trang đầy đủ',exact:true}).click();await expect(page.getByRole('heading',{name:'Nội dung cốt lõi',exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Tài nguyên miễn phí',exact:true})).toBeVisible();
 await expect(page.locator('a[target="_blank"]').first()).toHaveAttribute('href',/^https:\/\//);
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('link',{name:'Quay lại roadmap',exact:true}).click();await page.waitForURL('**/roadmaps/sql#roadmap-item-sql');await expect(page.getByRole('heading',{name:'SQL',exact:true})).toBeVisible();await page.goBack();await page.waitForURL('**/roadmaps/sql/items/sql');await expect(page.getByRole('heading',{name:'Nội dung cốt lõi',exact:true})).toBeVisible();
});
test('Learner saves stable shared status and restores development progress',async({page})=>{
 test.setTimeout(90000);await page.goto('/login?returnTo=%2Froadmaps%2Fjava%2Fitems%2Fjava-fundamentals');await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_STUDENT_FREE_EMAIL!);await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForURL('**/roadmaps/java/items/java-fundamentals');
 const token=(await page.context().cookies()).find(c=>c.name==='accessToken')?.value;const headers={Authorization:`Bearer ${token}`};
 const endpoint='http://localhost:8000/learning/api/roadmap-progress/roadmap.java';const before=(await(await page.request.get(endpoint,{headers})).json()).data;
 try{await page.getByRole('combobox',{name:'Tiến độ học',exact:true}).selectOption('LEARNING');await page.getByRole('button',{name:'Lưu tiến độ',exact:true}).click();await expect(page.getByRole('status',{name:'Tiến độ Item'})).toContainText('Đã lưu tiến độ');await page.reload();await expect(page.getByRole('combobox',{name:'Tiến độ học',exact:true})).toHaveValue('LEARNING');await page.goto('/roadmaps/backend?view=sections');await expect(page.getByText('Nền tảng Java · Đang học',{exact:true})).toBeVisible();}
 finally{const current=(await(await page.request.get(endpoint,{headers})).json()).data;const restored=await page.request.put(endpoint,{headers,data:{expectedRevision:current.revision,itemId:'java-fundamentals',status:before.statuses['java-fundamentals'],cursorItemId:before.cursorItemId,choices:before.choices}});expect(restored.ok()).toBe(true);}
});
test('Admin form retains invalid and failed edits and compares stale CAS',async({page})=>{
 test.setTimeout(120000);await page.goto('/login?returnTo=%2Fadmin%2Froadmaps');await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_ADMIN_EMAIL!);await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForURL('**/admin/roadmaps');
 await expect(page.getByRole('heading',{name:'Editorial draft',exact:true})).toBeVisible();
 const title=page.getByRole('textbox',{name:'Title',exact:true}).first();const original=await title.inputValue();
 await title.fill('');await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();await expect(page.getByRole('status',{name:'Editorial status'})).toContainText('Chưa lưu');await expect(title).toHaveValue('');
 await title.fill(original+' development unsaved');
 await page.route('**/admin/roadmaps',route=>route.request().method()==='POST'?route.abort():route.continue(),{times:1});await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();await expect(page.getByRole('status',{name:'Editorial status'})).toContainText('giữ');await expect(title).toHaveValue(original+' development unsaved');
 const token=(await page.context().cookies()).find(c=>c.name==='accessToken')?.value;
 const headers={Authorization:`Bearer ${token}`};const endpoint='http://localhost:8000/course/api/admin/roadmaps';
 const current=(await(await page.request.get(endpoint+'/state',{headers})).json()).data;
 expect((await page.request.put(endpoint+'/draft',{headers,data:{dataset:current.dataset,expectedRevision:current.revision}})).ok()).toBe(true);
 await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();await expect(page.getByRole('region',{name:'Xung đột bản nháp'})).toBeVisible();await expect(title).toHaveValue(original+' development unsaved');
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Dùng bản hiện tại',exact:true}).click();await expect(title).toHaveValue(original);await expect(page.getByRole('button',{name:'Lưu bản nháp',exact:true})).toBeDisabled();
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('button',{name:/Items & core content/}).click();
 await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement?.tagName)).not.toBe('BODY');
});
