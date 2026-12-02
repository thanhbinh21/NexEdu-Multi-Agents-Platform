'use client';

import { useRef, useState } from 'react';
import { saveCourseQaConfigurationAction } from '@/app/actions/course-qa-configuration';
import { getCourseByIdAction } from '@/app/actions/instructor/courses';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';

export function CourseQaConfiguration({courseId,initialEnabled,initialRevision,contentCount}:{courseId:string;initialEnabled:boolean|null;initialRevision:number;contentCount:number}) {
  const [enabled,setEnabled]=useState(initialEnabled);
  const [revision,setRevision]=useState(initialRevision);
  const [confirm,setConfirm]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const pending=useRef(false);
  const command=useRef<{id:string;enabled:boolean;revision:number}|null>(null);
  async function save(next:boolean) {
    if(pending.current)return false;
    pending.current=true;setBusy(true);setMessage('');
    if(!command.current||command.current.enabled!==next||command.current.revision!==revision)command.current={id:crypto.randomUUID(),enabled:next,revision};
    try {
      const result=await saveCourseQaConfigurationAction(courseId,{commandId:command.current.id,enabled:next,expectedRevision:revision});
      if(!result.success||!result.data){
        setMessage(result.message);
        if(result.code===409){const current=await getCourseByIdAction(courseId);if(current.success&&current.data){setEnabled(current.data.qaEnabled??null);setRevision(current.data.qaConfigurationRevision??0);command.current=null;}}
        return false;
      }
      setEnabled(result.data.qaEnabled);setRevision(result.data.qaConfigurationRevision);command.current=null;setMessage('Đã lưu cài đặt hỏi đáp.');return true;
    }catch{setMessage('Chưa lưu được cài đặt hỏi đáp. Lựa chọn đang nhập vẫn được giữ.');return false;}
    finally{pending.current=false;setBusy(false);}
  }
  return <section className="flex flex-col gap-3 rounded-xl border border-border bg-background/80 p-4" aria-labelledby="course-live-qa-title"><h3 id="course-live-qa-title" className="font-semibold">Cài đặt hỏi đáp (Q&amp;A)</h3>
    <p className="text-sm text-muted-foreground">Áp dụng ngay cho học viên trong mọi phiên bản của khóa học, gồm {contentCount} Content được sử dụng. Cài đặt riêng của Content và các khóa học khác dùng cùng Content vẫn được giữ nguyên.</p>
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-medium">{enabled===null?'Đang theo chính sách của từng phiên bản đã xuất bản':enabled?'Đang tiếp nhận hỏi đáp':'Đang chỉ xem lịch sử hỏi đáp'}</p><Button type="button" variant={enabled===true?'outline':'default'} loading={busy} onClick={()=>{if(enabled===true)setConfirm(true);else void save(true);}}>{enabled===true?'Tắt hỏi đáp':'Bật hỏi đáp'}</Button></div>
    <p className="text-xs text-muted-foreground">Khi tắt, câu hỏi và phản hồi mới sẽ ngừng tiếp nhận. Lịch sử được giữ và có thể tiếp tục khi bật lại. Không cần xuất bản lại khóa học.</p>
    {message?<p role="status" className="text-sm">{message}</p>:null}
    <ConfirmDialog isOpen={confirm} onClose={()=>setConfirm(false)} title="Tắt tiếp nhận hỏi đáp?" message="Học viên sẽ chỉ xem được lịch sử trao đổi. Nội dung và trạng thái câu hỏi được giữ nguyên." confirmLabel="Tắt hỏi đáp" loading={busy} onConfirm={()=>save(false)}/>
  </section>;
}
