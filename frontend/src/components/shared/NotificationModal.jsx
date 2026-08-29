import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from './ThemeContext';

const NotificationModal = ({ notification, onDismiss, onMarkRead }) => {
  const { colors } = useTheme();
  const navigate = useNavigate();
  const backdropRef = useRef(null);

  useEffect(() => {
    if (!notification) return;
    const handleKey = (e) => { if (e.key === 'Escape') onDismiss(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [notification, onDismiss]);

  const handleViewDetails = () => {
    if (notification?.link) navigate(notification.link);
    onMarkRead(notification);
    onDismiss();
  };

  const handleDismiss = () => {
    onMarkRead(notification);
    onDismiss();
  };

  return (
    <AnimatePresence>
      {notification && (
        <motion.div
          ref={backdropRef}
          onClick={(e) => { if (e.target === backdropRef.current) handleDismiss(); }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          style={{
            position: 'fixed', inset: 0, zIndex: 10000,
            background: 'rgba(0,0,0,0.55)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 16,
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ type: 'spring', damping: 26, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: colors.surface,
              border: `1px solid ${colors.divider}`,
              borderRadius: 12,
              padding: '26px 28px 22px',
              maxWidth: 400,
              width: '100%',
              boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 18 }}>
              <div style={{
                width: 40, height: 40, borderRadius: 9,
                background: notification.type === 'job' ? `${colors.accent}15` : `${colors.warm}15`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                  stroke={notification.type === 'job' ? colors.accent : colors.warm}
                  strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  {notification.type === 'job' ? (
                    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                  ) : (
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  )}
                </svg>
              </div>
              <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
                <div style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontWeight: 600, fontSize: 15,
                  color: colors.text, marginBottom: 6,
                }}>
                  {notification.title}
                </div>
                <div style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: 13, color: colors.textDim,
                  lineHeight: 1.5,
                }}>
                  {notification.message}
                </div>
              </div>
              <button
                onClick={handleDismiss}
                aria-label="Dismiss"
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: colors.textFaint, padding: 2, flexShrink: 0,
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                onClick={handleDismiss}
                style={{
                  padding: '8px 16px', borderRadius: 6,
                  border: `1px solid ${colors.divider}`,
                  background: 'transparent', color: colors.textDim,
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                Dismiss
              </button>
              {notification.link && (
                <button
                  onClick={handleViewDetails}
                  style={{
                    padding: '8px 16px', borderRadius: 6,
                    border: 'none',
                    background: colors.accent, color: '#06070A',
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                    cursor: 'pointer', fontWeight: 500,
                  }}
                >
                  View details
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default NotificationModal;
