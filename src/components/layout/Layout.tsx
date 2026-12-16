import { GettingStarted } from '../setup/GettingStarted';
import {MobileNav} from './MobileNav';
import { useClinicalState, useClinicalStore } from '../../context/clinical';
import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useMatch } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { Copilot } from '../ai/Copilot';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { CommandPalette } from './command/CommandPalette';
import { useTheme } from '../../context/ThemeContext';

import { RoleGuard } from './RoleGuard';
import { useSession } from '../../context/SessionContext';
import { isDemo } from '../../lib/supabase';

export const Layout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarCompact, setIsSidebarCompact] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const { isDark, toggleTheme } = useTheme();

  const { loaded, error, saving } = useClinicalState();
  const store = useClinicalStore();
  const { signOut, role, session, workspaceId } = useSession();
  const { pathname, key } = useLocation();
  const scope = JSON.stringify([key, workspaceId, session?.signedInAt, role.id]);
  const staff = role.shell === 'admin';
  const mainRef = useRef<HTMLElement>(null);
  // Keep the patient banner pinned inside main, below the app toolbar.
  const patientPage = useMatch('/patients/:id');
  const viewingPatient = patientPage && patientPage.params.id !== 'new';

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!document.querySelector('dialog[open], [role=dialog][aria-modal=true]:not([inert])')) setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Each route change starts at the top of the content area, not wherever the
  // previous page happened to be scrolled to.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);

  return (
    <div className="flex min-h-screen">
      <a href="#main-content" className="skip-link">Skip to main content</a>

      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        isCompact={isSidebarCompact}
        onToggleCompact={() => setIsSidebarCompact(prev => !prev)}
      />

      <div className={`flex-1 flex flex-col min-w-0 ${viewingPatient ? 'h-dvh' : ''}`}>
        <Header
          onMenuClick={() => setSidebarOpen(true)}
          onOpenCommand={() => setCommandOpen(true)}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onLogout={signOut}
          identity={JSON.stringify([workspaceId,session?.signedInAt,role.id])}
        />

        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-4 sm:p-6 pb-24 sm:pb-24 overflow-y-auto focus:outline-none"
        >
          {!isDemo && (
            <div role="status" className="mb-4 flex justify-between text-xs text-app-muted">
              <span>{error || (saving ? 'Saving changes…' : loaded ? 'Hospital records' : 'Loading records…')}</span>
              <button disabled={saving} onClick={() => void store.refresh()} className="focus-ring">Refresh records</button>
            </div>
          )}
          <div className="animate-fade-in">
            {staff && <GettingStarted/>}
            <RoleGuard>
              {(isDemo || loaded) && <Outlet />}
            </RoleGuard>
          </div>
        </main>
      </div>

      {staff && <MobileNav/>}
      {staff && !commandOpen && !sidebarOpen && <CopilotLauncher key={scope} />}
      <CommandPalette isOpen={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
};

// Remount on navigation or session changes so Back never reopens an old chat.
function CopilotLauncher() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label="Open MediAI Copilot" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen(true)}
        className="fixed z-30 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] right-2 sm:bottom-6 sm:right-6 rounded-full h-12 px-3.5 sm:px-5 inline-flex gap-2 items-center bg-gradient-to-br from-indigo-600 to-violet-700 text-[color:var(--primary-contrast)] shadow-lg shadow-indigo-600/25 transition-transform motion-safe:hover:-translate-y-1 focus-ring">
        <Sparkles className="w-5 h-5" /><span className="hidden sm:inline text-sm font-semibold">Copilot</span>
      </button>
      {open && <Copilot close={() => setOpen(false)} />}
    </>
  );
}
