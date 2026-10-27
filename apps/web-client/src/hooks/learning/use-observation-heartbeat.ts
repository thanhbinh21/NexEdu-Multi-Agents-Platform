'use client';

import { useEffect, useRef } from 'react';
import { recordHeartbeatAction, recordExposureAction } from '@/app/actions/learning';

export interface UseObservationHeartbeatOptions {
  targetType: 'UNIT' | 'PRACTICAL_TASK' | 'RETRIEVAL' | 'PRACTICAL_REVIEW';
  targetId: string;
  goalPlanId?: string;
  unitKey?: string;
  packVersionId?: string;
  enabled?: boolean;
}

const HEARTBEAT_INTERVAL_MS = 30_000;
const INTERACTION_WINDOW_MS = 60_000;
const MAX_CONSECUTIVE_FAILURES = 3;

export function useObservationHeartbeat({
  targetType,
  targetId,
  goalPlanId,
  unitKey,
  packVersionId,
  enabled = true,
}: UseObservationHeartbeatOptions) {
  const lastInteractedAtRef = useRef<number>(0);
  const consecutiveFailuresRef = useRef<number>(0);
  const sessionIdRef = useRef<string>('');

  useEffect(() => {
    lastInteractedAtRef.current = Date.now();
    sessionIdRef.current = `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }, []);

  // Track user interaction and online recovery (18-A2, R18-05)
  useEffect(() => {
    if (!enabled || !targetId) return;

    let throttleTimer: NodeJS.Timeout | null = null;
    const handleActivity = () => {
      // User active activity resets failure breaker to allow retry when connection resumes
      consecutiveFailuresRef.current = 0;
      if (throttleTimer) return;
      throttleTimer = setTimeout(() => {
        lastInteractedAtRef.current = Date.now();
        throttleTimer = null;
      }, 1000);
    };

    const handleOnline = () => {
      consecutiveFailuresRef.current = 0;
      lastInteractedAtRef.current = Date.now();
    };

    window.addEventListener('mousemove', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    window.addEventListener('scroll', handleActivity, { passive: true });
    window.addEventListener('touchstart', handleActivity, { passive: true });
    window.addEventListener('online', handleOnline, { passive: true });

    return () => {
      if (throttleTimer) clearTimeout(throttleTimer);
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('scroll', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('online', handleOnline);
    };
  }, [enabled, targetId]);

  // Record content exposure once on render/mount
  useEffect(() => {
    if (!enabled || !targetId) return;
    if (targetType === 'PRACTICAL_REVIEW') return; // Review queue does not count as learner content exposure

    void recordExposureAction({
      targetType,
      targetId,
      goalPlanId,
      packVersionId,
      unitKey,
      renderedAt: new Date().toISOString(),
    }).catch(() => {
      // Non-fatal telemetry error
    });
  }, [enabled, targetType, targetId, goalPlanId, packVersionId, unitKey]);

  // Send periodic 30-second heartbeat
  useEffect(() => {
    if (!enabled || !targetId) return;

    const intervalId = setInterval(() => {
      // Circuit breaker: stop flooding if consecutive failures exceed threshold
      if (consecutiveFailuresRef.current >= MAX_CONSECUTIVE_FAILURES) {
        return;
      }

      const isVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
      const isInteracted = Date.now() - lastInteractedAtRef.current < INTERACTION_WINDOW_MS;

      // Only send if tab is visible and interacted within last 60s
      if (!isVisible || !isInteracted) {
        return;
      }

      void recordHeartbeatAction({
        targetType,
        targetId,
        goalPlanId,
        activeSeconds: 30,
        visible: isVisible,
        interacted: isInteracted,
        clientTimestamp: new Date().toISOString(),
        clientSessionId: sessionIdRef.current || 'session-pending',
        clientOperationId: `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      })
        .then((res) => {
          if (res.success) {
            consecutiveFailuresRef.current = 0;
          } else {
            consecutiveFailuresRef.current += 1;
          }
        })
        .catch(() => {
          consecutiveFailuresRef.current += 1;
        });
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [enabled, targetType, targetId, goalPlanId]);
}
