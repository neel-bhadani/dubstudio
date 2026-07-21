import { useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from '../shared/ThemeContext';
import { useToast } from '../shared/Toast';
import { useActiveNav } from '../../hooks/useActiveNav';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../shared/NotificationContext';
import { NAV_ITEMS } from '../../constants/navigation';

const Sidebar = ({ onLogout, mobileOpen, onCloseMobile }) => {
  const navigate = useNavigate();
  const { colors, brightness, setBrightness } = useTheme();
  const { showToast } = useToast();
  const activeNav = useActiveNav();
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const notifications = useNotifications();

  const handleNav = (path) => {
    navigate(path);
    if (isMobile && onCloseMobile) onCloseMobile();
  };

  const sidebarWidth = 240;

  if (isMobile) {
    return (
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              key="sidebar-backdrop"
              onClick={onCloseMobile}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 99 }}
            />
            <motion.nav
              key="sidebar-drawer"
              initial={{ x: -sidebarWidth }}
              animate={{ x: 0 }}
              exit={{ x: -sidebarWidth }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              style={{
                width: sidebarWidth, flexShrink: 0,
                background: colors.surface,
                borderRight: `1px solid ${colors.divider}`,
                display: 'flex', flexDirection: 'column',
                height: '100vh', position: 'fixed', top: 0, left: 0,
                overflowY: 'auto', zIndex: 100,
              }}
            >
              <SidebarContent
                colors={colors} activeNav={activeNav} brightness={brightness}
                setBrightness={setBrightness} onLogout={onLogout}
                handleNav={handleNav} showToast={showToast} user={user}
                notifications={notifications}
              />
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    );
  }

  return (
    <nav style={{
      width: sidebarWidth, flexShrink: 0,
      background: colors.surface,
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      borderRight: `1px solid ${colors.divider}`,
      display: 'flex', flexDirection: 'column',
      height: '100vh', position: 'sticky', top: 0,
      overflowY: 'auto',
    }}>
      <SidebarContent
        colors={colors} activeNav={activeNav} brightness={brightness}
        setBrightness={setBrightness} onLogout={onLogout}
        handleNav={handleNav} showToast={showToast} user={user}
        notifications={notifications}
      />
    </nav>
  );
};

const SidebarContent = ({ colors, activeNav, brightness, setBrightness, onLogout, handleNav, showToast, user, notifications }) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [notifOpen]);

  const handleOpenNotif = () => {
    setNotifOpen(prev => !prev);
    if (!notifOpen && notifications) {
      notifications.fetchNotifications({ page: 1, append: false });
    }
  };

  const formatTime = (dateStr) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / 86400000)}d ago`;
  };

  return (
    <>
      <div style={{ padding: '20px', borderBottom: `1px solid ${colors.divider}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 30, height: 30, borderRadius: 6, background: colors.accent,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
            color: '#06070A', fontSize: 14, flexShrink: 0,
          }}>D</div>
          <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: '14px', color: colors.text, flex: 1 }}>
            DUB<span style={{ color: colors.accent }}>//</span>STUDIO
          </span>
          <div ref={notifRef} style={{ position: 'relative' }}>
            <button
              onClick={handleOpenNotif}
              style={{
                position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 30, height: 30, borderRadius: 6,
                background: notifOpen ? `${colors.accent}15` : 'transparent',
                border: 'none', cursor: 'pointer', color: notifOpen ? colors.accent : colors.textDim,
                transition: 'background 0.15s, color 0.15s',
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="16" height="16">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {notifications && notifications.unreadCount > 0 && (
                <span style={{
                  position: 'absolute', top: 2, right: 2,
                  width: 8, height: 8, borderRadius: '50%',
                  background: colors.warm, border: `2px solid ${colors.surface}`,
                }} />
              )}
            </button>

            {notifOpen && (
              <div style={{
                position: 'absolute', top: 'calc(100% + 6px)', right: 0,
                width: 'min(300px, calc(240px - 20px))', maxHeight: 400,
                background: colors.surface,
                border: `1px solid ${colors.divider}`,
                borderRadius: 10, overflow: 'hidden',
                boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                zIndex: 200,
                display: 'flex', flexDirection: 'column',
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '12px 14px', borderBottom: `1px solid ${colors.divider}`,
                }}>
                  <span style={{
                    fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600,
                    fontSize: 13, color: colors.text,
                  }}>Notifications</span>
                  {notifications && notifications.unreadCount > 0 && (
                    <button
                      onClick={() => notifications.markAllAsRead()}
                      style={{
                        background: 'none', border: 'none', cursor: 'pointer',
                        fontSize: 11, color: colors.accent,
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    >Mark all read</button>
                  )}
                </div>
                <div style={{ overflowY: 'auto', flex: 1 }}>
                  {notifications && notifications.notifications.length === 0 && !notifications.loading && (
                    <div style={{ padding: '24px 14px', textAlign: 'center', color: colors.textFaint, fontSize: 12 }}>
                      No notifications yet
                    </div>
                  )}
                  {notifications && notifications.notifications.map((n) => (
                    <div
                      key={n._id}
                      onClick={() => {
                        if (!n.read) notifications.markAsRead(n._id);
                        if (n.link) { handleNav(n.link); setNotifOpen(false); }
                      }}
                      style={{
                        padding: '10px 14px',
                        borderBottom: `1px solid ${colors.divider}`,
                        cursor: 'pointer',
                        background: n.read ? 'transparent' : `${colors.accent}08`,
                        transition: 'background 0.15s',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                        {!n.read && (
                          <div style={{
                            width: 6, height: 6, borderRadius: '50%',
                            background: colors.accent, marginTop: 5, flexShrink: 0,
                          }} />
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{
                            fontSize: 12, fontWeight: n.read ? 400 : 600,
                            color: n.read ? colors.textDim : colors.text,
                            marginBottom: 2,
                            fontFamily: "'Space Grotesk', sans-serif",
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          }}>{n.title}</div>
                          <div style={{
                            fontSize: 11, color: colors.textFaint,
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          }}>{n.message}</div>
                          <div style={{
                            fontSize: 10, color: colors.textFaint, marginTop: 3,
                            fontFamily: "'JetBrains Mono', monospace",
                          }}>{formatTime(n.createdAt)}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {notifications && notifications.loading && (
                    <div style={{ padding: '16px 14px', textAlign: 'center' }}>
                      <div style={{
                        width: 16, height: 16, borderRadius: '50%',
                        border: `2px solid ${colors.divider}`, borderTopColor: colors.accent,
                        animation: 'spin 0.6s linear infinite',
                        margin: '0 auto',
                      }} />
                    </div>
                  )}
                  {notifications && notifications.hasMore && !notifications.loading && notifications.notifications.length > 0 && (
                    <button
                      onClick={() => notifications.loadMore()}
                      style={{
                        display: 'block', width: '100%', padding: '10px 0',
                        background: 'none', border: 'none', cursor: 'pointer',
                        color: colors.accent, fontSize: 11, textAlign: 'center',
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    >Load more</button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ flex: 1, padding: '8px 0' }}>
        {NAV_ITEMS.map((group) => (
          <div key={group.section}>
            <div style={{
              fontFamily: "'JetBrains Mono', monospace", fontSize: '10px',
              letterSpacing: '0.08em', textTransform: 'uppercase',
              color: colors.textFaint, padding: '16px 20px 8px',
            }}>
              {group.section}
            </div>
            {group.links.map((link) => {
              const isActive = activeNav === link.id;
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

      {user?.role === 'admin' && (
        <div style={{ borderTop: `1px solid ${colors.divider}`, padding: '8px 0' }}>
          <div style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: '10px',
            letterSpacing: '0.08em', textTransform: 'uppercase',
            color: colors.warm, padding: '12px 20px 8px',
          }}>
            Admin
          </div>
          <button
            onClick={() => handleNav('/admin')}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              width: 'calc(100% - 16px)', margin: '2px 8px',
              padding: '9px 12px',
              fontFamily: "'Space Grotesk', sans-serif", fontSize: '13px',
              color: activeNav === 'admin' ? colors.warm : colors.textDim,
              background: activeNav === 'admin' ? `${colors.warm}15` : 'transparent',
              border: 'none', borderRadius: 8, cursor: 'pointer',
              textAlign: 'left', transition: 'background 0.15s',
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="16" height="16">
              <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            Admin Panel
          </button>
        </div>
      )}

      <div style={{ borderTop: `1px solid ${colors.divider}`, padding: '12px' }}>
        <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
          <button
            onClick={() => handleNav('/settings')}
            style={{
              flex: 1, display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 10px', borderRadius: 6,
              background: activeNav === 'settings' ? `${colors.accent}15` : 'transparent',
              border: 'none', cursor: 'pointer', textAlign: 'left',
              fontFamily: "'Space Grotesk', sans-serif", fontSize: '12px',
              color: activeNav === 'settings' ? colors.accent : colors.textDim,
              transition: 'background 0.15s',
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="14" height="14">
              <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            Settings
          </button>
          <button
            onClick={() => { showToast('Signed out successfully', 'success'); onLogout(); }}
            title="Sign out"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: 34, padding: '8px 0', borderRadius: 6,
              background: 'transparent', border: 'none', cursor: 'pointer',
              color: colors.textDim, transition: 'color 0.15s',
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="14" height="14">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </button>
        </div>
        <div style={{ padding: '0 0 4px' }}>
          <div style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: '10px',
            letterSpacing: '0.08em', textTransform: 'uppercase',
            color: colors.textFaint, marginBottom: 8,
          }}>Brightness</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={colors.textFaint} strokeWidth="1.5">
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
              <line x1="1" y1="12" x2="3" y2="12" />
              <line x1="21" y1="12" x2="23" y2="12" />
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
            <input
              type="range"
              min="0.3" max="1.5" step="0.01"
              value={brightness}
              onChange={(e) => setBrightness(parseFloat(e.target.value))}
              style={{
                flex: 1, height: 3, borderRadius: 2,
                outline: 'none', background: colors.divider,
                cursor: 'pointer', accentColor: colors.accent,
              }}
            />
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={colors.textFaint} strokeWidth="1.5">
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
              <line x1="1" y1="12" x2="3" y2="12" />
              <line x1="21" y1="12" x2="23" y2="12" />
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
          </div>
        </div>
      </div>
    </>
  );
};

export default Sidebar;
