import { createContext, useContext } from 'react';

export interface ThemeDef {
  id: string;
  name: string;
  isDark: boolean;
  /** [background, primary, accent] used for the picker swatch */
  swatch: [string, string, string];
}

export const THEMES: ThemeDef[] = [
  { id: 'dark',     name: 'Dark',   isDark: true,  swatch: ['#070b16', '#6366f1', '#8b5cf6'] },
  { id: 'light',    name: 'Light',    isDark: false, swatch: ['#e7ebf3', '#6366f1', '#8b5cf6'] },
];



/** Light is the default: a hospital console is read under ward lighting. */
export const DEFAULT_THEME = 'light';


export interface ThemeContextValue {
  theme: string;
  themes: ThemeDef[];
  isDark: boolean;
  setTheme: (id: string) => void;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
};
