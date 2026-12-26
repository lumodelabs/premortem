'use client';
import { useCallback, useEffect, useState } from 'react';
import { themeKey } from './theme-script';

export type Theme = 'light' | 'dark';

/** Light by default. The choice is kept in the browser and shared by the front page and the app. */
export function useTheme() {
  const [theme, set] = useState<Theme>('light');
  useEffect(() => { set(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'); }, []);
  const change = useCallback((t: Theme) => {
    set(t);
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(themeKey, t); } catch { /* private mode */ }
  }, []);
  return [theme, change] as const;
}
