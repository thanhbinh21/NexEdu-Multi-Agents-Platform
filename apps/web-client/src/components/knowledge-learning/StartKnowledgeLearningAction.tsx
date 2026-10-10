import { ArrowRight, BookOpenCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function StartKnowledgeLearningAction({ nodeId }: { nodeId: string }) {
  // A document navigation prevents pending Unit-review Server Actions from
  // restoring the previous route during the handoff to the path composer.
  return <Button asChild><a href={`/dashboard/knowledge-paths?entryNodeId=${encodeURIComponent(nodeId)}`}><BookOpenCheck />Tạo lộ trình từ đây<ArrowRight /></a></Button>;
}
