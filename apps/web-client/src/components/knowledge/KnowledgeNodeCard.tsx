import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { KnowledgeNodeView } from '@lms/types';
import { KNOWLEDGE_KIND_LABELS } from './knowledge-labels';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { withNestedReturnIntent } from '@/lib/return-intent';

export function KnowledgeNodeCard({ node, returnTo }: { node: KnowledgeNodeView; returnTo?: string }) {
  return (
    <Card className="flex h-full flex-col border-white/70 bg-white/75 shadow-sm">
      <CardHeader className="gap-3 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{KNOWLEDGE_KIND_LABELS[node.kind]}</Badge>
          {node.technologies.slice(0, 3).map((technology) => <Badge key={technology} variant="outline">{technology}</Badge>)}
        </div>
        <CardTitle className="text-lg leading-snug">{node.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex-1">
        <p className="line-clamp-4 text-sm leading-relaxed text-muted-foreground">{node.summary}</p>
        {node.kind === 'UNIT' && node.content ? (
          <p className="mt-3 text-xs font-semibold text-primary">{node.content.coreIdeas.length} ý trọng tâm · {node.content.reviewQuestions.length} câu hỏi ôn tập</p>
        ) : null}
      </CardContent>
      <CardFooter className="pt-0">
        <Link href={withNestedReturnIntent(`/knowledge/${encodeURIComponent(node.id)}`, returnTo)} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
          Xem nội dung <ArrowUpRight aria-hidden="true" />
        </Link>
      </CardFooter>
    </Card>
  );
}
