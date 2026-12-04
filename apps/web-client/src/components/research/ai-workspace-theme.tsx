'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type AiWorkspaceThemePreference = 'system' | 'light' | 'dark';
export type AiWorkspaceResolvedTheme = 'light' | 'dark';

export const AI_WORKSPACE_THEME_STORAGE_KEY = 'nexedu:ai-workspace:theme';

interface AiWorkspaceThemeContextValue {
  preference: AiWorkspaceThemePreference;
  resolvedTheme: AiWorkspaceResolvedTheme;
  setPreference: (next: AiWorkspaceThemePreference) => void;
  cyclePreference: () => void;
}

const DEFAULT_VALUE: AiWorkspaceThemeContextValue = {
  preference: 'light',
  resolvedTheme: 'light',
  setPreference: () => undefined,
  cyclePreference: () => undefined,
};

const AiWorkspaceThemeContext = createContext<AiWorkspaceThemeContextValue>(DEFAULT_VALUE);

function isThemePreference(value: unknown): value is AiWorkspaceThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

function readStoredPreference(): AiWorkspaceThemePreference {
  if (typeof window === 'undefined') return 'light';
  try {
    const raw = window.localStorage.getItem(AI_WORKSPACE_THEME_STORAGE_KEY);
    return isThemePreference(raw) ? raw : 'light';
  } catch {
    return 'light';
  }
}

function writeStoredPreference(pref: AiWorkspaceThemePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AI_WORKSPACE_THEME_STORAGE_KEY, pref);
  } catch {
    // Ignore storage quota or private-mode errors cleanly.
  }
}

function getSystemTheme(): AiWorkspaceResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Scoped light/dark preference provider for AI Workspace surfaces only (§14.4).
 * Never sets global document.body / html `.dark` class; consumers attach
 * `data-ai-workspace-theme={resolvedTheme}` to workspace, report, portal, and indicator roots.
 */
export function AiWorkspaceThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<AiWorkspaceThemePreference>('light');
  const [systemTheme, setSystemTheme] = useState<AiWorkspaceResolvedTheme>('light');

  useEffect(() => {
    setPreferenceState(readStoredPreference());
    setSystemTheme(getSystemTheme());

    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const setPreference = useCallback((next: AiWorkspaceThemePreference) => {
    setPreferenceState(next);
    writeStoredPreference(next);
  }, []);

  const cyclePreference = useCallback(() => {
    setPreferenceState((prev) => {
      const next: AiWorkspaceThemePreference =
        prev === 'light' ? 'dark' : prev === 'dark' ? 'system' : 'light';
      writeStoredPreference(next);
      return next;
    });
  }, []);

  const resolvedTheme: AiWorkspaceResolvedTheme =
    preference === 'system' ? systemTheme : preference;

  const value = useMemo<AiWorkspaceThemeContextValue>(
    () => ({ preference, resolvedTheme, setPreference, cyclePreference }),
    [preference, resolvedTheme, setPreference, cyclePreference],
  );

  return (
    <AiWorkspaceThemeContext.Provider value={value}>
      {children}
    </AiWorkspaceThemeContext.Provider>
  );
}

export function useAiWorkspaceTheme(): AiWorkspaceThemeContextValue {
  return useContext(AiWorkspaceThemeContext);
}

export const AI_WORKSPACE_THEME_LABELS: Record<AiWorkspaceThemePreference, string> = {
  light: 'Sáng',
  dark: 'Tối',
  system: 'Hệ thống',
};
