import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import Icon from './Icon';
import { APP_NAV, ADMIN_NAV } from './nav';
import './Shell.css';

/**
 * The application shell: rail, top bar, content.
 *
 * Desktop, tablet and mobile are the same markup at three widths rather than
 * three separate components — the previous UI had Sidebar, AdminSidebar and
 * MobileTopBar drifting apart from one another.
 */

function initials(name = '') {
  return name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('') || '—';
}

export default function Shell({ children, variant = 'app', user, onLogout }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const railRef = useRef(null);
  const toggleRef = useRef(null);

  const groups = variant === 'admin' ? ADMIN_NAV : APP_NAV;

  // Any navigation closes the drawer — otherwise it stays open over the page
  // the user just asked for.
  useEffect(() => setOpen(false), [location.pathname]);

  // Escape closes, and focus returns to the button that opened it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Stop the page behind the drawer from scrolling while it's open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const displayName = user?.username || user?.first_name || 'Signed in';

  return (
    <div className="shell">
      <div
        className="scrim"
        data-open={open}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      <nav
        className="rail"
        data-open={open}
        ref={railRef}
        aria-label={variant === 'admin' ? 'Admin navigation' : 'Main navigation'}
      >
        <div className="rail__brand">
          <span className="rail__mark">D</span>
          <span className="rail__wordmark">
            {variant === 'admin' ? 'DubStudio Admin' : 'DubStudio'}
          </span>
        </div>

        <div className="rail__groups">
          {groups.map((group) => (
            <div className="rail__group" key={group.section}>
              <p className="rail__heading label">{group.section}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={
                    'rail__link' + (item.emphasis ? ' rail__link--emphasis' : '')
                  }
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </div>

        <div className="rail__foot">
          <div className="rail__user">
            <span className="rail__avatar">{initials(displayName)}</span>
            <span className="rail__identity">
              <span className="rail__name">{displayName}</span>
              {user?.email && <span className="rail__email">{user.email}</span>}
            </span>
          </div>
          {onLogout && (
            <button type="button" className="rail__link" onClick={onLogout}>
              <Icon name="logout" />
              <span>Sign out</span>
            </button>
          )}
        </div>
      </nav>

      <div className="shell__main">
        <header className="topbar">
          <button
            type="button"
            className="iconbtn"
            ref={toggleRef}
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            <Icon name={open ? 'close' : 'menu'} size={20} />
          </button>
          <span className="rail__mark" aria-hidden="true">D</span>
          <span className="rail__wordmark">DubStudio</span>
          <span className="topbar__spacer" />
        </header>

        <main className="shell__content">
          <div className="wrap">{children}</div>
        </main>
      </div>
    </div>
  );
}
