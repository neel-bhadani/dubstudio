import { useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from '../shared/ThemeContext';
import { useToast } from '../shared/Toast';

const ADMIN_NAV = [
  {
    section: 'Admin',
    links: [
      { id: 'admin-dashboard', label: 'Dashboard', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', path: '/admin' },
      { id: 'admin-users', label: 'Users', icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75', path: '/admin/users' },
      { id: 'admin-jobs', label: 'Jobs', icon: 'M3 3h18v18H3zM3 9h18M9 21V9', path: '/admin/jobs' },
      { id: 'admin-plans', label: 'Plans', icon: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01', path: '/admin/plans' },
      { id: 'admin-subscriptions', label: 'Subscriptions', icon: 'M21 4H3a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1zM1 10h22', path: '/admin/subscriptions' },
      { id: 'admin-invoices', label: 'Invoices', icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8', path: '/admin/invoices' },
      { id: 'admin-voices', label: 'Voices', icon: 'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z M19 10v2a7 7 0 0 1-14 0v-2 M12 19v4 M8 23h8', path: '/admin/voices' },
      { id: 'admin-languages', label: 'Languages', icon: 'M12 22s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 8.2c0 7.3-8 11.8-8 11.8z M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', path: '/admin/languages' },
      { id: 'admin-chats', label: 'Chats', icon: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z', path: '/admin/chats' },
    ],
  },
  {
    section: 'Back to App',
    links: [
      { id: 'dashboard', label: 'Dashboard', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', path: '/dashboard' },
    ],
  },
];

const AdminSidebar = ({ onLogout, mobileOpen, onCloseMobile }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const activeId = ADMIN_NAV.flatMap((g) => g.links).find(
    (l) => location.pathname === l.path || (l.path === '/admin' && location.pathname === '/admin/')
  )?.id || 'admin-dashboard';

  const handleNav = (path) => {
    navigate(path);
    if (onCloseMobile) onCloseMobile();
  };

  const sidebarWidth = 240;

  const content = (
    <>
      <div style={{ padding: '20px', borderBottom: `1px solid ${colors.divider}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 30, height: 30, borderRadius: 6, background: colors.warm,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
            color: '#fff', fontSize: 12, flexShrink: 0,
          }}>A</div>
          <div>
            <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: '13px', color: colors.text }}>
              DUB<span style={{ color: colors.accent }}>//</span>STUDIO
            </span>
            <div style={{ fontSize: 10, color: colors.warm, fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.08em', textTransform: 'uppercase' }}>Admin Panel</div>
          </div>
        </div>
      </div>

      <div style={{ flex: 1, padding: '8px 0', overflowY: 'auto' }}>
        {ADMIN_NAV.map((group) => (
          <div key={group.section}>
            <div style={{
              fontFamily: "'JetBrains Mono', monospace", fontSize: '10px',
              letterSpacing: '0.08em', textTransform: 'uppercase',
              color: colors.textFaint, padding: '16px 20px 8px',
            }}>
              {group.section}
            </div>
            {group.links.map((link) => {
              const isActive = activeId === link.id;
              return (
                <button
                  key={link.id}
                  onClick={() => handleNav(link.path)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    width: 'calc(100% - 16px)', margin: '2px 8px',
                    padding: '9px 12px',
                    fontFamily: "'Space Grotesk', sans-serif", fontSize: '13px',
                    color: isActive ? colors.accent : colors.textDim,
                    background: isActive ? `${colors.accent}15` : 'transparent',
                    border: 'none', borderRadius: 8, cursor: 'pointer',
                    textAlign: 'left', transition: 'background 0.15s',
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="16" height="16">
                    <path d={link.icon} />
                  </svg>
                  {link.label}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div style={{ borderTop: `1px solid ${colors.divider}`, padding: '12px' }}>
        <button
          onClick={() => { showToast('Signed out', 'success'); onLogout(); }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            width: '100%', padding: '9px', borderRadius: 6,
            background: 'transparent', border: `1px solid ${colors.divider}`,
            cursor: 'pointer', color: colors.textDim,
            fontFamily: "'Space Grotesk', sans-serif", fontSize: 12,
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="14" height="14">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          Sign out
        </button>
      </div>
    </>
  );

  if (mobileOpen) {
    return (
      <AnimatePresence>
        <>
          <motion.div
            key="admin-backdrop"
            onClick={onCloseMobile}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 99 }}
          />
          <motion.nav
            key="admin-drawer"
            initial={{ x: -sidebarWidth }}
            animate={{ x: 0 }}
            exit={{ x: -sidebarWidth }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            style={{
              width: sidebarWidth, flexShrink: 0,
              background: colors.surface, borderRight: `1px solid ${colors.divider}`,
              display: 'flex', flexDirection: 'column',
              height: '100vh', position: 'fixed', top: 0, left: 0,
              overflowY: 'auto', zIndex: 100,
            }}
          >
            {content}
          </motion.nav>
        </>
      </AnimatePresence>
    );
  }

  return (
    <nav style={{
      width: sidebarWidth, flexShrink: 0,
      background: colors.surface, backdropFilter: 'blur(16px)',
      borderRight: `1px solid ${colors.divider}`,
      display: 'flex', flexDirection: 'column',
      height: '100vh', position: 'sticky', top: 0, overflowY: 'auto',
    }}>
      {content}
    </nav>
  );
};

export default AdminSidebar;
