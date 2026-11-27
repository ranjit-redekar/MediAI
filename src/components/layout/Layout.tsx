import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { CommandPalette } from './command/CommandPalette';
import { useTheme } from '../../context/ThemeContext';
import { useAIActions } from '../../context/AIActionsContext';
import { RoleGuard } from './RoleGuard';
import { useSession } from '../../context/SessionContext';
import { isDemo } from '../../lib/supabase';

export const Layout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarCompact, setIsSidebarCompact] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const { isDark, toggleTheme } = useTheme();
  const { pending } = useAIActions();
  const { signOut } = useSession();
  const mainRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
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

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          onMenuClick={() => setSidebarOpen(true)}
          onOpenCommand={() => setCommandOpen(true)}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onLogout={signOut}
          taskCount={pending.length}
        />

        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-4 sm:p-6 overflow-y-auto focus:outline-none"
        >
          {/* ponytail: until clinical tables exist, a real hospital sees sample records; say so on every screen. */}
          {!isDemo && (
            <p role="note" className="mb-4 px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs font-medium text-app">
              Patients, appointments, lab, pharmacy and billing records shown here are sample data, not your hospital's.
              Don't enter real patient information yet. Accounts, invites, AI instructions and AI drafts are real.
            </p>
          )}
          <div className="animate-fade-in">
            <RoleGuard>
              <Outlet />
            </RoleGuard>
          </div>
        </main>
      </div>

      <CommandPalette isOpen={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
};
