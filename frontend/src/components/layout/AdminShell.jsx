import { useState } from 'react';
import { useTheme } from '../shared/ThemeContext';
import { useIsMobile } from '../../hooks/useMediaQuery';
import AdminSidebar from './AdminSidebar';

export const AdminShell = ({ children, onLogout }) => {
  const { colors } = useTheme();
  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div style={{
      display: 'flex', minHeight: '100vh', width: '100%',
      background: 'transparent', color: colors.text,
      fontFamily: "'Space Grotesk', sans-serif",
      position: 'relative', zIndex: 1,
    }}>
      {!isMobile && <AdminSidebar onLogout={onLogout} />}
      {isMobile && (
        <AdminSidebar onLogout={onLogout} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      )}
      {isMobile && (
        <button
          onClick={() => setMobileOpen(true)}
          style={{
            position: 'fixed', top: 14, left: 14, zIndex: 50,
            width: 38, height: 38, borderRadius: 8,
            background: colors.surface, border: `1px solid ${colors.divider}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', color: colors.text,
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
      )}
      <main style={{
        flex: 1, padding: isMobile ? '16px 16px 16px 56px' : '24px',
        maxWidth: 1200, width: '100%', margin: '0 auto',
      }}>
        {children}
      </main>
    </div>
  );
};
