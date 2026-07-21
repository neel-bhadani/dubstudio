import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTheme } from '../shared/ThemeContext';
import { memories, getNextMemory } from './data/memories';

const FadeBlock = ({ children, delay = 0 }) => {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(30px)',
        transition: `opacity 0.7s ease, transform 0.7s ease`,
        transitionDelay: `${delay}s`,
      }}
    >
      {children}
    </div>
  );
};

const MemoryDetailPage = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { colors } = useTheme();
  const memory = memories.find((m) => m.slug === slug);
  const nextMemory = memory ? getNextMemory(memory.id) : null;

  if (!memory) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '64px 40px' }}>
        <p style={{ color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>Memory not found.</p>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      padding: '100px 32px 60px',
    }}>
      <div style={{ maxWidth: '800px', margin: '0 auto' }}>
        <FadeBlock>
          <div style={{
            display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px',
          }}>
            <span style={{
              fontSize: '0.75rem', color: colors.accent,
              fontFamily: "'JetBrains Mono', monospace",
              letterSpacing: '0.08em', textTransform: 'uppercase',
            }}>
              {memory.title}
            </span>
            <span style={{
              fontSize: '0.6875rem', color: colors.textFaint,
              fontFamily: "'Space Grotesk', sans-serif",
            }}>
              {memory.number} &rarr;
            </span>
          </div>
        </FadeBlock>

        <FadeBlock delay={0.1}>
          <h1 style={{
            fontFamily: "'Space Grotesk', sans-serif",
            fontSize: 'clamp(2rem, 5vw, 3.5rem)',
            fontWeight: 300, color: colors.text,
            margin: '0 0 4px',
            letterSpacing: '-0.02em',
          }}>
            {memory.title}
          </h1>
        </FadeBlock>

        <FadeBlock delay={0.15}>
          <span style={{
            fontSize: '0.6875rem', color: colors.textFaint,
            fontFamily: "'Space Grotesk', sans-serif",
            display: 'block', marginBottom: '40px',
          }}>
            Memory: {memory.memorySize}
          </span>
        </FadeBlock>

        <FadeBlock delay={0.2}>
          <div style={{ marginBottom: '48px' }}>
            <span style={{
              fontSize: '0.625rem', color: colors.accent,
              fontFamily: "'JetBrains Mono', monospace",
              textTransform: 'uppercase', letterSpacing: '0.1em',
              display: 'block', marginBottom: '12px',
            }}>
              Book Reference &darr;
            </span>
            <blockquote style={{
              borderLeft: `3px solid ${colors.accent}`,
              paddingLeft: '24px',
              margin: 0,
              fontFamily: "'Space Grotesk', sans-serif",
              fontWeight: 300, fontStyle: 'italic',
              fontSize: '0.9375rem', lineHeight: 1.7,
              color: colors.textDim,
            }}>
              &ldquo;{memory.quote}&rdquo;
              <footer style={{
                marginTop: '8px', fontSize: '0.75rem',
                color: colors.textFaint,
                fontStyle: 'normal',
              }}>
                &mdash; {memory.bookRef}
              </footer>
            </blockquote>
          </div>
        </FadeBlock>

        {memory.entries.map((entry, i) => (
          <FadeBlock key={entry.id} delay={Math.min(i * 0.05, 0.3)}>
            <div style={{
              display: 'flex', gap: '16px',
              padding: '20px 0',
              borderBottom: `1px solid ${colors.divider}`,
            }}>
              <div style={{
                width: '32px', height: '32px', borderRadius: '50%',
                background: entry.from === 'author'
                  ? colors.accentDim
                  : 'rgba(14, 14, 18, 0.85)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0, marginTop: '2px',
              }}>
                <span style={{
                  fontSize: '0.625rem', color: entry.from === 'author' ? colors.accent : colors.textFaint,
                  fontFamily: "'JetBrains Mono', monospace",
                }}>
                  {entry.from === 'author' ? 'PW' : entry.id?.split('-')[0]}
                </span>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  display: 'flex', alignItems: 'baseline', gap: '12px', marginBottom: '6px',
                }}>
                  <span style={{
                    fontSize: '0.6875rem', color: entry.from === 'author' ? colors.accent : colors.textDim,
                    fontFamily: "'Space Grotesk', sans-serif",
                    fontWeight: entry.from === 'author' ? 400 : 300,
                    letterSpacing: '0.02em',
                  }}>
                    {entry.from === 'author' ? `Message: ${entry.id}` : `Message: ${entry.id}`}
                  </span>
                  <span style={{
                    fontSize: '0.625rem', color: colors.textFaint,
                    fontFamily: "'Space Grotesk', sans-serif",
                  }}>
                    {entry.date}
                  </span>
                </div>
                <p style={{
                  margin: 0, fontSize: '0.875rem',
                  color: colors.textDim,
                  lineHeight: 1.7, fontFamily: "'Space Grotesk', sans-serif",
                  fontWeight: 300,
                }}>
                  {entry.text}
                </p>
              </div>
            </div>
          </FadeBlock>
        ))}

        <FadeBlock delay={0.3}>
          <div style={{
            marginTop: '60px',
            padding: '24px',
            borderRadius: 10,
            border: `1px solid ${colors.divider}`,
            background: 'rgba(14, 14, 18, 0.85)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: '16px',
          }}>
            <div>
              <span style={{
                fontSize: '0.6875rem', color: colors.textFaint,
                fontFamily: "'JetBrains Mono', monospace",
                textTransform: 'uppercase', letterSpacing: '0.08em',
                display: 'block', marginBottom: '8px',
              }}>
                Logged Resources
              </span>
              <div style={{ display: 'flex', gap: '24px' }}>
                <div>
                  <span style={{ fontSize: '0.875rem', color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                    {memory.stats.people}
                  </span>
                  <span style={{ fontSize: '0.6875rem', color: colors.textFaint, fontFamily: "'Space Grotesk', sans-serif", marginLeft: '6px' }}>
                    people
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: '0.875rem', color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                    {memory.stats.hours}
                  </span>
                  <span style={{ fontSize: '0.6875rem', color: colors.textFaint, fontFamily: "'Space Grotesk', sans-serif", marginLeft: '6px' }}>
                    hours
                  </span>
                </div>
              </div>
            </div>
          </div>
        </FadeBlock>

        {nextMemory && (
          <FadeBlock delay={0.4}>
            <div
              onClick={() => navigate(`/memories/${nextMemory.slug}`)}
              style={{
                marginTop: '40px',
                padding: '20px',
                borderRadius: 10,
                border: `1px solid ${colors.divider}`,
                cursor: 'pointer',
                transition: 'background 0.2s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(14, 14, 18, 0.85)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <span style={{
                fontSize: '0.6875rem', color: colors.textFaint,
                fontFamily: "'Space Grotesk', sans-serif",
                display: 'block', marginBottom: '4px',
              }}>
                Next &rarr;
              </span>
              <span style={{
                fontSize: '0.9375rem', color: colors.text,
                fontFamily: "'Space Grotesk', sans-serif", fontWeight: 300,
                letterSpacing: '-0.01em',
              }}>
                Memory:{nextMemory.number} {nextMemory.title}
              </span>
            </div>
          </FadeBlock>
        )}

        <FadeBlock delay={0.5}>
          <div style={{ textAlign: 'center', marginTop: '60px' }}>
            <button
              onClick={() => navigate('/')}
              style={{
                background: 'none', border: 'none',
                color: colors.textFaint,
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: '0.8125rem', fontWeight: 300,
                cursor: 'pointer', letterSpacing: '0.03em',
                padding: '8px 16px',
                transition: 'color 0.2s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = colors.text; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = colors.textFaint; }}
            >
              &larr; All Memories
            </button>
          </div>
        </FadeBlock>
      </div>
    </div>
  );
};

export default MemoryDetailPage;
