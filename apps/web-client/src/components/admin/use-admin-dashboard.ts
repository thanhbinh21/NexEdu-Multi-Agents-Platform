'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getAdminUserStats } from '@/app/actions/admin/users';
import { getAdminCourseStats } from '@/app/actions/admin/courses';
import { listAdminCreatorPaths } from '@/app/actions/admin/creator-paths';
import { getAdminPilotMetricsAction, getAdminSupportMetricsAction } from '@/app/actions/admin/metrics';
import { getAdminSupportTicketsAction } from '@/app/actions/support/support';

export interface DashboardResource<T> {
  data: T | null;
  loading: boolean;
  error: boolean;
  loadedAt: string | null;
  reload: () => Promise<void>;
}

export function dashboardData<T>(response: { success: boolean; data: T | null }): T {
  if (!response.success || response.data === null) throw new Error('Dashboard data unavailable');
  return response.data;
}

export function useDashboardResource<T>(load: () => Promise<T>): DashboardResource<T> {
  const [state, setState] = useState<Omit<DashboardResource<T>, 'reload'> & { source: typeof load }>({
    data: null, loading: true, error: false, loadedAt: null, source: load,
  });
  const request = useRef(0);
  const fetchResource = useCallback(() => {
    const current = ++request.current;
    return Promise.resolve().then(load).then(
      (data) => {
        if (request.current === current) {
          setState({ data, loading: false, error: false, loadedAt: new Date().toISOString(), source: load });
        }
      },
      () => {
        if (request.current === current) {
          setState({ data: null, loading: false, error: true, loadedAt: null, source: load });
        }
      },
    );
  }, [load]);
  const reload = useCallback(async () => {
    setState({ data: null, loading: true, error: false, loadedAt: null, source: load });
    await fetchResource();
  }, [fetchResource, load]);

  useEffect(() => {
    void fetchResource();
    return () => { request.current += 1; };
  }, [fetchResource]);

  return state.source === load ? { ...state, reload } : { data: null, loading: true, error: false, loadedAt: null, reload };
}

const loadUsers = async () => dashboardData(await getAdminUserStats());
const loadCourses = async () => dashboardData(await getAdminCourseStats());
const loadPaths = async () => dashboardData(await listAdminCreatorPaths({ page: 1, limit: 1 }));
const loadFeedback = async () => dashboardData(await listAdminCreatorPaths({ page: 1, limit: 1, feedbackStatus: 'WAITING_ADMIN' }));
const loadPilot = async () => dashboardData(await getAdminPilotMetricsAction());
const loadSupportMetrics = async () => dashboardData(await getAdminSupportMetricsAction());
const loadSupport = async () => {
  const [open, inProgress] = await Promise.all([
    getAdminSupportTicketsAction({ page: 1, limit: 1, status: 'OPEN' }),
    getAdminSupportTicketsAction({ page: 1, limit: 1, status: 'IN_PROGRESS' }),
  ]);
  return { open: dashboardData(open).pagination.total, inProgress: dashboardData(inProgress).pagination.total };
};

export function useAdminDashboard() {
  const users = useDashboardResource(loadUsers);
  const courses = useDashboardResource(loadCourses);
  const paths = useDashboardResource(loadPaths);
  const feedback = useDashboardResource(loadFeedback);
  const support = useDashboardResource(loadSupport);
  const pilot = useDashboardResource(loadPilot);
  const supportMetrics = useDashboardResource(loadSupportMetrics);

  return { users, courses, paths, feedback, support, pilot, supportMetrics };
}
