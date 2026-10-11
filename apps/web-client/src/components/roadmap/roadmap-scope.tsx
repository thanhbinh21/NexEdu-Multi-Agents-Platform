import type {Roadmap} from '@lms/types';
export function RoadmapScopeNotice({roadmap}:{roadmap:Roadmap}) {
  return <section aria-label="Phạm vi hỗ trợ" className="space-y-2 border-l-2 border-primary pl-4 text-sm">
    <p className="font-medium">{roadmap.status==='SUPPORTED'?'Đã hỗ trợ':'Bản xem trước'}{roadmap.status==='PREVIEW'?' · Chưa cam kết đầy đủ coverage.':''}</p>
    <p>{roadmap.scope.audience}</p>
    <p>Trong phạm vi: {roadmap.scope.inScope.join('; ')}</p>
    <p>Ngoài phạm vi: {roadmap.scope.outOfScope.join('; ')}</p>
    {roadmap.scope.entryAssumptions.length>0&&<p>Kiến thức đầu vào: {roadmap.scope.entryAssumptions.join('; ')}</p>}
  </section>;
}
