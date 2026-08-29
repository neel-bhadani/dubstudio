import { useNavigate } from 'react-router-dom';
import { useTheme } from '../shared/ThemeContext';

const stats = [
  { label: 'Languages', value: '40+' },
  { label: 'Voices', value: '200+' },
  { label: 'Hours Dubbed', value: '50K+' },
  { label: 'Customers', value: '1,200+' },
];

const HomePage = () => {
  const navigate = useNavigate();
  const { colors } = useTheme();

  return (
    <div style={{
      minHeight: '100vh',
      background: colors.bg,
      display: 'flex', flexDirection: 'column',
      justifyContent: 'center', alignItems: 'center',
      padding: '80px 40px',
      position: 'relative',
    }}>
      <div style={{
        position: 'absolute', inset: 0,
        background: `radial-gradient(ellipse at 50% 50%, ${colors.accentDim} 0%, transparent 60%)`,
        pointerEvents: 'none',
      }} />

      <div style={{
        position: 'relative', zIndex: 1,
        maxWidth: '800px', textAlign: 'center',
      }}>
        <h1 style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: 'clamp(2rem, 5vw, 3rem)',
          fontWeight: 300,
          color: colors.text,
          lineHeight: 1.15,
          margin: '0 0 16px',
          letterSpacing: '-0.02em',
        }}>
          DubStudio
        </h1>

        <p style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: 'clamp(0.875rem, 1.5vw, 1rem)',
          color: colors.textDim,
          lineHeight: 1.7,
          fontWeight: 300,
          margin: '0 0 8px',
        }}>
          AI-powered dubbing platform — natural voices, 40+ languages, lip-sync accuracy
        </p>

        <div style={{
          margin: '40px 0',
          display: 'flex', justifyContent: 'center', gap: '32px',
          flexWrap: 'wrap',
        }}>
          {stats.map((stat) => (
            <div key={stat.label} style={{ textAlign: 'center' }}>
              <div style={{
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: '1.5rem', color: colors.accent,
                fontWeight: 300,
              }}>
                {stat.value}
              </div>
              <div style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '0.625rem', color: colors.textFaint,
                letterSpacing: '0.05em', textTransform: 'uppercase',
                marginTop: '4px',
              }}>
                {stat.label}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
          <button
            onClick={() => navigate('/product')}
            style={{
              background: colors.accentGrad, border: 'none',
              color: '#fff', fontFamily: "'Space Grotesk', sans-serif",
              fontSize: '0.8125rem', fontWeight: 500,
              padding: '10px 24px', borderRadius: 8,
              cursor: 'pointer',
              boxShadow: `0 4px 16px ${colors.accentGlow}`,
              transition: 'box-shadow 0.2s',
            }}
          >
            Explore Product
          </button>
          <button
            onClick={() => navigate('/signup')}
            style={{
              background: 'transparent', border: `1px solid ${colors.divider}`,
              color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif",
              fontSize: '0.8125rem', padding: '10px 24px', borderRadius: 8,
              cursor: 'pointer',
              transition: 'color 0.2s, border-color 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = colors.text; e.currentTarget.style.borderColor = colors.text; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = colors.textDim; e.currentTarget.style.borderColor = colors.divider; }}
          >
            Get Started
          </button>
        </div>
      </div>
    </div>
  );
};

export default HomePage;
