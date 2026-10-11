'use client';
import { useEffect,useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { RoadmapProgressHistory } from '@lms/types';
import { Button } from '@/components/ui/button';
import { useAppSelector } from '@/lib/redux/hooks';
import { loadRoadmapHistory } from './progress-client';
export function RoadmapContinue(){
 const actor=useAppSelector(state=>state.auth.user?.id);
 const loading=useAppSelector(state=>state.auth.isLoading);
 const [history,setHistory]=useState<{actor:string;data:RoadmapProgressHistory}|null>(null);
 const [error,setError]=useState(false);const [retry,setRetry]=useState(0);
 useEffect(()=>{if(loading||!actor)return;let active=true;loadRoadmapHistory(actor).then(result=>{if(!active)return;if(result.success&&result.data){setError(false);setHistory({actor,data:result.data});}else setError(true);}).catch(()=>{if(active)setError(true);});return()=>{active=false;};},[actor,loading,retry]);
 if(!actor||loading)return null;
 const entries=history?.actor===actor?history.data.entries:[];
 return <section id="roadmap-continue" role="region" aria-label="Tiếp tục học Roadmap" className="flex flex-col gap-5">
 <div className="flex flex-col gap-2"><h2 className="text-h2">Tiếp tục nơi bạn đã dừng</h2><p className="text-sm text-muted-foreground">Các roadmap gần đây của tài khoản này. Vị trí bạn lưu luôn có thể mở, kể cả khi chưa chọn nhánh.</p></div>
 {error?<div className="flex flex-col items-start gap-3"><p className="text-sm">Chưa tải được lịch sử học. Bạn vẫn có thể khám phá roadmap.</p><Button variant="outline" onClick={()=>{setError(false);setRetry(n=>n+1);}}>Tải lại lịch sử</Button></div>:!history?<p role="status">Đang tải lịch sử học…</p>:entries.length?<ul className="divide-y divide-border">{entries.map(entry=>{
 const params=new URLSearchParams();const item=entry.nextItemId??entry.cursorItemId;if(item)params.set('item',item);for(const [key,value]of Object.entries(entry.choices))params.set('choice.'+key,value);
 return <li key={entry.roadmapId} className="py-4"><Link href={'/roadmaps/'+entry.slug+(params.size?'?'+params.toString():'')} className="flex min-h-11 items-center justify-between gap-4 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="flex flex-col gap-2"><span className="font-semibold text-primary">{entry.title}</span><span className="text-sm text-muted-foreground">{entry.summary.requiredCompleted}/{entry.summary.requiredTotal} chủ đề cốt lõi{entry.summary.unresolvedRequiredChoices.length?' · Chưa chọn đủ hướng học':''} · {entry.nextItemId?'Tiếp tục học':entry.cursorItemId?'Mở vị trí đã lưu':'Xem roadmap'}</span><time className="text-xs text-muted-foreground" dateTime={entry.updatedAt}>{new Date(entry.updatedAt).toLocaleString('vi-VN')}</time></span><ArrowRight className="size-5 shrink-0 text-primary" aria-hidden="true"/></Link>{entry.cursorItemId&&entry.cursorItemId!==entry.nextItemId&&<Link className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4" href={'/roadmaps/'+entry.slug+'?'+new URLSearchParams({...Object.fromEntries(params),item:entry.cursorItemId}).toString()}>Quay lại vị trí đã lưu</Link>}</li>;
 })}</ul>:<p className="text-sm text-muted-foreground">Chưa có roadmap đã lưu. Mở một chủ đề và lưu tiến độ để bắt đầu.</p>}
 </section>;
}
