import { LearnerWorkspaceShell } from '@/components/dashboard/learner-workspace-shell';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <LearnerWorkspaceShell>{children}</LearnerWorkspaceShell>;
}
