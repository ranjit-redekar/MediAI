import { useEffect, useState, useRef } from 'react';
import { useSession } from '../../context/SessionContext';
import { GlassModal } from '../ui/GlassModal';
const timeout = 15 * 60000;
export function SessionWatch() {
  const { signOut, isDemo } = useSession();
  const [expired, expire] = useState(false);
  const [warning, show] = useState(false);
  const [offline, set] = useState(!navigator.onLine);
  const last = useRef(0);
  const logout = useRef(signOut);
  useEffect(() => {
    logout.current = signOut;
  }, [signOut]);
  useEffect(() => {
    if (isDemo) return;
    last.current = Date.now();
    const check = () => {
      const idle = Date.now() - last.current;
      if (idle >= timeout) {
        clearInterval(timer);
        expire(true);
        logout.current();
        return;
      }
      if (idle >= timeout - 60000) show(true);
    };
    const reset = () => {
      if (Date.now() - last.current >= timeout - 60000) {
        check();
        return;
      }
      last.current = Date.now();
    };
    const network = () => set(!navigator.onLine);
    const timer = setInterval(check, 5000);
    const events = ['keydown', 'pointerdown', 'wheel', 'touchstart'];
    events.forEach((x) => window.addEventListener(x, reset));
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      events.forEach((x) => window.removeEventListener(x, reset));
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, [isDemo]);
  function stay() {
    if (Date.now() - last.current >= timeout) {
      expire(true);
      signOut();
      return;
    }
    last.current = Date.now();
    show(false);
  }
  if (isDemo) return null;
  if (expired)
    return (
      <div role="alert" className="fixed inset-0 z-[200] grid place-items-center bg-[var(--app-bg)]">
        Session expired · Signing out…
      </div>
    );
  return (
    <>
      {offline && (
        <div
          role="alert"
          className="fixed top-1 z-[90] left-1/2 -translate-x-1/2 bg-amber-200 text-slate-900 rounded-lg py-2 px-4 text-sm"
        >
          Offline · Changes cannot be saved
        </div>
      )}
      {warning && (
        <GlassModal isOpen title="Still working?" onClose={stay}>
          <p>You'll be signed out within a minute due to inactivity.</p>
          <button className="ops-pill mt-4" onClick={stay}>
            Stay signed in
          </button>
          <button className="ops-pill ml-3" onClick={signOut}>
            Sign out
          </button>
        </GlassModal>
      )}
    </>
  );
}
