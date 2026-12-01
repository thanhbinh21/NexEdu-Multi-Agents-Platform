'use client';

import { useEffect, useRef } from 'react';
import { forceRefreshSessionAction, refreshSessionIfNeededAction } from '@/app/actions/auth';
import { useAppDispatch, useAppSelector, useAppStore } from '@/lib/redux/hooks';
import { setLoading } from '@/lib/redux/authSlice';
import { refreshAuthSessionIfCurrent, restoreSessionIfCurrent } from './auth-session-restore';

export default function AuthSessionBootstrap() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const { isAuthenticated, accessTokenExpiresAt } = useAppSelector((state) => state.auth);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) {
      return;
    }

    if (isAuthenticated) {
      dispatch(setLoading(false));
      return;
    }

    initializedRef.current = true;

    void restoreSessionIfCurrent(store, refreshSessionIfNeededAction);
  }, [dispatch, isAuthenticated, store]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const delay = accessTokenExpiresAt
      ? Math.max(0, accessTokenExpiresAt - Date.now() - 60_000)
      : 0;
    const timer = setTimeout(() => {
      void refreshAuthSessionIfCurrent(store, forceRefreshSessionAction);
    }, delay);
    return () => clearTimeout(timer);
  }, [accessTokenExpiresAt, isAuthenticated, store]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const refreshIfNearExpiry = () => {
      if (!accessTokenExpiresAt || accessTokenExpiresAt <= Date.now() + 60_000) {
        void refreshAuthSessionIfCurrent(store, forceRefreshSessionAction);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshIfNearExpiry();
    };
    window.addEventListener('focus', refreshIfNearExpiry);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', refreshIfNearExpiry);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [accessTokenExpiresAt, isAuthenticated, store]);

  return null;
}
