import { Link, useLocation } from 'react-router-dom';

import { StatusDot, StatusPill } from './primitives';

const NAV = [
  { label: 'Audio Dubbing', to: '/audio-dub' },
  { label: 'Video Dubbing', to: '/video-dub', soon: true },
  // There is no docs page in this app yet, so this points at the endpoint
  // reference that does exist rather than at a route that would 404.
  {
    label: 'API Docs',
    href: 'https://github.com/neel-bhadani/dubstudio#the-two-modules',
    external: true,
  },
];

/**
 * The global navbar.
 *
 * `engineOnline` is passed in rather than assumed. The API reports whether a
 * worker is actually running, and a badge that says "Engine: Online" when
 * nothing is processing would be the most visible lie on the page.
 */
export function Navbar({ engineOnline = null, user, onLogout }) {
  const { pathname } = useLocation();

  const engine =
    engineOnline === null
      ? { tone: 'idle', label: 'Engine: Checking', live: false }
      : engineOnline
        ? { tone: 'success', label: 'Engine: Online', live: true }
        : { tone: 'error', label: 'Engine: Offline', live: false };

  return (
    <header className="sticky top-0 z-50 border-b border-hairline bg-obsidian/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-6">
        {/* Logo */}
        <Link to="/audio-dub" className="flex shrink-0 items-center gap-2.5">
          <span className="relative grid h-8 w-8 place-items-center rounded-lg bg-brand-gradient text-[15px] font-extrabold text-white">
            N
          </span>
          <span className="text-[15px] font-bold tracking-tight text-ink">
            Nexon<span className="text-brand-violet">Dub</span>
          </span>
          {/* The pulsing AI status dot, beside the mark. */}
          <StatusDot tone="success" live className="ml-1" />
        </Link>

        {/* Center nav */}
        <nav className="mx-auto hidden items-center gap-1 md:flex">
          {NAV.map((item) => {
            const active = pathname === item.to;
            const className = [
              'relative rounded-lg px-3.5 py-2 text-[13.5px] transition duration-200',
              active ? 'bg-brand-sheen text-ink' : 'text-ink-muted hover:bg-glass/50 hover:text-ink',
            ].join(' ');

            const label = (
              <>
                {item.label}
                {item.soon && (
                  <span className="ml-2 rounded-md border border-brand-violet/40 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-brand-violet">
                    Soon
                  </span>
                )}
                {item.external && (
                  <svg
                    viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor"
                    strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
                    className="ml-1.5 inline-block align-[1px]" aria-hidden="true"
                  >
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3" />
                  </svg>
                )}
              </>
            );

            return item.external ? (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className={className}
              >
                {label}
              </a>
            ) : (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={className}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Right */}
        <div className="ml-auto flex items-center gap-3 md:ml-0">
          <StatusPill tone={engine.tone} live={engine.live} className="hidden sm:inline-flex">
            {engine.label}
          </StatusPill>

          {/* Both of these go somewhere. An avatar that looks pressable and
              does nothing is the same defect as a toggle that is never sent. */}
          <Link
            to="/settings"
            aria-label={user?.name ? `Account settings for ${user.name}` : 'Account settings'}
            className="grid h-9 w-9 place-items-center rounded-full border border-hairline bg-glass/60 text-[12.5px] font-semibold text-ink transition duration-200 hover:border-brand-violet/50 hover:shadow-glow-soft"
          >
            {(user?.name || 'NX').slice(0, 2).toUpperCase()}
          </Link>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="hidden rounded-lg px-2.5 py-2 text-[13px] text-ink-muted transition duration-200 hover:text-ink sm:block"
            >
              Sign out
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
