'use client';

import { useEffect, useState } from 'react';
import { BookOpenCheck, GitBranch, Send, ShieldCheck } from 'lucide-react';
import {
  getAdminGoalPacksAction,
  getAdminPathVersionsAction,
  getAdminSkillFrameworkAction,
  publishGoalPackVersionAction,
  type AdminGoalPackDto,
  type AdminPathVersionDto,
  type AdminSkillFrameworkDto,
} from '@/app/actions/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';

export default function AdminLearningFoundationPage() {
  const [framework, setFramework] = useState<AdminSkillFrameworkDto | null>(null);
  const [paths, setPaths] = useState<AdminPathVersionDto[]>([]);
  const [packs, setPacks] = useState<AdminGoalPackDto[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshPacks() {
    const result = await getAdminGoalPacksAction();
    if (result.success && result.data) setPacks(result.data);
    else if (!result.success) setMessage(result.message);
  }

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getAdminSkillFrameworkAction(),
      getAdminPathVersionsAction(),
      getAdminGoalPacksAction(),
    ]).then(([frameworkOutcome, pathOutcome, packOutcome]) => {
      if (!active) return;
      if (frameworkOutcome.status === 'fulfilled') {
        if (frameworkOutcome.value.success) setFramework(frameworkOutcome.value.data);
        else setMessage(frameworkOutcome.value.message);
      }
      if (pathOutcome.status === 'fulfilled') {
        if (pathOutcome.value.success && pathOutcome.value.data) setPaths(pathOutcome.value.data);
        else if (!pathOutcome.value.success) setMessage(pathOutcome.value.message);
      }
      if (packOutcome.status === 'fulfilled') {
        if (packOutcome.value.success && packOutcome.value.data) setPacks(packOutcome.value.data);
        else if (!packOutcome.value.success) setMessage(packOutcome.value.message);
      }
    });
    return () => { active = false; };
  }, []);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Khung năng lực & Lộ trình"
        title="Nền tảng học tập"
        description="Theo dõi taxonomy, mô tả hành vi, phiên bản lộ trình và ranh giới nội dung học viên đang tiếp cận."
        variant="workspace"
      />

      {message && (
        <div className="rounded-2xl border border-amber-300/80 bg-amber-50/70 p-4 text-xs font-semibold text-amber-900 shadow-xs" role="status">
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <div className="flex items-center gap-2 text-primary">
              <ShieldCheck className="size-5" />
              <CardTitle className="text-base font-bold text-foreground">Khung kỹ năng đã công bố</CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              {framework ? `${framework.framework.name} · v${framework.version} · ${framework.skills.length} kỹ năng` : 'Chưa có framework nào được công bố.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {framework?.skills.map((skill) => (
              <details key={skill.key} className="rounded-xl border border-white/70 bg-white/60 p-3.5 shadow-xs">
                <summary className="cursor-pointer text-xs font-bold text-foreground">
                  {skill.name} <span className="ml-2 font-mono text-[11px] font-normal text-muted-foreground">{skill.key}</span>
                </summary>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {skill.descriptors.map((descriptor) => (
                    <div key={descriptor.level} className="rounded-lg border border-white/70 bg-white/70 p-2.5 shadow-2xs">
                      <p className="text-[11px] font-bold text-foreground">Cấp độ {descriptor.level} · {descriptor.label}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">{descriptor.behavior}</p>
                    </div>
                  ))}
                </div>
              </details>
            ))}
            {framework && (
              <p className="text-[11px] text-muted-foreground font-mono">
                Quan hệ: {framework.associations.map((association) => `${association.fromSkillKey} ${association.relationType} ${association.toSkillKey}`).join(' · ') || 'Chưa khai báo'}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <div className="flex items-center gap-2 text-primary">
              <GitBranch className="size-5" />
              <CardTitle className="text-base font-bold text-foreground">Phiên bản lộ trình học</CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground">Chỉ hiển thị lộ trình đã ghim framework và phiên bản khóa học.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {paths.length === 0 && <p className="text-xs text-muted-foreground italic">Chưa có phiên bản lộ trình nào.</p>}
            {paths.map((path) => (
              <div key={path.id} className="rounded-xl border border-white/70 bg-white/60 p-3.5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs font-bold text-foreground">{path.title}</p>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">v{path.version}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground font-medium">
                  {path.goalId} · framework v{path.frameworkVersion} · {path.items.length} bài học
                </p>
                <p className="mt-2 text-[10px] font-mono text-muted-foreground/80">
                  {path.items.map((item) => item.courseVersion ? `${item.courseVersion.title} (${item.courseVersion.status})` : 'Chưa có phiên bản').join(' · ')}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <div className="flex items-center gap-2 text-primary">
            <BookOpenCheck className="size-5" />
            <CardTitle className="text-base font-bold text-foreground">Gói học tập theo mục tiêu (Goal Learning Packs)</CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Phiên bản gói là vùng chứa nội dung cho mục tiêu học tập; việc xuất bản không làm thay đổi lộ trình hoặc tiến độ của người học.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          {packs.length === 0 && <p className="text-xs text-muted-foreground italic">Chưa có gói học tập nào.</p>}
          {packs.map((pack) => (
            <div key={pack.id} className="rounded-xl border border-white/70 bg-white/60 p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-foreground">{pack.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{pack.key} · {pack.description || 'Chưa có mô tả'}</p>
                </div>
                <span className="rounded-full bg-white/80 border border-white/80 px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground shadow-2xs">
                  {pack.versions.length} phiên bản
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {pack.versions.map((version) => (
                  <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/70 bg-white/70 px-3 py-2 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-foreground">v{version.version}</p>
                      <span className="text-[11px] text-muted-foreground">· {version.goalId} · {version.unitCount} bài ·</span>
                      <StatusBadge status={version.status} size="sm" />
                    </div>
                    {version.status === 'DRAFT' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-xl h-7 text-xs font-semibold gap-1 bg-white/70 shadow-xs"
                        onClick={() => void publishGoalPackVersionAction(version.id).then(async (result) => {
                          setMessage(result.success ? `Đã xuất bản ${pack.key} v${version.version}.` : result.message);
                          if (result.success) await refreshPacks();
                        })}
                      >
                        <Send className="size-3" /> Xuất bản
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
