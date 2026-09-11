'use client';

import { useEffect, useState } from 'react';
import { BookOpenCheck, GitBranch, Send, ShieldCheck } from 'lucide-react';
import { getAdminGoalPacksAction, getAdminPathVersionsAction, getAdminSkillFrameworkAction, publishGoalPackVersionAction, type AdminGoalPackDto, type AdminPathVersionDto, type AdminSkillFrameworkDto } from '@/app/actions/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
    void Promise.allSettled([getAdminSkillFrameworkAction(), getAdminPathVersionsAction(), getAdminGoalPacksAction()]).then(([frameworkOutcome, pathOutcome, packOutcome]) => {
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
    <div className="workspace-page">
      <div className="workspace-page-header">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Governance</p>
        <h1 className="workspace-page-title">Learning foundation</h1>
        <p className="workspace-page-description">Theo dõi taxonomy, behavioral descriptors, path version và freshness boundary đang được learner sử dụng.</p>
      </div>
      {message && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="status">{message}</p>}
      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="rounded-2xl border-white/60 bg-white/70">
          <CardHeader><div className="flex items-center gap-2 text-primary"><ShieldCheck className="size-5" /><CardTitle>Published skill framework</CardTitle></div><CardDescription>{framework ? `${framework.framework.name} · v${framework.version} · ${framework.skills.length} skills` : 'Chưa có framework published.'}</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {framework?.skills.map((skill) => <details key={skill.key} className="rounded-xl border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-bold">{skill.name} <span className="ml-2 text-xs font-normal text-muted-foreground">{skill.key}</span></summary><div className="mt-3 grid gap-2 sm:grid-cols-2">{skill.descriptors.map((descriptor) => <div key={descriptor.level} className="rounded-lg bg-slate-50 p-2"><p className="text-xs font-bold">Level {descriptor.level} · {descriptor.label}</p><p className="mt-1 text-xs text-muted-foreground">{descriptor.behavior}</p></div>)}</div></details>)}
            {framework && <p className="text-xs text-muted-foreground">Relations: {framework.associations.map((association) => `${association.fromSkillKey} ${association.relationType} ${association.toSkillKey}`).join(' · ') || 'Chưa khai báo'}</p>}
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-white/60 bg-white/70">
          <CardHeader><div className="flex items-center gap-2 text-primary"><GitBranch className="size-5" /><CardTitle>Published path versions</CardTitle></div><CardDescription>Chỉ hiển thị path đã pin framework và course version.</CardDescription></CardHeader>
          <CardContent className="space-y-2">{paths.length === 0 && <p className="text-sm text-muted-foreground">Chưa có published path version.</p>}{paths.map((path) => <div key={path.id} className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-start justify-between gap-3"><p className="text-sm font-bold">{path.title}</p><span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">v{path.version}</span></div><p className="mt-1 text-xs text-muted-foreground">{path.goalId} · framework v{path.frameworkVersion} · {path.items.length} units</p><p className="mt-2 text-[11px] text-muted-foreground">{path.items.map((item) => item.courseVersion ? `${item.courseVersion.title} (${item.courseVersion.status})` : 'Missing course version').join(' · ')}</p></div>)}</CardContent>
        </Card>
      </div>
      <Card className="mt-4 rounded-2xl border-white/60 bg-white/70">
        <CardHeader>
          <div className="flex items-center gap-2 text-primary"><BookOpenCheck className="size-5" /><CardTitle>Goal learning packs</CardTitle></div>
          <CardDescription>Pack version là content container cho goal; publish không thay đổi path, mastery hoặc course completion.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {packs.length === 0 && <p className="text-sm text-muted-foreground">Chưa có goal pack nào.</p>}
          {packs.map((pack) => (
            <div key={pack.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-sm font-bold">{pack.title}</p><p className="mt-1 text-xs text-muted-foreground">{pack.key} · {pack.description || 'Chưa có mô tả'}</p></div>
                <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">{pack.versions.length} version</span>
              </div>
              <div className="mt-3 space-y-2">
                {pack.versions.map((version) => (
                  <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                    <p className="text-xs font-semibold">v{version.version} · {version.goalId} · {version.unitCount} units · {version.status}</p>
                    {version.status === 'DRAFT' && (
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void publishGoalPackVersionAction(version.id).then(async (result) => {
                        setMessage(result.success ? `Đã publish ${pack.key} v${version.version}.` : result.message);
                        if (result.success) await refreshPacks();
                      })}>
                        <Send className="size-3.5" /> Publish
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
