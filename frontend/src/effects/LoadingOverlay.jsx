import { useState, useEffect, useRef } from 'react';
import { useTheme } from '../components/shared/ThemeContext';

const QUOTES = [
  '"Sometimes we could conceive of things and still not see them, although they stood right before us."',
  '"The universe is not only stranger than we imagine, it is stranger than we can imagine."',
  '"We are not the pinnacle of evolution, but a curious side branch."',
  '"Consciousness is a bag of tricks that evolution installed to get us from one day to the next."',
];

const LoadingOverlay = ({ onComplete, minDuration = 2000 }) => {
  const { colors } = useTheme();
  const [pct, setPct] = useState(0);
  const [done, setDone] = useState(false);
  const quote = useRef(QUOTES[Math.floor(Math.random() * QUOTES.length)]);

  useEffect(() => {
    const start = Date.now();
    let raf;

    const tick = () => {
      const elapsed = Date.now() - start;
      const val = Math.min(100, Math.round((elapsed / minDuration) * 100));
      setPct(val);
      if (val < 100) {
        raf = requestAnimationFrame(tick);
      } else {
        setDone(true);
        setTimeout(onComplete, 400);
      }
    };
    raf = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf);
  }, [minDuration, onComplete]);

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
        marginBottom: 24,
        letterSpacing: '-0.03em',
      }}>
        {pct}%
      </div>

      <div style={{
        width: 240, height: 1,
        background: colors.divider,
        marginBottom: 24,
        overflow: 'hidden',
      }}>
        <div style={{
          height: '100%', width: `${pct}%`,
          background: colors.accent,
          transition: 'width 0.15s linear',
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
        {quote.current}
      </div>
    </div>
  );
};

export default LoadingOverlay;
