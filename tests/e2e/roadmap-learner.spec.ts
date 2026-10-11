import { test, expect as baseExpect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const expect = baseExpect.configure({timeout:30000});
const gateway = 'http://localhost:8000';
async function login(page:Page, path:string) {
  await page.goto('/login?returnTo='+encodeURIComponent(path));
  await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.waitForURL(url=>url.pathname===path.split('?')[0]);
  return {Authorization:'Bearer '+(await page.context().cookies()).find(c=>c.name==='accessToken')!.value};
}
test('R3 private learner draft survives full-item route navigation and saves after return',async({page})=>{
  test.setTimeout(120000);
  const path='/roadmaps/java/items/java-fundamentals?view=sections';
  const hydrationErrors:string[]=[];
  page.on('pageerror',error=>{if(/hydration/i.test(error.message))hydrationErrors.push(error.message.split('\n')[0]);});
  const headers=await login(page,path);
  expect(hydrationErrors).toEqual([]);
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.java';
  const before=(await(await page.request.get(endpoint,{headers})).json()).data;
  const detail=(await(await page.request.get(gateway+'/course/api/public/roadmaps/java')).json()).data;
  const placement=detail.roadmap.placements.find((p:any)=>p.itemId==='java-fundamentals');
  try {
    const note='Development R3: giữ draft khi chuyển route.';
    await page.getByLabel('Ghi chú riêng',{exact:true}).fill(note);
    await page.getByRole('link',{name:'Quay lại roadmap',exact:true}).click();
    await expect(page).toHaveURL(/\/roadmaps\/java\?view=sections/);
    await expect(page.getByRole('region',{name:'Tiến độ roadmap',exact:true})).toBeVisible();
    await page.locator('a[data-item-link][href="/roadmaps/java/items/java-fundamentals"]').click();
    const drawer=page.getByRole('dialog');
    await expect(drawer.getByLabel('Ghi chú riêng',{exact:true})).toHaveValue(note);
    await drawer.getByRole('button',{name:'Lưu tiến độ',exact:true}).click();
    await expect(drawer.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');
    expect((await(await page.request.get(endpoint,{headers})).json()).data.notes[placement.id]).toBe(note);
  } finally {
    const current=(await(await page.request.get(endpoint,{headers})).json()).data;
    expect((await page.request.put(endpoint,{headers,data:{expectedRevision:current.revision,placementId:placement.id,note:before.notes?.[placement.id]??'',skipped:before.skippedPlacementIds?.includes(placement.id)??false,itemId:'java-fundamentals',status:before.statuses['java-fundamentals'],cursorItemId:before.cursorItemId,choices:before.choices}})).ok()).toBe(true);
  }
});
test('R3 Item status, local skip and notes persist without crossing roadmap contexts @a11y',async({page})=>{
  test.setTimeout(240000);
  const headers=await login(page,'/roadmaps/java/items/java-fundamentals');
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.java';
  const before=(await(await page.request.get(endpoint,{headers})).json()).data;
  const detail=(await(await page.request.get(gateway+'/course/api/public/roadmaps/java')).json()).data;
  const placement=detail.roadmap.placements.find((p:any)=>p.itemId==='java-fundamentals');
  try {
    await expect(page.getByLabel('Ghi chú riêng',{exact:true})).toBeVisible();
    await page.getByRole('combobox',{name:'Tiến độ học',exact:true}).selectOption('LEARNING');
    await page.getByLabel('Ghi chú riêng',{exact:true}).fill('Development R3: cần ôn collections.');
    await page.getByLabel('Bỏ qua trong roadmap này',{exact:true}).check();
    await page.getByRole('button',{name:'Lưu tiến độ',exact:true}).click();
    await expect(page.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');
    await page.reload();
    await expect(page.getByLabel('Ghi chú riêng',{exact:true})).toHaveValue('Development R3: cần ôn collections.');
    await expect(page.getByLabel('Bỏ qua trong roadmap này',{exact:true})).toBeChecked();
    await expect(page.getByRole('combobox',{name:'Tiến độ học',exact:true})).toHaveValue('LEARNING');
    await page.getByLabel('Bỏ qua trong roadmap này',{exact:true}).uncheck();
    await page.getByRole('combobox',{name:'Tiến độ học',exact:true}).selectOption('COMPLETED');
    await page.getByRole('button',{name:'Lưu tiến độ',exact:true}).click();
    await expect(page.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');
    await page.goto('/roadmaps/backend?item=java-fundamentals');
    const drawer=page.getByRole('dialog');
    await expect(drawer.getByRole('combobox',{name:'Tiến độ học',exact:true})).toHaveValue('COMPLETED');
    await expect(drawer.getByLabel('Ghi chú riêng',{exact:true})).toHaveValue('');
    await expect(drawer.getByLabel('Bỏ qua trong roadmap này',{exact:true})).not.toBeChecked();
    await page.setViewportSize({width:390,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const results=await new AxeBuilder({page}).include('#roadmap-reader').analyze();
    expect(results.violations.filter(v=>v.impact==='critical'||v.impact==='serious')).toEqual([]);
  } finally { test.setTimeout(300000);
    const current=(await(await page.request.get(endpoint,{headers})).json()).data;
    expect((await page.request.put(endpoint,{headers,data:{expectedRevision:current.revision,itemId:'java-fundamentals',status:before.statuses['java-fundamentals'],placementId:placement.id,note:before.notes?.[placement.id]??'',skipped:before.skippedPlacementIds?.includes(placement.id)??false,cursorItemId:before.cursorItemId,choices:before.choices}})).ok()).toBe(true);
  }
});
test('R3 two tabs retain note edits on CAS conflict and retry after reload',async({page,context})=>{
  test.setTimeout(240000);
  const headers=await login(page,'/roadmaps/java/items/java-fundamentals?view=sections');
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.java';
  const before=(await(await page.request.get(endpoint,{headers})).json()).data;
  const detail=(await(await page.request.get(gateway+'/course/api/public/roadmaps/java')).json()).data;
  const placement=detail.roadmap.placements.find((p:any)=>p.itemId==='java-fundamentals');
  const other=await context.newPage();
  try {
    await expect(page.getByLabel('Ghi chú riêng',{exact:true})).toBeVisible();
    await page.getByLabel('Ghi chú riêng',{exact:true}).fill('Development R3: edit ở tab thứ nhất.');
    await page.getByRole('link',{name:/Quay l\u1EA1i roadmap/}).click();
    await page.locator('a[data-item-link][href="/roadmaps/java/items/java-fundamentals"]').click();
    await expect(page.locator('textarea')).toHaveValue('Development R3: edit \u1EDF tab th\u1EE9 nh\u1EA5t.');
    await other.goto('/roadmaps/java/items/java-fundamentals');
    await other.getByLabel('Ghi chú riêng',{exact:true}).fill('Development R3: edit ở tab thứ hai.');
    await other.getByRole('button',{name:'Lưu tiến độ',exact:true}).click();
    await expect(other.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');
    await page.getByRole('button',{name:'Lưu tiến độ',exact:true}).click();
    await expect(page.getByRole('region',{name:'Khôi phục tiến độ',exact:true})).toBeVisible();
    await expect(page.getByLabel('Ghi chú riêng',{exact:true})).toHaveValue('Development R3: edit ở tab thứ nhất.');
    await page.getByRole('button',{name:'Lưu lại thay đổi của tôi',exact:true}).click();
    await expect(page.getByRole('status',{name:'Tiến độ Item',exact:true})).toContainText('Đã lưu');
    await page.reload();
    await expect(page.getByLabel('Ghi chú riêng',{exact:true})).toHaveValue('Development R3: edit ở tab thứ nhất.');
    await page.getByLabel('Ghi chú riêng',{exact:true}).fill('Development R3: giữ note khi mất mạng.');
    await page.route('**/api/roadmap-progress/roadmap.java',route=>route.request().method()==='PUT'?route.abort():route.continue(),{times:1});
    await page.getByRole('button',{name:'Lưu tiến độ',exact:true}).click();
    await expect(page.getByRole('region',{name:'Khôi phục tiến độ',exact:true})).toBeVisible();
    await expect(page.getByLabel('Ghi chú riêng',{exact:true})).toHaveValue('Development R3: giữ note khi mất mạng.');
    await page.getByRole('button',{name:/\u0110\u00F3ng ch\u1EE7 \u0111\u1EC1/}).click();
    const recovery=page.getByRole('region',{name:/Kh\u00F4i ph\u1EE5c ti\u1EBFn \u0111\u1ED9/});
    await expect(recovery).toBeVisible();
    await recovery.getByRole('button',{name:/D\u00F9ng b\u1EA3n/}).click();
    await expect(recovery).toBeHidden();
    await page.locator('a[data-item-link][href="/roadmaps/java/items/java-fundamentals"]').click();
    await expect(page.locator('textarea')).toHaveValue('Development R3: edit \u1EDF tab th\u1EE9 nh\u1EA5t.');
    await expect(page.getByText(/C\u00F3 thay \u0111\u1ED5i ch\u01B0a l\u01B0u/)).toHaveCount(0);
  } finally { test.setTimeout(300000);
    await other.close();
    const current=(await(await page.request.get(endpoint,{headers})).json()).data;
    expect((await page.request.put(endpoint,{headers,data:{expectedRevision:current.revision,placementId:placement.id,note:before.notes?.[placement.id]??'',skipped:before.skippedPlacementIds?.includes(placement.id)??false,itemId:'java-fundamentals',status:before.statuses['java-fundamentals'],cursorItemId:before.cursorItemId,choices:before.choices}})).ok()).toBe(true);
  }
});
test('R3 login-return keeps drawer Item and view; unavailable progress leaves core readable',async({page})=>{
  test.setTimeout(180000);
  const hydrationErrors:string[]=[];
  page.on('pageerror',error=>{if(/hydration/i.test(error.message))hydrationErrors.push(error.message.split('\n')[0]);});
  await page.goto('/roadmaps/backend?view=sections&item=http-api-fundamentals');
  const drawer=page.getByRole('dialog');
  await drawer.getByRole('link',{name:'Đăng nhập để lưu tiến độ',exact:true}).click();
  await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(page).toHaveURL(/view=sections.*item=http-api-fundamentals/);
  await expect(page.getByRole('dialog').getByRole('combobox',{name:'Tiến độ học',exact:true})).toBeVisible({timeout:30000});
  expect(hydrationErrors).toEqual([]);
  await page.route('**/api/roadmap-progress/roadmap.backend',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,code:503,message:'Development outage',data:null,trace_id:'r3'})}));
  await page.reload();
  await expect(page.getByRole('dialog').getByRole('heading',{name:'Nội dung cốt lõi',exact:true})).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button',{name:'Tải lại tiến độ',exact:true})).toBeVisible();
});
test('R3 Continue uses saved cursor and required route progress remains truthful',async({page})=>{
  test.setTimeout(240000);
  const headers=await login(page,'/roadmaps/frontend');
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.frontend';
  const before=(await(await page.request.get(endpoint,{headers})).json()).data;
  const catalog=(await(await page.request.get(gateway+'/course/api/public/roadmaps/frontend')).json()).data;
  const cursorItemId='react-fundamentals';
  const cursorPlacement=catalog.roadmap.placements.find((p:any)=>p.itemId===cursorItemId);
  expect(cursorPlacement).toBeTruthy();
  try{
    await expect(page.getByRole('region',{name:'Tiến độ roadmap',exact:true})).toBeVisible();
    const current=(await(await page.request.get(endpoint,{headers})).json()).data;
    expect((await page.request.put(endpoint,{headers,data:{expectedRevision:current.revision,itemId:cursorItemId,status:'COMPLETED',cursorItemId,choices:{}}})).ok()).toBe(true);
    await page.reload();
    await expect(page.getByRole('region',{name:'Tiến độ roadmap',exact:true})).toContainText('Chưa chọn');
    const historyResult=(await(await page.request.get(gateway+'/learning/api/roadmap-progress',{headers})).json()).data;
    const entry=historyResult.entries.find((row:any)=>row.roadmapId==='roadmap.frontend');
    expect(entry.cursorItemId).toBe(cursorItemId);
    expect(entry.summary.unresolvedRequiredChoices.length).toBeGreaterThan(0);
    expect(entry.nextItemId).toBeTruthy();
    expect(entry.nextItemId).not.toBe(cursorItemId);
    await page.goto('/');
    const history=page.getByRole('region',{name:'Tiếp tục học Roadmap',exact:true});
    await expect(history).toBeVisible();
    const frontendEntry=history.getByRole('listitem').filter({has:page.getByRole('link',{name:/Frontend/})});
    const continueLink=frontendEntry.getByRole('link',{name:/Frontend/});
    await expect(continueLink).toHaveAttribute('href',new RegExp(`item=${entry.nextItemId}`));
    await continueLink.click();
    await expect(page).toHaveURL(new RegExp(`/roadmaps/frontend.*item=${entry.nextItemId}`));
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goto('/');
    await frontendEntry.getByRole('link',{name:/Quay lại vị trí đã lưu/}).click();
    await expect(page).toHaveURL(/\/roadmaps\/frontend.*item=react-fundamentals/);
    await expect(page.getByRole('dialog')).toBeVisible();
  }finally{ test.setTimeout(300000);
    const current=(await(await page.request.get(endpoint,{headers})).json()).data;
    expect((await page.request.put(endpoint,{headers,data:{expectedRevision:current.revision,itemId:cursorItemId,status:before.statuses[cursorItemId],cursorItemId:before.cursorItemId,choices:before.choices,placementId:cursorPlacement.id,note:before.notes?.[cursorPlacement.id]??'',skipped:before.skippedPlacementIds?.includes(cursorPlacement.id)??false}})).ok()).toBe(true);
  }
});


test('R3 dashboard keeps saved cursor available and hides prior actor history during account change', async ({page,context}) => {
  test.setTimeout(180000);
  const headers=await login(page,'/roadmaps/frontend');
  const endpoint=gateway+'/learning/api/roadmap-progress/roadmap.frontend';
  const before=(await(await page.request.get(endpoint,{headers})).json()).data;
  try {
    expect((await page.request.put(endpoint,{headers,data:{expectedRevision:before.revision,cursorItemId:'react-fundamentals',choices:{}}})).ok()).toBe(true);
    await page.goto('/dashboard');
    const history=page.locator('section[aria-labelledby="roadmap-continue-learning-title"]');
    await expect(history.getByText('Lập trình viên Frontend',{exact:true})).toBeVisible();
    await expect(history.locator('a[href*="item=react-fundamentals"]').filter({hasText:'Quay lại vị trí đã lưu'})).toBeVisible();
    await expect(history).toContainText('Chưa chọn hướng');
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
    const current=(await(await page.request.get(endpoint,{headers})).json()).data;
    expect((await page.request.put(endpoint,{headers,data:{expectedRevision:current.revision,cursorItemId:before.cursorItemId,choices:before.choices}})).ok()).toBe(true);
  }
});
