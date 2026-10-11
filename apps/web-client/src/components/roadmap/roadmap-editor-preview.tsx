import type {RoadmapDataset} from '@lms/types';
export function RoadmapEditorPreview({collection,row,dataset}:{collection:string;row:object;dataset:RoadmapDataset}){
  const value=row as Record<string,any>;
  return <aside aria-label="Bản xem trước" className="min-w-0 space-y-3 border-t pt-4 lg:border-t-0 lg:border-l lg:pl-5"><h3 className="font-semibold">Bản xem trước</h3><h4>{value.title??value.id}</h4><p className="text-sm text-muted-foreground">{value.summary??value.description??value.supports??value.useBasis}</p>
    {collection==='items'&&<><p>{value.content.scope}</p>{value.content.outcomes.map((o:any)=><p key={o.id} className="text-sm">{o.description}</p>)}{value.content.coreIdeas.map((i:any)=><section key={i.id} className="space-y-2 border-t pt-3"><h5 className="font-medium">{i.title}</h5><p className="whitespace-pre-line text-sm">{i.explanation}</p><p className="text-xs text-muted-foreground">{i.sourceIds.map((id:string)=>dataset.sources.find(s=>s.id===id)?.title??id).join('; ')}</p></section>)}</>}
    {collection==='roadmaps'&&<>{[...value.placements].sort((a,b)=>a.order-b.order).map(p=><p key={p.id} className="text-sm">{p.order+1}. {dataset.items.find(i=>i.id===p.itemId)?.title??p.itemId} · {p.importance}{p.branchId?` · ${p.branchId}`:''}</p>)}{value.coverageManifest.requirements.map((r:any)=><p key={r.id} className="text-xs">{r.topic} · {r.status}</p>)}</>}
    {value.url&&<p className="break-all text-sm">{value.url}</p>}
  </aside>;
}
