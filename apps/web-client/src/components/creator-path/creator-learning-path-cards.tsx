import Link from 'next/link';
import { ArrowRight, BookOpen, Clock3 } from 'lucide-react';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function CreatorLearningPathCards({ paths, headingLevel = 2 }: {
  paths: CreatorLearningPathPublicDto[];
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  return paths.map((path) => (
    <Card key={path.id} className="border-white/70 bg-white/65 shadow-sm">
      <CardContent className="flex h-full flex-col gap-4 p-5">
        <div>
          <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{path.schemaVersion === 2 ? 'Lộ trình Content' : 'Lộ trình lịch sử'}</span>
          <Heading className="mt-3 text-xl font-semibold">{path.title}</Heading>
          <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{path.description || path.goal}</p>
        </div>
        <p className="text-sm">{path.creatorName ? `Bởi ${path.creatorName}` : 'Tác giả Creator'}{path.targetAudience ? ` · ${path.targetAudience}` : ''}</p>
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><BookOpen className="size-3.5" aria-hidden="true" />{path.stages.length} chặng · {path.stages.reduce((total, stage) => total + stage.entries.length, 0)} nội dung</span>
          <span className="inline-flex items-center gap-1"><Clock3 className="size-3.5" aria-hidden="true" />{path.estimatedHours === null ? 'Chưa ước lượng' : `${path.estimatedHours} giờ`}</span>
        </div>
        <Button asChild variant="outline" className="w-full"><Link href={`/creator-paths/${encodeURIComponent(path.slug)}`}>Xem lộ trình <ArrowRight className="ml-2 size-4" aria-hidden="true" /></Link></Button>
      </CardContent>
    </Card>
  ));
}
