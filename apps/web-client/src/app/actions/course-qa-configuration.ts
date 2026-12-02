'use server';

import { callApi } from '@/lib/server/api-client';

export async function saveCourseQaConfigurationAction(courseId: string, input: { commandId: string; enabled: boolean; expectedRevision: number }) {
  const result = await callApi<{courseId:string;qaEnabled:boolean;qaConfigurationRevision:number}>(`/course/api/courses/${encodeURIComponent(courseId)}/qa-configuration`,{method:'PUT',body:JSON.stringify(input)},true);
  return result.success ? result : {...result,message:result.code===409?'Cài đặt đã thay đổi. Hãy tải lại trước khi lưu.':'Chưa lưu được cài đặt hỏi đáp. Vui lòng thử lại.'};
}
