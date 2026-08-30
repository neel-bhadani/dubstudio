import { useEffect, useState } from 'react';

import { API_BASE } from '../../constants/api';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

/**
 * Whether a worker is actually running, from the API's presence endpoint.
 *
 * The badge is wired to real data rather than hardcoded to "Online" for the
 * reason that endpoint exists at all: with no worker running, uploads are
 * still accepted and credits still charged, and every job sits queued forever.
 * A badge asserting the engine is up while nothing is processing would be the
 * most visible false claim on the page.
 *
 * `null` means "not known yet", which the UI renders as Checking rather than
 * guessing either way.
 */
function useEngineStatus(intervalMs = 20000) {
  const [online, setOnline] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let timer;

    const check = async () => {
      try {
        const res = await fetch(`${API_BASE}/health`);
        const data = await res.json();
        if (!cancelled) setOnline((data?.workers?.online ?? 0) > 0);
      } catch {
        if (!cancelled) setOnline(false);
      }
      if (!cancelled) timer = setTimeout(check, intervalMs);
    };

    check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [intervalMs]);

  return online;
}

/**
 * The page shell: navbar, a 1200px canvas, footer. Identical on every route,
 * so only the middle changes as you move around.
 */
export function Shell({ children, user, onLogout }) {
  const engineOnline = useEngineStatus();

  return (
    <div className="nexon flex min-h-screen flex-col">
      {/* Ambient wash. Fixed and non-interactive: it sits behind everything
          and never intercepts a click. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'radial-gradient(60rem 40rem at 15% -10%, rgba(124,58,237,.14), transparent 60%),' +
            'radial-gradient(50rem 36rem at 90% 0%, rgba(79,70,229,.10), transparent 55%)',
        }}
      />

      <Navbar engineOnline={engineOnline} user={user} onLogout={onLogout} />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-12">{children}</main>

      <Footer engineOnline={engineOnline} />
    </div>
  );
}
