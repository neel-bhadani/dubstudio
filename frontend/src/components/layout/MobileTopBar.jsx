import { useTheme } from '../shared/ThemeContext';
import { BrandIcon, MenuIcon } from '../ui/icons';

export const MobileTopBar = ({ onMenuOpen }) => {
  const { colors } = useTheme();

  return (
    <header style={{
      position: 'sticky',
      top: 0,
      zIndex: 100,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: '56px',
      padding: '0 16px',
      borderBottom: `1px solid ${colors.divider}`,
      background: `color-mix(in srgb, ${colors.bg} 80%, transparent)`,
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <button onClick={onMenuOpen} aria-label="Open menu" style={{ background: 'none', border: 'none', color: colors.textDim, cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <MenuIcon size={22} />
        </button>
        <div style={{ width: '24px', height: '24px', borderRadius: '6px', background: colors.accentGrad, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <BrandIcon size={14} color="#fff" />
        </div>
        <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600, fontSize: '14px', letterSpacing: '-0.02em', color: colors.text }}>DUBSTUDIO</span>
      </div>
      <div style={{ width: '28px', height: '28px', borderRadius: '7px', background: colors.surface2, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg viewBox="0 0 24 24" fill="none" stroke={colors.textDim} strokeWidth="1.5" strokeLinecap="round" width="14" height="14"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
      </div>
    </header>
  );
};
