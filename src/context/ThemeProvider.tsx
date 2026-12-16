import React, { useEffect, useMemo, useState } from 'react';

import { DEFAULT_THEME, THEMES, ThemeContext, type ThemeContextValue } from './ThemeContext';
const THEME_IDS = THEMES.map(t => t.id);
const STORAGE_KEY = 'mediai-theme';

function applyTheme(id: string) {
  if (typeof document === 'undefined') return;
  const def = THEMES.find(t => t.id === id) ?? THEMES.find(t => t.id === DEFAULT_THEME)!;
  document.documentElement.setAttribute('data-theme', def.id);
  document.body.setAttribute('data-theme', def.id);
  document.body.classList.toggle('is-light', !def.isDark);
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_THEME;
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved && THEME_IDS.includes(saved) ? saved : DEFAULT_THEME;
  });

  useEffect(() => {
    applyTheme(theme);
    try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* ignore */ }
  }, [theme]);

  const setTheme = (id: string) => {
    if (THEME_IDS.includes(id)) setThemeState(id);
  };

  const isDark = THEMES.find(t => t.id === theme)?.isDark ?? false;

  // Quick toggle: jump between the current dark theme and Light.
  const toggleTheme = () => setThemeState(prev => (prev === 'light' ? 'dark' : 'light'));

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, themes: THEMES, isDark, setTheme, toggleTheme }),
    [theme, isDark]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

