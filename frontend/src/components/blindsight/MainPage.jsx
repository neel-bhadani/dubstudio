import { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../shared/ThemeContext';
import { pages } from './data/pages';
import SpiralCarousel from './SpiralCarousel';
import AmbientCanvas from '../../effects/AmbientCanvas';

const LoadingOverlay = ({ onComplete }) => {
  const { colors } = useTheme();
  const [pct, setPct] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let id;
    const start = Date.now();
    const tick = () => {
      const elapsed = Date.now() - start;
      const val = Math.min(100, Math.round((elapsed / 2000) * 100));
      setPct(val);
      if (val < 100) {
        id = requestAnimationFrame(tick);
      } else {
        setDone(true);
        setTimeout(onComplete, 400);
      }
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [onComplete]);

  const quote = `"Sometimes we could conceive of things and still not see them, although they stood right before us."`;

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: colors.bg,
      transition: 'opacity 0.6s',
      opacity: done ? 0 : 1,
    }}>
      <div style={{
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 'clamp(0.75rem, 1.2vw, 0.875rem)',
        color: colors.textDim,
        letterSpacing: '0.15em', textTransform: 'uppercase',
        marginBottom: 16,
      }}>
        Loading DubStudio ↪︎
      </div>
      <div style={{
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: 'clamp(2rem, 4vw, 3.5rem)',
        color: colors.accent,
        fontWeight: 300,
        marginBottom: 20,
        letterSpacing: '-0.03em',
      }}>
        {pct}%
      </div>
      <div style={{
        width: 200, height: 2,
        background: colors.divider,
        borderRadius: 1,
        overflow: 'hidden',
        marginBottom: 24,
      }}>
        <div style={{
          height: '100%', width: `${pct}%`,
          background: colors.accent,
          transition: 'width 0.1s linear',
        }} />
      </div>
      <div style={{
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: 'clamp(0.625rem, 1vw, 0.75rem)',
        color: colors.textFaint,
        maxWidth: 420,
        textAlign: 'center',
        fontWeight: 300,
        lineHeight: 1.6,
        padding: '0 20px',
        fontStyle: 'italic',
      }}>
        {quote}
      </div>
    </div>
  );
};

const MainPage = () => {
  const navigate = useNavigate();
  const { colors } = useTheme();
  const [view, setView] = useState('spiral');
  const [loading, setLoading] = useState(() => sessionStorage.getItem('ds-loaded') !== 'true');

  const handleLoadingComplete = useCallback(() => {
    sessionStorage.setItem('ds-loaded', 'true');
    setLoading(false);
  }, []);

  const handleSelect = useCallback((item) => {
    navigate(item.route || `/${item.slug}`);
  }, [navigate]);

  return (
    <>
      {loading && <LoadingOverlay onComplete={handleLoadingComplete} />}

      <AmbientCanvas />

      <div style={{
        position: 'fixed', inset: 0,
      }}>
        {view === 'spiral' && (
          <SpiralCarousel
            items={pages}
            onSelectItem={handleSelect}
          />
        )}

        {view === 'grid' && (
          <div style={{
            position: 'absolute', inset: 0,
            overflow: 'auto',
            background: colors.bg,
          }}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '16px',
              maxWidth: '800px',
              margin: '0 auto',
              padding: '24px',
              paddingTop: '80px',
            }}>
              {pages.map((p) => (
                <div
                  key={p.id}
                  onClick={() => navigate(p.route || `/${p.slug}`)}
                  style={{
                    height: '180px',
                    borderRadius: 12,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    position: 'relative',
                    border: `1px solid ${colors.divider}`,
                    transition: 'border-color 0.2s, background 0.2s',
                    background: p.gradient || 'rgba(14, 14, 18, 0.85)',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.accent; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.divider; }}
                >
                  <div style={{
                    width: '100%', height: '100%',
                    display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <span style={{
                      fontSize: '2rem', opacity: 0.6,
                      marginBottom: 8,
                    }}>
                      {p.icon || '●'}
                    </span>
                    <div style={{
                      color: colors.text,
                      fontSize: '0.875rem',
                      fontFamily: "'Space Grotesk', sans-serif",
                      fontWeight: 300,
                      letterSpacing: '-0.02em',
                    }}>
                      {p.title}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{
          position: 'fixed', right: '24px', bottom: '32px',
          zIndex: 60, display: 'flex', flexDirection: 'column', gap: '12px',
        }}>
          <button
            onClick={() => setView('spiral')}
            style={{
              background: 'rgba(14, 14, 18, 0.5)',
              border: `1px solid ${view === 'spiral' ? colors.accentDim : colors.divider}`,
              cursor: 'pointer', padding: '8px',
              borderRadius: '50%',
              width: '36px', height: '36px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              opacity: view === 'spiral' ? 1 : 0.4,
              transition: 'opacity 0.2s, border-color 0.2s',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 42 45" fill="none">
              <path d="M36.135 20.687c-2.516-1.556-9.85-2.947-17.822-2.947C8.2 17.74 0 19.534 0 21.749c0 2.214 8.199 4.009 18.313 4.009 0 0 27.364.425 20.393-12.376m-2.571-4.626C33.619 7.2 26.285 5.81 18.313 5.81 8.2 5.809 0 7.603 0 9.818c0 2.214 8.199 4.009 18.313 4.009 0 0 21.53.273 21.53-7.441C39.843-.087 19.558 0 19.558 0m16.577 32.618c-2.516-1.556-9.85-2.947-17.822-2.947C8.2 29.67 0 31.465 0 33.68c0 2.214 8.199 4.009 18.313 4.009 0 0 27.364.425 20.393-12.376m.046 9.095s4.252 4.435-2.976 8.686" transform="translate(1 0)" stroke={view === 'spiral' ? colors.accent : colors.text} strokeWidth="2" />
            </svg>
          </button>
          <button
            onClick={() => setView('grid')}
            style={{
              background: 'rgba(14, 14, 18, 0.5)',
              border: `1px solid ${view === 'grid' ? colors.accentDim : colors.divider}`,
              cursor: 'pointer', padding: '8px',
              borderRadius: '50%',
              width: '36px', height: '36px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              opacity: view === 'grid' ? 1 : 0.4,
              transition: 'opacity 0.2s, border-color 0.2s',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={view === 'grid' ? colors.accent : colors.text} strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
            </svg>
          </button>
        </div>
      </div>
    </>
  );
};

export default MainPage;
