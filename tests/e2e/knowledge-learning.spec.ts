import { test, expect as baseExpect, type Page } from '@playwright/test';

const expect=baseExpect.configure({timeout:30_000});

const gateway=process.env.E2E_GATEWAY_URL||'http://localhost:8000';

test('Guest starts from a canonical Unit and retains its path entry through login', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/knowledge/unit.sql');
  await page.getByRole('link', { name: 'Tạo lộ trình từ đây', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/login');
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe('/dashboard/knowledge-paths?entryNodeId=unit.sql');
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/dashboard/knowledge-paths' && url.searchParams.get('entryNodeId') === 'unit.sql');
  await expect(page.getByLabel('Điểm bắt đầu', { exact: true })).toHaveValue('unit.sql');
});
async function login(page:Page){
  await page.goto('/login?returnTo=%2Fdashboard%2Fknowledge-paths');
  await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.waitForURL(url=>url.pathname.startsWith('/dashboard'));
  await page.goto('/dashboard/knowledge-paths');
}
async function api(page:Page,path:string,method='GET',data?:unknown){
  const token=(await page.context().cookies()).find(cookie=>cookie.name==='accessToken')?.value;
  expect(token).toBeTruthy();
  const response=await page.request.fetch(`${gateway}/learning/api/knowledge-learning-paths${path}`,{method,headers:{Authorization:`Bearer ${token}`},...(data===undefined?{}:{data})});
  expect(response.ok(),`Learning API ${method} ${path} returned HTTP ${response.status()}`).toBe(true);
  return {status:response.status(),body:await response.json()};
}
async function archive(page:Page,id:string){
  const current=await api(page,`/${id}`);
  if(current.status===200&&current.body.data.status==='ACTIVE')expect((await api(page,`/${id}/archive`,'POST',{expectedRevision:current.body.data.revision})).status).toBe(200);
}
async function addFromGraphComposer(page:Page,entryId:string){
  const composer=page.getByRole('region',{name:'Thêm Module hoặc Unit',exact:true});
  await composer.getByLabel('Chọn Module hoặc Unit',{exact:true}).selectOption(entryId);
  await composer.getByRole('button',{name:'Xem trước',exact:true}).click();
  await expect(composer.getByRole('button',{name:'Thêm Unit đã xem trước',exact:true})).toBeEnabled();
  await composer.getByRole('button',{name:'Thêm Unit đã xem trước',exact:true}).click();
}
async function removeFromGraphComposer(page:Page,moduleId:string){
  const composer=page.getByRole('region',{name:'Thêm Module hoặc Unit',exact:true});
  await composer.getByLabel('Chọn Module hoặc Unit',{exact:true}).selectOption(moduleId);
  await composer.getByRole('button',{name:'Xem trước',exact:true}).click();
  const removeButton=composer.getByRole('button',{name:/Bỏ \d+ Unit trong Module/});
  await expect(removeButton).toBeEnabled();
  await removeButton.click();
}
async function saveChanges(page:Page){
  await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
  const confirmation=page.getByRole('dialog');
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
}

test('Learner creates a roleless path, edits Units, resumes and persists answered review',async({page})=>{
  test.setTimeout(180_000);
  let id='';
  let sharedHistoryPathId='';
  try{
    await login(page);
    const title=`Technical custom knowledge ${Date.now()}`;
    await page.getByLabel('Tên lộ trình',{exact:true}).fill(title);
    await addFromGraphComposer(page,'unit.sql');
    await addFromGraphComposer(page,'module.api-contracts');
    const listComposer=page.getByRole('region',{name:'Thêm Module hoặc Unit',exact:true});
    await listComposer.getByLabel('Chọn Module hoặc Unit',{exact:true}).selectOption('unit.http-api-fundamentals');
    await listComposer.getByRole('button',{name:'Xem trước',exact:true}).click();
    await expect(listComposer.getByText('Sẽ thêm 0 Unit',{exact:true})).toBeVisible();
    await expect(listComposer.getByRole('button',{name:'Thêm Unit đã xem trước',exact:true})).toBeDisabled();
    await page.getByRole('button',{name:'Đưa HTTP API Fundamentals lên',exact:true}).click();
    await page.getByRole('button',{name:'Tạo lộ trình tùy chỉnh',exact:true}).click();
    await page.waitForURL(url=>/\/dashboard\/knowledge-paths\/[^/]+$/.test(url.pathname));
    id=new URL(page.url()).pathname.split('/').at(-1)!;
    await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();
    expect((await api(page,`/${id}`)).body.data.items.map((row:{nodeId:string})=>row.nodeId)).toEqual(['unit.http-api-fundamentals','unit.sql']);
    await page.getByRole('button',{name:'Đưa SQL lên',exact:true}).click();
    await saveChanges(page);
    await expect(page.getByRole('status').filter({hasText:/Đã lưu (lộ trình|thứ tự)/})).toBeVisible();
    await expect(page.getByRole('button',{name:'Đưa SQL xuống',exact:true})).toBeEnabled();
    await addFromGraphComposer(page,'module.testing-quality');
    await removeFromGraphComposer(page,'module.api-contracts');
    await addFromGraphComposer(page,'module.api-contracts');
    await page.getByRole('button',{name:'Bỏ HTTP API Fundamentals',exact:true}).click();
    await saveChanges(page);
    await expect(page.getByRole('status').filter({hasText:/Đã lưu (lộ trình|thứ tự)/})).toBeVisible();
    const detailComposer=page.getByRole('region',{name:'Thêm Module hoặc Unit',exact:true});
    await expect(detailComposer.getByLabel('Chọn Module hoặc Unit',{exact:true})).toHaveValue('');
    await expect(detailComposer.getByRole('button',{name:'Thêm Unit đã xem trước',exact:true})).toHaveCount(0);
    await expect.poll(async()=> (await api(page,`/${id}`)).body.data.items.map((row:{nodeId:string})=>row.nodeId)).toEqual(['unit.sql','unit.software-testing']);
    await page.reload();
    await page.locator(`a[href="/dashboard/knowledge-paths/${id}?unit=unit.sql"]`).click();
    await expect(page.getByRole('heading',{name:'SQL',exact:true})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Học thêm để hiểu rõ',exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:'SQLBolt: SELECT queries 101'})).toHaveAttribute('href','https://sqlbolt.com/lesson/select_queries_introduction');
    await expect.poll(async()=> (await api(page,`/${id}`)).body.data.resumeUnitNodeId).toBe('unit.sql');
    await page.getByRole('link',{name:'Ôn tập Unit này',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Ôn tập trong lộ trình',exact:true})).toBeVisible();
    await page.getByRole('radio',{name:'COUNT(*) counts rows; COUNT(column) skips NULL values.',exact:true}).check();
    await page.getByRole('button',{name:'Gửi câu trả lời',exact:true}).click();
    await expect(page.getByText('Đã lưu lượt tự kiểm tra. Kết quả này không tạo mastery.',{exact:true})).toBeVisible();
    await page.reload();
    await expect(page.getByText('đúng lần gần nhất',{exact:false})).toBeVisible();
    const savedPath=(await api(page,`/${id}`)).body.data;
    const sharedPathResult=await api(page,'','POST',{idempotencyKey:`shared-history-${Date.now()}`,title:`Technical shared history ${Date.now()}`,graphRevision:savedPath.graphRevision,orderedUnitIds:['unit.sql']});
    expect(sharedPathResult.status).toBe(201);sharedHistoryPathId=sharedPathResult.body.data.id;
    const sharedQuestions=await api(page,`/${sharedHistoryPathId}/review-questions?unitNodeId=unit.sql`);
    const sharedQuestion=sharedQuestions.body.data.find((question:{options?:string[]})=>question.options?.length);
    expect(sharedQuestion).toBeTruthy();
    const sharedAttempt=await api(page,`/${sharedHistoryPathId}/reviews`,'POST',{idempotencyKey:`shared-review-${Date.now()}`,expectedPathRevision:1,unitNodeId:'unit.sql',graphRevision:sharedQuestion.graphRevision,questionId:sharedQuestion.questionId,selectedOption:sharedQuestion.correctOption});
    expect(sharedAttempt.status).toBe(201);
    const reviews=await api(page,`/${id}/reviews`);
    const ownReviews=reviews.body.data.filter((attempt:{pathId:string})=>attempt.pathId===id);
    expect(ownReviews).toHaveLength(1);expect(ownReviews[0]).toMatchObject({correct:true,affectsMastery:false});
    expect(reviews.body.data.some((attempt:{pathId:string;unitNodeId:string;graphRevision:number})=>attempt.pathId===sharedHistoryPathId&&attempt.unitNodeId==='unit.sql'&&attempt.graphRevision===savedPath.graphRevision)).toBe(true);
    const reflection=page.getByLabel('Ghi chú tự phản ánh (không chấm điểm)',{exact:true}).first();
    await reflection.fill('Technical reflection: review SQL NULL filtering example.');
    await page.getByRole('button',{name:'Lưu ghi chú',exact:true}).first().click();
    await expect(page.getByText('Đã lưu phần tự phản ánh. Đây không phải kết quả chấm điểm hay mastery.',{exact:true})).toBeVisible();
    await page.getByRole('link',{name:'Quay lại học',exact:true}).click();
    await page.goto('/dashboard/knowledge-paths');
    await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();
    await page.locator(`a[href="/dashboard/knowledge-paths/${id}"]`).click();
    await expect(page.getByRole('heading',{name:'SQL',exact:true})).toBeVisible();
  }finally{if(sharedHistoryPathId)await archive(page,sharedHistoryPathId);if(id)await archive(page,id);}
});

test('Learner previews Backend Java and switches saved path to Go without duplicate SQL',async({page})=>{
  test.setTimeout(150_000);
  let id='';
  try{
    await login(page);
    const entryComposer=page.getByRole('region',{name:'Bắt đầu từ Knowledge Graph',exact:true});
    await page.getByLabel('Tên lộ trình',{exact:true}).fill(`Technical Backend tracks ${Date.now()}`);
    await page.getByLabel('Điểm bắt đầu',{exact:true}).selectOption('role.backend-developer');
    await page.getByLabel('Technology track (tùy chọn)',{exact:true}).fill('unknown-runtime');
    await entryComposer.getByRole('button',{name:'Xem trước',exact:true}).click();
    await expect(page.getByText('Chọn một phương án trước khi tạo lộ trình.',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Tạo từ điểm bắt đầu',exact:true})).toBeDisabled();
    await page.getByLabel('Technology track (tùy chọn)',{exact:true}).fill('Java/Spring Boot');
    await entryComposer.getByRole('button',{name:'Xem trước',exact:true}).click();
    await expect(entryComposer.getByText('Java Fundamentals',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Tạo từ điểm bắt đầu',exact:true}).click();
    await page.waitForURL(url=>/\/dashboard\/knowledge-paths\/[^/]+$/.test(url.pathname));
    id=new URL(page.url()).pathname.split('/').at(-1)!;
    let saved=(await api(page,`/${id}`)).body.data;
    expect(saved.technology).toBe('Java/Spring Boot');expect(saved.items.some((row:{nodeId:string})=>row.nodeId==='unit.java-fundamentals')).toBe(true);
    await page.locator(`a[href="/dashboard/knowledge-paths/${id}?unit=unit.sql"]`).click();
    await expect.poll(async()=> (await api(page,`/${id}`)).body.data.resumeUnitNodeId).toBe('unit.sql');
    await page.getByLabel('Technology track',{exact:true}).fill('unknown-runtime');
    await page.getByRole('button',{name:'Xem trước track mới',exact:true}).click();
    await expect(page.getByRole('button',{name:'Áp dụng thứ tự mới',exact:true})).toBeDisabled();
    expect((await api(page,`/${id}`)).body.data.technology).toBe('Java/Spring Boot');
    await page.getByLabel('Technology track',{exact:true}).fill('Go');
    await page.getByRole('button',{name:'Xem trước track mới',exact:true}).click();
    await expect(page.getByText(/Giữ \d+ · thêm \d+ · bỏ \d+ Unit\./)).toBeVisible();
    await expect(page.getByRole('button',{name:'Áp dụng thứ tự mới',exact:true})).toBeEnabled();
    expect((await api(page,`/${id}`)).body.data.technology).toBe('Java/Spring Boot');
    await page.getByRole('button',{name:'Áp dụng thứ tự mới',exact:true}).click();
    await expect.poll(async()=> (await api(page,`/${id}`)).body.data.technology).toBe('Go');
    saved=(await api(page,`/${id}`)).body.data;
    const ids=saved.items.map((row:{nodeId:string})=>row.nodeId);
    expect(ids).toContain('unit.go-fundamentals');expect(ids).not.toContain('unit.java-fundamentals');expect(ids.filter((item:string)=>item==='unit.sql')).toHaveLength(1);
    expect(ids).toContain('unit.software-testing');expect(ids).toContain('unit.docker');expect(saved.resumeUnitNodeId).toBe('unit.sql');
    await page.reload();
    await expect(page.getByLabel('Technology track',{exact:true})).toHaveValue('Go');
  }finally{if(id)await archive(page,id);}
});
