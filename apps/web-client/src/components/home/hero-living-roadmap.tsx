'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Code2, Layers, Server, Terminal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useHydrated } from '@/hooks/use-hydrated';
import type { HeroRoadmapPreview } from './hero-roadmap-preview';

const TRACK_LABELS: Record<string, { label: string; icon: typeof Server }> = {
  backend: { label: 'Backend', icon: Server },
  frontend: { label: 'Frontend', icon: Code2 },
  devops: { label: 'DevOps', icon: Terminal },
  'ai-ml-engineer': { label: 'AI / ML', icon: Layers },
};

export function HeroLivingRoadmap({ tracks }: { tracks: HeroRoadmapPreview[] }) {
  const hydrated = useHydrated();
  const [trackIndex, setTrackIndex] = useState(0);
  const [topicIndex, setTopicIndex] = useState(0);
  const track = tracks[trackIndex] ?? tracks[0];
  const topic = track?.topics[topicIndex] ?? track?.topics[0];

  if (!track || !topic) {
    return (
      <div className="flex min-h-80 flex-col items-start justify-center gap-5 rounded-2xl bg-muted/60 p-8">
        <BookOpen className="size-8 text-primary" aria-hidden="true" />
        <p className="max-w-sm text-xl font-medium">Mỗi hướng đi bắt đầu từ những kiến thức nền tảng</p>
        <Button asChild variant="outline"><Link href="/roadmaps">Khám phá danh mục lộ trình<ArrowRight aria-hidden="true" /></Link></Button>
      </div>
    );
  }

  return (
    <div className="home-roadmap-preview" aria-label="Đọc thử lộ trình từ Catalog NexEdu">
      <div className="home-preview-tracks" role="group" aria-label="Chọn định hướng công nghệ">
        {tracks.map((entry, index) => {
          const { label, icon: Icon } = TRACK_LABELS[entry.id] ?? { label: entry.title, icon: BookOpen };
          return (
            <button type="button" key={entry.id} disabled={!hydrated} aria-pressed={index === trackIndex}
              onClick={() => { setTrackIndex(index); setTopicIndex(0); }}
              className={cn('home-track-button', index === trackIndex && 'is-selected')}>
              <Icon className="size-4" aria-hidden="true" />{label}
            </button>
          );
        })}
      </div>

      <div className="home-preview-body">
        <div className="home-preview-heading">
          <p>{track.title}</p>
          <span>{track.topicCount} chủ đề</span>
        </div>
        <div className="home-knowledge-map" role="group" aria-label="Chọn chủ đề đọc thử">
            {track.topics.map((entry, index) => (
              <button type="button" key={entry.id} disabled={!hydrated} aria-pressed={entry.id === topic.id}
                onClick={() => setTopicIndex(index)}
                className={cn('home-map-topic', entry.id === topic.id && 'is-selected')}>
                <span className="home-map-node" aria-hidden="true">{index + 1}</span>
                <span className="home-map-topic-title">{entry.title}</span>
              </button>
            ))}
          </div>
          <div className="home-topic-detail" aria-live="polite" aria-atomic="true">
            <div><span className="home-topic-group">{topic.group}</span>
            <h2>{topic.title}</h2>
            <p>{topic.summary}</p></div>
            <Link href={`/roadmaps/${encodeURIComponent(track.id)}/items/${encodeURIComponent(topic.id)}`}
              className="home-text-link">
              Đọc chủ đề này<ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        <div className="home-preview-footer">
          <span>Chọn chủ đề để đọc thử</span>
          <Link href={`/roadmaps/${encodeURIComponent(track.id)}`} className="home-text-link">
            Mở lộ trình<ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
