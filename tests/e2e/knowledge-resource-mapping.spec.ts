import { test, expect, type Page } from '@playwright/test';

const gateway=process.env.E2E_GATEWAY_URL||'http://localhost:8000';
const contextText='Technical browser supplementary SQL mapping; development acceptance only.';
const courseId='2db6df2d-0cfb-5c71-9e14-5f42747508fa';
async function login(page:Page,email:string,destination:string){
  await page.goto(`/login?returnTo=${encodeURIComponent(destination)}`);
  await page.getByLabel('Email',{exact:true}).fill(email);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.waitForURL(url=>url.pathname!== '/login');
  await page.goto(destination);
}
async function creatorRequest(page:Page,path:string,method='GET',data?:unknown){
  const token=(await page.context().cookies()).find(cookie=>cookie.name==='accessToken')?.value;
  expect(token).toBeTruthy();
  return page.request.fetch(`${gateway}${path}`,{method,headers:{Authorization:`Bearer ${token}`},...(data===undefined?{}:{data})});
}

test('Creator maps one Course to Unit and Module, Admin approves, Guest discovers, Creator retracts',async({page,browser})=>{
  test.setTimeout(180_000);
  const adminContext=await browser.newContext({baseURL:process.env.E2E_BASE_URL||'http://localhost:3000'});
  const guestContext=await browser.newContext({baseURL:process.env.E2E_BASE_URL||'http://localhost:3000'});
  try{
    await login(page,process.env.E2E_INSTRUCTOR_EMAIL!,'/instructor/knowledge-mappings');
    await expect(page.getByRole('heading',{name:'Liên kết tài nguyên với kiến thức'})).toBeVisible();
    await page.getByLabel('Khóa học Creator',{exact:true}).selectOption(courseId);
    const source=page.getByLabel('Nguồn Creator',{exact:true});
    await expect(source).toBeEnabled();
    await expect.poll(()=>source.locator('option').count()).toBeGreaterThan(1);
    const courseSource=await source.locator('option').filter({hasText:/^Khóa học ·/}).first().getAttribute('value');
    expect(courseSource).toBeTruthy();
    const existing=await creatorRequest(page,'/course/api/creator/knowledge/mappings');
    expect(existing.status()).toBe(200);
    const previous=(await existing.json()).data.filter((row:{courseId:string,context:string})=>row.courseId===courseId&&row.context===contextText);
    if(previous.length){
      for(const target of ['SQL','Relational Data Foundations']){
        const row=page.locator('article').filter({hasText:contextText}).filter({has:page.getByRole('heading',{name:new RegExp(`→ ${target}$`)})});
        await row.getByRole('button',{name:/Đề xuất lại|Sửa đề xuất/}).click();
        await page.getByRole('button',{name:'Cập nhật đề xuất',exact:true}).click();
        await expect(page.getByText('Đã cập nhật đề xuất. Đề xuất quay lại trạng thái chờ duyệt.',{exact:true})).toBeVisible();
        await expect(page.getByRole('button',{name:'Tải lại',exact:true})).toBeEnabled();
      }
    }else{
      await source.selectOption(courseSource!);
      await page.getByLabel('Knowledge Module hoặc Unit',{exact:true}).selectOption(['unit.sql','module.relational-data']);
      await page.getByLabel('Ngữ cảnh liên kết',{exact:true}).fill(contextText);
      await page.getByRole('button',{name:'Gửi review',exact:true}).click();
      await expect(page.getByText('Đã gửi đề xuất liên kết để NexEdu review.',{exact:true})).toBeVisible();
    }
    const admin=await adminContext.newPage();
    await login(admin,process.env.E2E_ADMIN_EMAIL!,'/admin/knowledge/mappings');
    await expect(admin.getByRole('heading',{name:'Duyệt Creator Content Mapping'})).toBeVisible();
    for(let index=0;index<2;index++){
      const row=admin.locator('article').filter({hasText:contextText}).first();
      await row.getByRole('button',{name:'Duyệt mapping',exact:true}).click();
      await expect(admin.getByText('Đã duyệt mapping. Chỉ metadata nguồn đã kiểm duyệt được công khai.',{exact:true})).toBeVisible();
      await expect(admin.getByRole('button',{name:'Tải lại',exact:true})).toBeEnabled();
    }
    const guest=await guestContext.newPage();
    await guest.goto('/knowledge/unit.sql');
    await expect(guest.getByText(contextText,{exact:true})).toBeVisible();
    const courseLink=guest.locator('li').filter({hasText:contextText}).getByRole('link');
    await expect(courseLink).toBeVisible();
    const linkedUrl=new URL((await courseLink.getAttribute('href'))!,'http://localhost:3000');
    const reviewed=await creatorRequest(page,'/course/api/creator/knowledge/mappings');
    expect(reviewed.status()).toBe(200);
    const sqlMapping=(await reviewed.json()).data.find((row:{targetNodeId:string,context:string})=>row.targetNodeId==='unit.sql'&&row.context===contextText);
    expect(linkedUrl.pathname).toBe('/courses/nexedu-postgresql-querying');
    expect(linkedUrl.searchParams.get('resourceVersionId')).toBe(sqlMapping.source.courseVersionId);
    expect(linkedUrl.searchParams.get('returnTo')).toBe('/knowledge/unit.sql');
    await expect(guest.locator('li').filter({hasText:contextText}).getByText('Cần đăng ký',{exact:true})).toBeVisible();
    await expect(guest.getByRole('heading',{name:'Kiến thức trọng tâm',exact:true})).toBeVisible();
    await expect(guest.getByRole('heading',{name:'Câu hỏi ôn tập',exact:true})).toBeVisible();
    await page.reload();
    await page.getByLabel('Khóa học Creator',{exact:true}).selectOption(courseId);
    for(let index=0;index<2;index++){
      const row=page.locator('article').filter({hasText:contextText}).filter({has:page.getByRole('button',{name:'Rút đề xuất',exact:true})}).first();
      await row.getByRole('button',{name:'Rút đề xuất',exact:true}).click();
      await expect(page.getByText('Đã rút đề xuất.',{exact:true})).toBeVisible();
      await expect(page.getByRole('button',{name:'Tải lại',exact:true})).toBeEnabled();
    }
    await guest.reload();
    await expect(guest.getByText(contextText,{exact:true})).toHaveCount(0);
    await expect(guest.getByRole('heading',{name:'Kiến thức trọng tâm',exact:true})).toBeVisible();
    await expect(guest.getByRole('heading',{name:'Câu hỏi ôn tập',exact:true})).toBeVisible();
  }finally{
    // Only task-owned mapping rows are withdrawn; immutable Course and history stay intact.
    const response=await creatorRequest(page,'/course/api/creator/knowledge/mappings');
    if(response.ok())for(const row of (await response.json()).data.filter((row:{context:string,status:string})=>row.context===contextText&&row.status!=='WITHDRAWN')){
      const withdrawn=await creatorRequest(page,`/course/api/creator/knowledge/mappings/${row.id}/withdraw`,'POST',{expectedRevision:row.revision});
      expect(withdrawn.status()).toBe(200);
    }
    await adminContext.close();await guestContext.close();
  }
});

test('Creator recovers a failed source lookup without treating it as an empty Course',async({page})=>{
  test.setTimeout(90_000);
  let failed=false;
  await page.route('**/instructor/knowledge-mappings**',async route=>{
    if(!failed&&route.request().method()==='POST'&&route.request().postData()?.includes(courseId)){
      failed=true;
      await route.abort('failed');
    }else await route.continue();
  });
  await login(page,process.env.E2E_INSTRUCTOR_EMAIL!,'/instructor/knowledge-mappings');
  await page.getByLabel('Khóa học Creator',{exact:true}).selectOption(courseId);
  const retry=page.getByRole('button',{name:'Thử tải lại',exact:true});
  await expect(retry).toBeVisible({timeout:30_000});
  expect(failed).toBe(true);
  await expect(page.getByText('Course version này chưa có nguồn có thể liên kết.',{exact:true})).toHaveCount(0);
  await retry.click();
  await expect(page.getByLabel('Nguồn Creator',{exact:true})).toBeEnabled({timeout:30_000});
  await expect(retry).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});
