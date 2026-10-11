import type { KnowledgeLearningReference, KnowledgeSource } from '@lms/types';
import { ArrowUpRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const typeLabels = { VIDEO: 'Video', ARTICLE: 'Bài viết', TUTORIAL: 'Hướng dẫn thực hành', DOCUMENTATION: 'Documentation' };
const languageLabel = (language?: string) => language === 'vi' ? 'Tiếng Việt' : language === 'en' ? 'Tiếng Anh' : language;
// Immutable legacy publications predate category metadata. Never present their occupational catalogs as Unit reading.
const legacyFrameworkIds = new Set(['src.esco','src.esco-rights','src.onet','src.onet-rights','src.acm','src.cncf','src.testing','src.nist_ai','src.owasp']);
function timestamp(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const remainder = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}` : `${minutes}:${remainder}`;
}
function learningUrl(source: KnowledgeSource, ref: KnowledgeLearningReference) {
  if (ref.startSeconds === undefined) return source.url;
  const url = new URL(source.url);
  if (/^(?:www\.|m\.)?youtube\.com$/.test(url.hostname) && url.pathname === '/watch'
    || url.hostname === 'youtu.be') url.searchParams.set('t', `${ref.startSeconds}s`);
  return url.toString();
}

export function KnowledgeReferences({ sources, references, headingLevel = 2, graphRevision, unit = true }: {
  sources: KnowledgeSource[];
  references?: KnowledgeLearningReference[];
  headingLevel?: 2 | 3;
  graphRevision?: number;
  unit?: boolean;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const Subheading = headingLevel === 2 ? 'h3' : 'h4';
  const visible = sources.filter(source => !unit || (source.category !== 'FRAMEWORK' && !(source.category === undefined && legacyFrameworkIds.has(source.id))));
  const byId = new Map(visible.map(source => [source.id, source]));
  const learning = (references ?? []).flatMap(ref => {
    const source = byId.get(ref.sourceId);
    return source ? [{ ref, source }] : [];
  });
  const learningIds = new Set(learning.map(({ source }) => source.id));
  const lookup = visible.filter(source => !learningIds.has(source.id));
  if (!visible.length) return null;
  const metadata = (source: KnowledgeSource) => <div className="mt-2 flex flex-wrap gap-2">
    {source.type ? <Badge variant="outline">{typeLabels[source.type]}</Badge> : null}
    {source.language ? <Badge variant="secondary">{languageLabel(source.language)}</Badge> : null}
    {source.durationSeconds ? <span className="text-xs text-muted-foreground">Thời lượng {timestamp(source.durationSeconds)}</span> : null}
  </div>;
  return <section className="space-y-4" aria-label="Nguồn tham khảo">
    <Heading className="text-lg font-bold">Nguồn tham khảo{graphRevision ? <span className="ml-2 text-xs font-normal text-muted-foreground">Graph r{graphRevision}</span> : null}</Heading>
    {learning.length ? <div className="space-y-2">
      <Subheading className="font-semibold">Học thêm để hiểu rõ</Subheading>
      <p className="text-sm text-muted-foreground">Chọn video hoặc hướng dẫn phù hợp khi cần thêm giải thích và ví dụ.</p>
      <ol className="space-y-3">{learning.map(({ ref, source }) => <li key={source.id} className="rounded-lg border p-4">
        <a href={learningUrl(source, ref)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">{source.title}<ArrowUpRight className="size-4 shrink-0" /></a>
        <p className="mt-1 text-xs text-muted-foreground">{source.organization}</p>
        {metadata(source)}
        <p className="mt-2 text-sm leading-relaxed">{ref.supports}</p>
        {ref.section ? <p className="mt-1 text-xs text-muted-foreground">Phần nên học: {ref.section}</p> : null}
        {ref.startSeconds !== undefined ? <p className="mt-1 text-xs text-muted-foreground">Bắt đầu {timestamp(ref.startSeconds)}{ref.endSeconds !== undefined ? ` · đến ${timestamp(ref.endSeconds)}` : ''}</p> : null}
      </li>)}</ol>
    </div> : null}
    {lookup.length ? <div className="space-y-2">
      {learning.length ? <Subheading className="font-semibold">Tra cứu chuyên sâu</Subheading> : null}
      <ul className="space-y-2">{lookup.map(source => <li key={source.id} className="rounded-lg border p-4">
        <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">{source.title}<ArrowUpRight className="size-4 shrink-0" /></a>
        <p className="mt-1 text-xs text-muted-foreground">{source.organization} · {source.version}</p>{metadata(source)}
      </li>)}</ul>
    </div> : null}
  </section>;
}
