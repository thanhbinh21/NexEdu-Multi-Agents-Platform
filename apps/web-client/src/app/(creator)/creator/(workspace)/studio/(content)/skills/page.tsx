'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, FileEdit } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { scheduleTask } from '@/lib/schedule-task';
import { formatVnd } from '@/lib/format';

export default function CreatorSkillsPage() {
  const router = useRouter();
  const [skills, setSkills] = useState<CourseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSkills = async () => {
    setLoading(true);
    const result = await getInstructorCoursesAction();
    if (!result.success || !result.data) {
      setError(result.message || 'Không thể tải danh sách Skill.');
      setLoading(false);
      return;
    }
    setSkills(result.data.filter((course) => course.creatorResourceKind === 'SKILL'));
    setError('');
    setLoading(false);
  };

  useEffect(() => scheduleTask(() => void loadSkills()), []);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Creator Studio"
        title="Skills cũ"
        description="Mở và duy trì Skill Creator đã tạo trước đây. Nội dung Creator mới được tạo dưới dạng Content."
        variant="workspace"
        actions={<Button onClick={() => router.push('/creator/studio/contents/create')}>Tạo Content</Button>}
      />

      {loading && <LoadingState title="Đang tải Skill..." />}
      {!loading && error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50/60 p-4 text-sm text-amber-900" role="alert">
          <span>{error}</span>
          <Button type="button" variant="outline" onClick={() => void loadSkills()}>Thử tải lại</Button>
        </div>
      )}
      {!loading && !error && skills.length === 0 && (
        <EmptyState
          icon={BookOpen}
          title="Bạn chưa có Skill cũ"
          description="Tạo bài học mới dưới dạng Content, rồi ghép các Content đã xuất bản vào Lộ trình Creator."
          actionLabel="Tạo Content"
          onAction={() => router.push('/creator/studio/contents/create')}
        />
      )}
      {!loading && !error && skills.length > 0 && (
        <div className="space-y-3">
          {skills.map((skill) => (
            <Card key={skill.id} className="glass-panel rounded-2xl border-white/70">
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-bold text-foreground">{skill.title}</h2>
                    <StatusBadge status={skill.status || 'DRAFT'} size="sm" />
                  </div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{skill.description || 'Chưa có phần tóm tắt.'}</p>
                  <p className="text-xs font-medium text-muted-foreground">
                    {(skill.activeVersionNumber ? `Bản ${skill.activeVersionNumber} · ` : '')}
                    {formatVnd(skill.price, { freeLabel: 'Miễn phí' })}
                    {' · '}{skill.totalLessons} bài học
                  </p>
                </div>
                <Button type="button" variant="outline" className="shrink-0" onClick={() => router.push(`/creator/studio/skills/${skill.id}`)}>
                  <FileEdit className="mr-2 size-4" /> Mở Studio
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
