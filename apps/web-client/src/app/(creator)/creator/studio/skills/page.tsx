'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, FileEdit, PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { scheduleTask } from '@/lib/schedule-task';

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
        title="Skill của tôi"
        description="Tạo nội dung kỹ năng chuyên sâu, miễn phí hoặc trả phí. Skill là tài nguyên học độc lập và có thể được ghép snapshot vào Course của bạn."
        variant="workspace"
        actions={<Button onClick={() => router.push('/creator/studio/skills/create')}><PlusCircle className="mr-2 size-4" /> Tạo Skill</Button>}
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
          title="Bạn chưa tạo Skill nào"
          description="Bắt đầu với một Skill, xây dựng chương và bài học trong Studio, rồi kiểm tra điều kiện để tự xuất bản."
          actionLabel="Tạo Skill đầu tiên"
          onAction={() => router.push('/creator/studio/skills/create')}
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
                    {Number(skill.price) > 0 ? `${Number(skill.price).toLocaleString('vi-VN')} đ` : 'Miễn phí'}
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
