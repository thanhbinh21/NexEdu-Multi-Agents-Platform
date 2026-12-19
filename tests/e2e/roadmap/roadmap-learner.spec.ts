import { test, expect as baseExpect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
const expect = baseExpect.configure({timeout:30000});
const gateway = 'http://localhost:8000';
async function fetchWithRateLimitRetry(fn: () => Promise<import('@playwright/test').APIResponse>) {
  let response = await fn();
  for (let attempt = 0; attempt < 2 && response.status() === 429; attempt++) {
    const resetSeconds = Number(response.headers()['ratelimit-reset'] || response.headers()['retry-after'] || 0);
    const waitMs = Number.isFinite(resetSeconds) && resetSeconds > 0
      ? resetSeconds * 1000 + 250
      : 60_000 - (Date.now() % 60_000) + 250;
    await new Promise(resolve => setTimeout(resolve, waitMs));
    response = await fn();
  }
  return response;
}
async function readProgress(page: Page, endpoint: string, headers: Record<string, string>) {
  const response = await fetchWithRateLimitRetry(() => page.request.get(endpoint, { headers }));
  expect(response.status(), `GET ${endpoint} returned ${response.status()}`).toBe(200);
  return (await response.json()).data;
}
async function writeProgress(page: Page, endpoint: string, headers: Record<string, string>, data: Record<string, unknown>) {
  const response = await fetchWithRateLimitRetry(() => page.request.put(endpoint, { headers, data }));
  expect(response.status(), `PUT ${endpoint} returned ${response.status()}`).toBe(200);
  return (await response.json()).data;
}
async function login(page:Page, path:string) {
  await page.goto('/login?returnTo='+encodeURIComponent(path));
  await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.waitForURL(url=>url.pathname===path.split('?')[0],{waitUntil:'domcontentloaded'});
  return {Authorization:'Bearer '+(await page.context().cookies()).find(c=>c.name==='accessToken')!.value};
}
test('R3 learner can read and cancel an owned clone preview through the BFF',async({page})=>{
  test.setTimeout(90000);
  await login(page,'/roadmaps/sql');
  await page.context().setExtraHTTPHeaders({origin:'http://localhost:3000'});
  const originatingTurnId=randomUUID();
  let proposalId:string|undefined;
  let proposalCancelled=false;
  try{
    const preview=await page.request.post('/api/my-roadmaps/preview',{data:{mode:'CLONE',sourceRoadmapId:'roadmap.sql',selectedChoices:{},originatingTurnId}});
    const previewText=await preview.text();
    expect(preview.status(),`BFF clone preview: ${preview.status()} ${previewText.slice(0,180)}`).toBe(200);
    proposalId=JSON.parse(previewText).data.proposalId;
    expect(proposalId).toBeTruthy();
    const read=await page.request.get(`/api/my-roadmaps/proposals/${proposalId}`);
    const readText=await read.text();
    expect(read.status(),`BFF clone proposal read: ${read.status()} ${readText.slice(0,180)}`).toBe(200);
    expect(JSON.parse(readText).data.status).toBe('READY');
    const cancel=await page.request.post(`/api/my-roadmaps/proposals/${proposalId}/cancel`,{data:{requestId:randomUUID()}});
    const cancelText=await cancel.text();
    expect(cancel.status(),`BFF clone proposal cancel: ${cancel.status()} ${cancelText.slice(0,180)}`).toBe(200);
    expect(JSON.parse(cancelText).data.status).toBe('CANCELLED');
    proposalCancelled=true;
    proposalId=undefined;
  }finally{
    if(!proposalCancelled){
      let byTurn=await page.request.get(`/api/my-roadmaps/proposals/by-turn/${originatingTurnId}`);
      if(byTurn.status()===429){
        await page.waitForTimeout(60_000-(Date.now()%60_000)+250);
        byTurn=await page.request.get(`/api/my-roadmaps/proposals/by-turn/${originatingTurnId}`);
      }
      let status:string|undefined;
      if(byTurn.ok()){
        const result=(await byTurn.json()).data;
        const recoveredId=result?.proposalId;
        expect(typeof recoveredId).toBe('string');
        if(proposalId) expect(recoveredId).toBe(proposalId);
        else proposalId=recoveredId;
        status=result.status;
        expect(['READY','CANCELLED','EXPIRED']).toContain(status);
      }else if(!proposalId) expect(byTurn.status()).toBe(404);
      if(proposalId&&(!byTurn.ok()||status==='READY')){
        const cancel=await page.request.post(`/api/my-roadmaps/proposals/${proposalId}/cancel`,{data:{requestId:randomUUID()}});
        if(!cancel.ok()){
          const token=(await page.context().cookies()).find(cookie=>cookie.name==='accessToken')?.value;
          expect(token).toBeTruthy();
          const direct=await page.request.post(`${gateway}/learning/api/my-roadmaps/proposals/${proposalId}/cancel`,{headers:{Authorization:`Bearer ${token}`},data:{requestId:randomUUID()}});
          expect(direct.status(),`owner cleanup fallback: ${direct.status()} ${(await direct.text()).slice(0,180)}`).toBe(200);
        }
      }
    }
  }
});
test('R3 private learner draft survives full-item route navigation and saves after return',async({page})=>{
  test.setTimeout(120000);
  const path='/roadmaps/java/items/java-fundamentals?view=sections';
  const hydrationErrors:string[]=[];
  page.on('pageerror',error=>{if(/hydration/i.test(error.message))hydrationErrors.push(error.message.split('\n')[0]);});
  const headers=await login(page,path);
  expect(hydrationErrors).toEqual([]);
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.java';
  const before=await readProgress(page,endpoint,headers);
  const detail=(await(await page.request.get(gateway+'/course/api/public/roadmaps/java')).json()).data;
  const placement=detail.roadmap.placements.find((p:any)=>p.itemId==='java-fundamentals');
  try {
    await page.locator('a[href="#ghi-chu-ca-nhan"]').click();
    const note='Development R3: giữ draft khi chuyển route.';
    await page.getByLabel('Ghi chú cá nhân',{exact:true}).fill(note);
    await page.locator('nav[aria-label="Đường dẫn trang"] a[href*="#roadmap-item-"]').click();
    await expect(page).toHaveURL(/\/roadmaps\/java\?view=sections/);
    await expect(page.getByRole('region',{name:'Vị trí đọc lộ trình',exact:true})).toBeVisible();
    await page.locator('a[data-item-link][href="/roadmaps/java/items/java-fundamentals"]').click();
    const drawer=page.getByRole('dialog');
    await expect(drawer.getByLabel('Ghi chú cá nhân',{exact:true})).toHaveValue(note);
    await drawer.getByRole('button',{name:'Lưu vị trí đọc & ghi chú',exact:true}).click();
    await expect(drawer.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');
    expect((await readProgress(page,endpoint,headers)).notes[placement.id]).toBe(note);
  } finally {
    const current=await readProgress(page,endpoint,headers);
    await writeProgress(page,endpoint,headers,{expectedRevision:current.revision,placementId:placement.id,note:before.notes?.[placement.id]??'',skipped:before.skippedPlacementIds?.includes(placement.id)??false,itemId:'java-fundamentals',status:before.statuses['java-fundamentals'],cursorItemId:before.cursorItemId,choices:before.choices});
  }
});
test('R3 Item status, local skip and notes persist without crossing roadmap contexts @a11y',async({page})=>{
  test.setTimeout(240000);
  const headers=await login(page,'/roadmaps/java/items/java-fundamentals');
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.java';
  const before=await readProgress(page,endpoint,headers);
  const detail=(await(await page.request.get(gateway+'/course/api/public/roadmaps/java')).json()).data;
  const placement=detail.roadmap.placements.find((p:any)=>p.itemId==='java-fundamentals');
  try {
    await page.locator('a[href="#ghi-chu-ca-nhan"]').click();
    await expect(page.getByLabel('Ghi chú cá nhân',{exact:true})).toBeVisible();
    const bookmarkBtn = page.getByRole('button',{name:/Đánh dấu đã xem|Đã đánh dấu đã xem/});
    if ((await bookmarkBtn.getAttribute('aria-pressed')) !== 'true') {
      await bookmarkBtn.click();
    }
    await page.getByLabel('Ghi chú cá nhân',{exact:true}).fill('Development R3: cần ôn collections.');
    await page.getByRole('button',{name:'Lưu vị trí đọc & ghi chú',exact:true}).click();
    await expect(page.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');
    await page.reload();
    await expect(page.getByLabel('Ghi chú cá nhân',{exact:true})).toHaveValue('Development R3: cần ôn collections.');
    await expect(page.getByRole('button',{name:/Đánh dấu đã xem|Đã đánh dấu đã xem/})).toHaveAttribute('aria-pressed','true');
    await page.goto('/roadmaps/backend?item=java-fundamentals');
    const drawer=page.getByRole('dialog');
    await expect(drawer.getByRole('button',{name:/Đánh dấu đã xem|Đã đánh dấu đã xem/})).toHaveAttribute('aria-pressed','true');
    await expect(drawer.getByLabel('Ghi chú cá nhân',{exact:true})).toHaveValue('');
    await page.setViewportSize({width:390,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const results=await new AxeBuilder({page}).include('#roadmap-reader').analyze();
    expect(results.violations.filter(v=>v.impact==='critical'||v.impact==='serious')).toEqual([]);
  } finally { test.setTimeout(300000);
    const current=await readProgress(page,endpoint,headers);
    await writeProgress(page,endpoint,headers,{expectedRevision:current.revision,itemId:'java-fundamentals',status:before.statuses['java-fundamentals'],placementId:placement.id,note:before.notes?.[placement.id]??'',skipped:before.skippedPlacementIds?.includes(placement.id)??false,cursorItemId:before.cursorItemId,choices:before.choices});
  }
});
test('R3 two tabs retain note edits on CAS conflict and retry after reload',async({page,context})=>{
  test.setTimeout(240000);
  const headers=await login(page,'/roadmaps/java/items/java-fundamentals?view=sections');
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.java';
  const before=await readProgress(page,endpoint,headers);
  const detail=(await(await page.request.get(gateway+'/course/api/public/roadmaps/java')).json()).data;
  const placement=detail.roadmap.placements.find((p:any)=>p.itemId==='java-fundamentals');
  const other=await context.newPage();
  try {
    await page.locator('a[href="#ghi-chu-ca-nhan"]').click();
    await expect(page.getByLabel('Ghi chú cá nhân',{exact:true})).toBeVisible();
    await page.getByLabel('Ghi chú cá nhân',{exact:true}).fill('Development R3: edit ở tab thứ nhất.');
    await page.locator('nav[aria-label="Đường dẫn trang"] a[href*="#roadmap-item-"]').click();
    await page.locator('a[data-item-link][href="/roadmaps/java/items/java-fundamentals"]').click();
    await expect(page.getByLabel('Ghi chú cá nhân',{exact:true})).toHaveValue('Development R3: edit \u1EDF tab th\u1EE9 nh\u1EA5t.');
    await other.goto('/roadmaps/java/items/java-fundamentals');
    await other.locator('a[href="#ghi-chu-ca-nhan"]').click();
    await other.getByLabel('Ghi chú cá nhân',{exact:true}).fill('Development R3: edit ở tab thứ hai.');
    await other.getByRole('button',{name:'Lưu vị trí đọc & ghi chú',exact:true}).click();
    await expect(other.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');
    await page.getByRole('button',{name:'Lưu vị trí đọc & ghi chú',exact:true}).click();
    await expect(page.getByRole('region',{name:'Khôi phục tiến độ',exact:true})).toBeVisible();
    await expect(page.getByLabel('Ghi chú cá nhân',{exact:true})).toHaveValue('Development R3: edit ở tab thứ nhất.');
    await page.getByRole('button',{name:'Lưu lại thay đổi của tôi',exact:true}).click();
    await expect(page.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');
    await page.reload();
    await expect(page.getByLabel('Ghi chú cá nhân',{exact:true})).toHaveValue('Development R3: edit ở tab thứ nhất.');
    await page.getByLabel('Ghi chú cá nhân',{exact:true}).fill('Development R3: giữ note khi mất mạng.');
    await page.route('**/api/roadmap-progress/roadmap.java',route=>route.request().method()==='PUT'?route.abort():route.continue(),{times:1});
    await page.getByRole('button',{name:'Lưu vị trí đọc & ghi chú',exact:true}).click();
    await expect(page.getByRole('region',{name:'Khôi phục tiến độ',exact:true})).toBeVisible();
    await expect(page.getByLabel('Ghi chú cá nhân',{exact:true})).toHaveValue('Development R3: giữ note khi mất mạng.');
    await page.getByRole('button',{name:/\u0110\u00F3ng ch\u1EE7 \u0111\u1EC1/}).click();
    const recovery=page.getByRole('region',{name:/Kh\u00F4i ph\u1EE5c ti\u1EBFn \u0111\u1ED9/});
    await expect(recovery).toBeVisible();
    await recovery.getByRole('button',{name:/D\u00F9ng b\u1EA3n/}).click();
    await expect(recovery).toBeHidden();
    await page.locator('a[data-item-link][href="/roadmaps/java/items/java-fundamentals"]').click();
    await expect(page.getByLabel('Ghi chú cá nhân',{exact:true})).toHaveValue('Development R3: edit \u1EDF tab th\u1EE9 nh\u1EA5t.');
    await expect(page.getByText(/C\u00F3 thay \u0111\u1ED5i ch\u01B0a l\u01B0u/)).toHaveCount(0);
  } finally { test.setTimeout(300000);
    await other.close();
    const current=await readProgress(page,endpoint,headers);
    await writeProgress(page,endpoint,headers,{expectedRevision:current.revision,placementId:placement.id,note:before.notes?.[placement.id]??'',skipped:before.skippedPlacementIds?.includes(placement.id)??false,itemId:'java-fundamentals',status:before.statuses['java-fundamentals'],cursorItemId:before.cursorItemId,choices:before.choices});
  }
});
test('R3 login-return keeps drawer Item and view; unavailable progress leaves core readable',async({page})=>{
  test.setTimeout(180000);
  const hydrationErrors:string[]=[];
  page.on('pageerror',error=>{if(/hydration/i.test(error.message))hydrationErrors.push(error.message.split('\n')[0]);});
  await page.goto('/roadmaps/backend?view=sections&item=http-api-fundamentals');
  const drawer=page.getByRole('dialog');
  await drawer.getByRole('link',{name:/Đăng nhập để lưu vị trí đọc/}).click();
  await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(page).toHaveURL(/view=sections.*item=http-api-fundamentals/);
  await expect(page.getByRole('dialog').getByRole('button',{name:'Lưu vị trí đọc & ghi chú',exact:true})).toBeVisible({timeout:30000});
  expect(hydrationErrors).toEqual([]);
  await page.route('**/api/roadmap-progress/roadmap.backend',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,code:503,message:'Development outage',data:null,trace_id:'r3'})}));
  await page.reload();
  await expect(page.getByRole('dialog').getByRole('heading',{name:'Kiến thức cốt lõi',exact:true})).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button',{name:'Tải lại',exact:true})).toBeVisible();
});
test('R3 Continue uses saved cursor and required route progress remains truthful',async({page})=>{
  test.setTimeout(240000);
  const headers=await login(page,'/roadmaps/frontend');
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.frontend';
  const before=await readProgress(page,endpoint,headers);
  const catalog=(await(await page.request.get(gateway+'/course/api/public/roadmaps/frontend')).json()).data;
  const cursorItemId='javascript-fundamentals';
  const cursorPlacement=catalog.roadmap.placements.find((p:any)=>p.itemId===cursorItemId);
  expect(cursorPlacement).toBeTruthy();
  try{
    await expect(page.getByRole('region',{name:'Vị trí đọc lộ trình',exact:true})).toBeVisible();
    const current=await readProgress(page,endpoint,headers);
    await writeProgress(page,endpoint,headers,{expectedRevision:current.revision,itemId:cursorItemId,status:'COMPLETED',cursorItemId,choices:{}});
    await page.reload();
    await expect(page.getByRole('region',{name:'Vị trí đọc lộ trình',exact:true})).toContainText('Quay lại vị trí đã lưu');
    const historyResult=await readProgress(page,gateway+'/learning/api/roadmap-progress',headers);
    const entry=historyResult.entries.find((row:any)=>row.roadmapId==='roadmap.frontend');
    expect(entry.cursorItemId).toBe(cursorItemId);
    expect(entry.summary.unresolvedRequiredChoices.length).toBeGreaterThan(0);
    expect(entry.nextItemId).toBeTruthy();
    expect(entry.nextItemId).not.toBe(cursorItemId);
    await page.goto('/dashboard');
    const history=page.getByRole('region',{name:'Đọc tiếp từ vị trí gần nhất',exact:true});
    await expect(history).toBeVisible();
    const frontendEntry=history.getByRole('listitem').filter({has:page.getByRole('link',{name:/Frontend/})});
    const continueLink=frontendEntry.getByRole('link',{name:/Frontend/});
    await expect(continueLink).toHaveAttribute('href',new RegExp(`item=${cursorItemId}`));
    await continueLink.click();
    await expect(page).toHaveURL(new RegExp(`/roadmaps/frontend.*item=${cursorItemId}`));
    await expect(page.getByRole('dialog')).toBeVisible();
  }finally{ test.setTimeout(300000);
    const current=await readProgress(page,endpoint,headers);
    await writeProgress(page,endpoint,headers,{expectedRevision:current.revision,itemId:cursorItemId,status:before.statuses[cursorItemId],cursorItemId:before.cursorItemId,choices:before.choices,placementId:cursorPlacement.id,note:before.notes?.[cursorPlacement.id]??'',skipped:before.skippedPlacementIds?.includes(cursorPlacement.id)??false});
  }
});

test('R3 SQL reader progress saves and Continue distinguishes next Item from saved cursor',async({page})=>{
  test.setTimeout(240000);
  const headers=await login(page,'/roadmaps/sql/items/sql');
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.sql';
  const before=await readProgress(page,endpoint,headers);
  const catalog=(await(await page.request.get(gateway+'/course/api/public/roadmaps/sql')).json()).data;
  const cursorItemId='sql';
  const cursorPlacement=catalog.roadmap.placements.find((placement:any)=>placement.itemId===cursorItemId);
  expect(catalog.roadmap.status).toBe('SUPPORTED');
  expect(cursorPlacement).toBeTruthy();
  let mutationStarted=false;
  try{
    await expect(page.getByRole('heading',{name:'Kiến thức cốt lõi',exact:true})).toBeVisible();
    await page.locator('a[href="#tang-2-tai-lieu"]').click();
    const resources=page.getByRole('region',{name:'Tầng 2: Tài nguyên học tập',exact:true});
    await expect(resources).toBeVisible();
    await expect(resources.getByRole('heading',{name:'Tài liệu đọc thêm',exact:true})).toBeVisible();
    await expect(resources.getByRole('link',{name:/PostgreSQL Tutorial: Joins Between Tables/}))
      .toHaveAttribute('href','https://www.postgresql.org/docs/18/tutorial-join.html');
    mutationStarted=true;
    await page.locator('a[href="#ghi-chu-ca-nhan"]').click();
    const sqlBookmark = page.getByRole('button',{name:/Đánh dấu đã xem|Đã đánh dấu đã xem/});
    if ((await sqlBookmark.getAttribute('aria-pressed')) !== 'true') {
      await sqlBookmark.click();
    }
    await page.getByRole('button',{name:'Lưu vị trí đọc & ghi chú',exact:true}).click();
    await expect(page.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');

    const saved=await readProgress(page,endpoint,headers);
    expect(saved.statuses[cursorItemId]).toBe('COMPLETED');
    expect(saved.cursorItemId).toBe(cursorItemId);
    const historyResult=await readProgress(page,gateway+'/learning/api/roadmap-progress',headers);
    const entry=historyResult.entries.find((row:any)=>row.roadmapId==='roadmap.sql');
    expect(entry.cursorItemId).toBe(cursorItemId);
    expect(entry.nextItemId).toBeTruthy();
    expect(entry.nextItemId).not.toBe(cursorItemId);

    await page.goto('/dashboard');
    const history=page.getByRole('region',{name:'Đọc tiếp từ vị trí gần nhất',exact:true});
    await expect(history).toBeVisible();
    const sqlEntry=history.getByRole('listitem').filter({hasText:catalog.roadmap.title});
    const continueLink=sqlEntry.getByRole('link',{name:new RegExp(`^Tiếp tục đọc: ${catalog.roadmap.title}$`)});
    await expect(continueLink).toHaveAttribute('href',new RegExp(`/roadmaps/sql\\?item=${cursorItemId}`));
    await continueLink.click();
    await expect(page).toHaveURL(new RegExp(`/roadmaps/sql.*item=${cursorItemId}`));
    await expect(page.getByRole('dialog')).toBeVisible();
  }finally{
    if(mutationStarted){
      const current=await readProgress(page,endpoint,headers);
      await writeProgress(page,endpoint,headers,{
        expectedRevision:current.revision,
        itemId:cursorItemId,
        status:before.statuses[cursorItemId],
        cursorItemId:before.cursorItemId,
        choices:before.choices,
        placementId:cursorPlacement.id,
        note:before.notes?.[cursorPlacement.id]??'',
        skipped:before.skippedPlacementIds?.includes(cursorPlacement.id)??false,
      });
      const restored=await readProgress(page,endpoint,headers);
      expect(restored.statuses[cursorItemId]).toBe(before.statuses[cursorItemId]);
      expect(restored.cursorItemId).toBe(before.cursorItemId);
      expect(restored.choices).toEqual(before.choices);
      expect(restored.notes?.[cursorPlacement.id]??'').toBe(before.notes?.[cursorPlacement.id]??'');
      expect(restored.skippedPlacementIds?.includes(cursorPlacement.id)??false)
        .toBe(before.skippedPlacementIds?.includes(cursorPlacement.id)??false);
    }
  }
});


test('R3 dashboard keeps saved cursor available and hides prior actor history during account change', async ({page,context}) => {
  test.setTimeout(240000);
  const headers=await login(page,'/roadmaps/frontend');
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.frontend';
  const before=await readProgress(page,endpoint,headers);
  try {
    await writeProgress(page,endpoint,headers,{expectedRevision:before.revision,cursorItemId:'javascript-fundamentals',choices:{}});
    await page.goto('/dashboard');
    const history=page.locator('section[aria-labelledby="roadmap-continue-learning-title"]');
    await expect(history.getByText('Lập trình viên Frontend',{exact:true})).toBeVisible();
    await expect(history.locator('a[href*="item=javascript-fundamentals"]')).toBeVisible();
    const actorResponse=await page.request.post(gateway+'/auth/login',{data:{email:process.env.E2E_INSTRUCTOR_EMAIL,password:process.env.E2E_PASSWORD}});
    expect(actorResponse.ok()).toBe(true);
    const actor=(await actorResponse.json()).data;
    let release!:()=>void;
    const held=new Promise<void>(resolve=>{release=resolve;});
    let waiting=false;
    await page.route('**/api/roadmap-progress',async route=>{
      if(route.request().headers()['x-expected-user-id']!==actor.user.id)return route.continue();
      waiting=true;
      const response=await route.fetch();
      await held;
      await route.fulfill({response});
    });
    await context.addCookies([{name:'accessToken',value:actor.accessToken,url:'http://localhost:3000'}]);
    const changed=await page.evaluate(({user,accessToken})=>{
      const node=document.querySelector('main')!;
      const key=Object.keys(node).find(k=>k.startsWith('__reactFiber$'));
      let fiber=key?(node as any)[key]:null;
      while(fiber){
        const store=fiber.memoizedProps?.value?.store??fiber.memoizedProps?.store;
        if(store?.getState?.().auth){store.dispatch({type:'auth/setUser',payload:{user,accessToken}});return true;}
        fiber=fiber.return;
      }
      return false;
    },{user:actor.user,accessToken:actor.accessToken});
    expect(changed).toBe(true);
    try {
      await expect.poll(()=>waiting).toBe(true);
      await expect(history.getByText('Lập trình viên Frontend',{exact:true})).toHaveCount(0);
    } finally { release(); }
  } finally {
    const current=await readProgress(page,endpoint,headers);
    await writeProgress(page,endpoint,headers,{expectedRevision:current.revision,cursorItemId:before.cursorItemId,choices:before.choices});
  }
});
