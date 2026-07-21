import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../shared/ThemeContext';

const links = [
  { path: '/', label: 'DubStudio' },
  { path: '/', label: 'Explore' },
  { path: '/about', label: 'About' },
  { path: '/pricing', label: 'Pricing' },
];

const Nav = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { colors } = useTheme();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNav = (path) => {
    setMenuOpen(false);
    navigate(path);
  };

  const isBlindPath = location.pathname === '/' || location.pathname === '/memories';

  return (
    <>
      <nav
        style={{
          position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
          height: '64px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 32px',
          background: isBlindPath ? 'transparent' : scrolled ? 'rgba(6,6,8,0.7)' : 'transparent',
          backdropFilter: scrolled ? 'blur(16px)' : 'none',
          WebkitBackdropFilter: scrolled ? 'blur(16px)' : 'none',
          borderBottom: !isBlindPath && scrolled ? `1px solid ${colors.divider}` : 'none',
          transition: 'background 0.3s, backdrop-filter 0.3s, border 0.3s',
        }}
      >
        <div
          onClick={() => navigate('/')}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            cursor: 'pointer', padding: '4px',
            borderRadius: '4px',
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="7" width="18" height="10" rx="2" stroke={colors.accent} strokeWidth="1.5" fill="rgba(0,230,195,0.1)" />
            <path d="M12 5v14M8 3l4 2 4-2" stroke={colors.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{
            color: colors.text,
            fontFamily: "'Space Grotesk', sans-serif",
            fontWeight: 500, fontSize: '0.875rem',
            letterSpacing: '-0.02em',
          }}>
            DubStudio
          </span>
        </div>

        <button
          onClick={() => setMenuOpen(!menuOpen)}
          style={{
            background: 'none', border: 'none', color: colors.textDim,
            fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem',
            fontWeight: 400, cursor: 'pointer', letterSpacing: '0.05em',
            padding: '8px 12px', borderRadius: '6px',
            transition: 'background 0.2s',
          }}
        >
          {menuOpen ? 'Close' : 'Menu'}
        </button>
      </nav>

      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 200,
            background: 'rgba(6, 6, 8, 0.85)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            display: 'flex', justifyContent: 'flex-end',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '320px', maxWidth: '80vw',
              height: '100%',
              background: 'rgba(14, 14, 18, 0.95)',
              padding: '80px 40px',
              display: 'flex', flexDirection: 'column',
              gap: '24px',
              animation: 'menuSlideIn 0.3s ease',
            }}
          >
            {links.map((item) => (
              <button
                key={item.path + item.label}
                onClick={() => handleNav(item.path)}
                style={{
                  background: 'none', border: 'none',
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: '0.875rem',
                  fontWeight: location.pathname === item.path ? 400 : 300,
                  color: location.pathname === item.path ? colors.text : colors.textDim,
                  cursor: 'pointer', textAlign: 'left',
                  padding: '8px 0',
                  borderBottom: `1px solid ${colors.divider}`,
                  transition: 'color 0.2s',
                  letterSpacing: '0.02em',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = colors.text; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = location.pathname === item.path ? colors.text : colors.textDim; }}
              >
                {item.label}
              </button>
            ))}

            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button
                onClick={() => handleNav('/signup')}
                style={{
                  width: '100%', padding: '14px 24px',
                  borderRadius: 8,
                  background: colors.accentGrad,
                  border: 'none',
                  color: '#fff',
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: '0.8125rem', fontWeight: 500,
                  cursor: 'pointer',
                  boxShadow: `0 4px 16px ${colors.accentGlow}`,
                }}
              >
                Get Started
              </button>
              <button
                onClick={() => handleNav('/contact')}
                style={{
                  width: '100%', padding: '12px 24px',
                  borderRadius: 8,
                  background: 'transparent',
                  border: `1px solid ${colors.divider}`,
                  color: colors.textDim,
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                }}
              >
                Contact Us
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes menuSlideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>
    </>
  );
};

export default Nav;
