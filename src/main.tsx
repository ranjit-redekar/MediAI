import { ConnectionsProvider } from './context/ConnectionsProvider';
import { OperationsProvider } from './context/OperationsProvider';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { ThemeProvider } from './context/ThemeProvider';
import { DEFAULT_THEME, THEMES } from './context/ThemeContext.tsx';
import { ToastProvider } from './context/ToastProvider';
import { ClinicalProviders } from './context/ClinicalProviders';
import { SessionProvider } from './context/SessionProvider.tsx';

// Apply the saved theme before first paint to avoid a flash.
const stored = typeof window !== 'undefined' ? localStorage.getItem('mediai-theme') : null;
// A theme removed since it was saved (e.g. "midnight") falls back instead of flashing unstyled.
const savedTheme = stored && THEMES.some(t => t.id === stored) ? stored : DEFAULT_THEME;
document.documentElement.setAttribute('data-theme', savedTheme);
document.body.setAttribute('data-theme', savedTheme);
document.body.classList.toggle('is-light', savedTheme === 'light');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ToastProvider>
        <SessionProvider>
          <ConnectionsProvider>
            <ClinicalProviders>
              <OperationsProvider>
                <App />
              </OperationsProvider>
            </ClinicalProviders>
          </ConnectionsProvider>
        </SessionProvider>
      </ToastProvider>
    </ThemeProvider>
  </StrictMode>
);
