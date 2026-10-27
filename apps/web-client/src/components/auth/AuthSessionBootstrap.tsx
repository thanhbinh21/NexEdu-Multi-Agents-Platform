'use client';

import { useEffect, useRef } from 'react';
import { restoreSessionAction } from '@/app/actions/auth';
import { useAppDispatch, useAppSelector, useAppStore } from '@/lib/redux/hooks';
import { setLoading } from '@/lib/redux/authSlice';
import { restoreSessionIfCurrent } from './auth-session-restore';

export default function AuthSessionBootstrap() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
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

    void restoreSessionIfCurrent(store, restoreSessionAction);
  }, [dispatch, isAuthenticated, store]);

  return null;
}
