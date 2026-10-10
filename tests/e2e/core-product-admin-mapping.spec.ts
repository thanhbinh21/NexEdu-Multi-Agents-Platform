import { test, expect } from '@playwright/test';

const gateway=process.env.E2E_GATEWAY_URL||'http://localhost:8000';
const courseId='2db6df2d-0cfb-5c71-9e14-5f42747508fa';
const context='Technical Admin mapping correction; development acceptance only.';
test('Admin corrects, rejects, reapproves and withdraws mapping in Knowledge operations with exact source intact',async({page,request})=>{
  test.setTimeout(180_000);
  async function authenticate(email:string){
    const response=await request.post(`${gateway}/auth/login`,{data:{email,password:process.env.E2E_PASSWORD}});
    expect(response.status()).toBe(200);
    return {Authorization:`Bearer ${(await response.json()).data.accessToken}`};
  }
  const creatorHeaders=await authenticate(process.env.E2E_INSTRUCTOR_EMAIL!);
  const adminHeaders=await authenticate(process.env.E2E_ADMIN_EMAIL!);
  async function mappings(){
    const response=await request.get(`${gateway}/course/api/creator/knowledge/mappings`,{headers:creatorHeaders});
    expect(response.status()).toBe(200);return (await response.json()).data;
  }
  let mappingId:string|undefined;
  try{
    const courses=await request.get(`${gateway}/course/api/instructor/courses`,{headers:creatorHeaders});
    expect(courses.status()).toBe(200);
    const course=(await courses.json()).data.find((row:{id:string})=>row.id===courseId);
    expect(course.activeVersionId).toBeTruthy();
    const previous=await mappings();
    const reusable=previous.find((row:{context:string,source:{kind:string}})=>row.context.startsWith(context)&&row.source.kind==='COURSE');
    const targetNodeId=reusable?.targetNodeId??['unit.docker','unit.cicd-fundamentals','unit.cloud-fundamentals'].find(target=>!previous.some((row:{targetNodeId:string,source:{kind:string,courseVersionId:string}})=>row.targetNodeId===target&&row.source.kind==='COURSE'&&row.source.courseVersionId===course.activeVersionId));
    expect(targetNodeId).toBeTruthy();
    const input={source:{kind:'COURSE',courseVersionId:course.activeVersionId},targetNodeId,targetKind:'UNIT',coverage:'CONTEXT',context};
    const proposed=reusable
      ?await request.put(`${gateway}/course/api/creator/knowledge/mappings/${reusable.id}`,{headers:creatorHeaders,data:{...input,expectedRevision:reusable.revision}})
      :await request.post(`${gateway}/course/api/creator/knowledge/mappings`,{headers:creatorHeaders,data:input});
    expect(proposed.status()).toBe(reusable?200:201);
    const initial=(await proposed.json()).data;mappingId=initial.id;
    await page.goto('/login?returnTo=%2Fadmin%2Fknowledge');
    await page.getByLabel('Email',{exact:true}).fill(process.env.E2E_ADMIN_EMAIL!);
    await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
    await page.waitForURL(url=>url.pathname!=='/login');await page.goto('/admin/knowledge');
    const row=page.locator('article').filter({hasText:initial.id});
    await expect(row.getByText('Bổ sung ngữ cảnh · COURSE',{exact:true})).toBeVisible({timeout:30_000});
    const reject=row.getByRole('button',{name:'Từ chối',exact:true});
    if(await reject.isEnabled()){
      await reject.click();
      await expect(page.getByRole('alert').filter({hasText:/tối thiểu 5 ký tự/})).toBeVisible();
    }else await expect(reject).toBeDisabled();
    await expect.poll(async()=> (await mappings()).find((item:{id:string})=>item.id===mappingId).status).toBe('PROPOSED');
    await row.getByLabel(`Ghi chú đánh giá mapping ${mappingId}`,{exact:true}).fill('Technical scope mismatch; use partial coverage.');
    await row.getByRole('button',{name:'Từ chối',exact:true}).click();
    await expect.poll(async()=> (await mappings()).find((item:{id:string})=>item.id===mappingId).status).toBe('REJECTED');
    await page.getByLabel('Lọc trạng thái mapping',{exact:true}).selectOption('REJECTED');
    await row.getByRole('button',{name:'Chỉnh sửa mapping',exact:true}).click();
    await row.getByLabel(`Coverage mapping ${mappingId}`,{exact:true}).selectOption('PARTIAL');
    await row.getByLabel(`Mapping context ${mappingId}`,{exact:true}).fill(`${context} Corrected partial scope.`);
    await row.getByRole('button',{name:'Lưu chỉnh sửa',exact:true}).click();
    await expect.poll(async()=> (await mappings()).find((item:{id:string})=>item.id===mappingId).status).toBe('PROPOSED');
    const corrected=(await mappings()).find((item:{id:string})=>item.id===mappingId);
    expect(corrected.source).toEqual(initial.source);expect(corrected.reviewedBy).toBeNull();expect(corrected.reviewReason).toBeNull();
    await page.getByLabel('Lọc trạng thái mapping',{exact:true}).selectOption('PROPOSED');
    await row.getByRole('button',{name:'Duyệt mapping',exact:true}).click();
    await expect.poll(async()=> (await mappings()).find((item:{id:string})=>item.id===mappingId).status).toBe('APPROVED');
    await page.getByLabel('Lọc trạng thái mapping',{exact:true}).selectOption('APPROVED');
    await row.getByRole('button',{name:'Rút khỏi nội dung công khai',exact:true}).click();
    await expect.poll(async()=> (await mappings()).find((item:{id:string})=>item.id===mappingId).status).toBe('WITHDRAWN');
  }finally{
    if(mappingId){
      const current=(await mappings()).find((row:{id:string})=>row.id===mappingId);
      if(current&&current.status!=='WITHDRAWN'){
        const withdrawn=await request.post(`${gateway}/course/api/admin/knowledge/mappings/${mappingId}/withdraw`,{headers:adminHeaders,data:{expectedRevision:current.revision}});
        expect(withdrawn.status()).toBe(200);
      }
    }
  }
});
