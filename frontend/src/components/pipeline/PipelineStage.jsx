import { useRef, useEffect, useState } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import StageCanvas from './StageCanvas';

const PipelineStage = ({ stage, index, total }) => {
  const ref = useRef(null);
  const [inFocus, setInFocus] = useState(false);
  const isMobile = useIsMobile(860);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio > 0.55) {
          setInFocus(true);
        } else {
          setInFocus(false);
        }
      },
      { threshold: [0.55] }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const num = String(index + 1).padStart(2, '0');
  const accentColor = stage.accent === 'warm' ? '#FF3D8A' : '#00E6C3';

  return (
    <section
      ref={ref}
      id={'pipeline-stage-' + index}
      style={{
        position: 'relative',
        minHeight: isMobile ? 'auto' : '100vh',
        display: 'flex',
        alignItems: 'center',
        borderTop: '1px solid rgba(255,255,255,0.08)',
        padding: isMobile ? '80px 24px' : '0 40px',
        transition: 'opacity 0.45s ease, transform 0.45s ease, filter 0.45s ease',
        opacity: inFocus ? 1 : 0.38,
        transform: inFocus ? 'scale(1)' : 'scale(0.985)',
        filter: inFocus ? 'saturate(1)' : 'saturate(0.6)',
      }}
    >
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
        gap: isMobile ? 32 : 64,
        alignItems: 'center',
        width: '100%',
        maxWidth: 1400,
        margin: '0 auto',
      }}>
        <div>
          <span style={{
            fontFamily: "'Space Grotesk', sans-serif",
            fontWeight: 700,
            fontSize: 14,
            color: accentColor,
            letterSpacing: '0.08em',
            marginBottom: 20,
            display: 'block',
          }}>
            {num} / {String(total).padStart(2, '0')}
          </span>
          <h2 style={{
            fontFamily: "'Space Grotesk', sans-serif",
            fontWeight: 500,
            fontSize: 'clamp(28px, 4vw, 46px)',
            lineHeight: 1.05,
            letterSpacing: '-0.01em',
            marginBottom: 18,
            color: '#EDEEF0',
          }}>
            {stage.title}
          </h2>
          <p style={{
            color: '#6B7280',
            fontSize: '14.5px',
            lineHeight: 1.75,
            maxWidth: '38ch',
            marginBottom: 22,
          }}>
            {stage.desc}
          </p>
          <div style={{
            display: 'flex',
            gap: 22,
            fontSize: 11,
            color: '#6B7280',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}>
            {stage.meta.map(([label, value], i) => (
              <div key={i}>
                {label}<br />
                <b style={{ color: '#EDEEF0', fontWeight: 500 }}>{value}</b>
              </div>
            ))}
          </div>
        </div>

        <div style={{
          position: 'relative',
          aspectRatio: '16/11',
          borderRadius: 2,
          background: '#0F1114',
          border: '1px solid rgba(255,255,255,0.08)',
          overflow: 'hidden',
        }}>
          <span style={{
            position: 'absolute',
            top: 14,
            left: 16,
            fontSize: 10,
            color: '#6B7280',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            zIndex: 1,
          }}>
            Live preview
          </span>
          <StageCanvas vizKey={stage.key} />
          <span style={{
            position: 'absolute',
            bottom: 14,
            right: 16,
            fontSize: 10,
            padding: '3px 8px',
            border: '1px solid rgba(255,255,255,0.18)',
            borderRadius: 20,
            color: '#6B7280',
            letterSpacing: '0.06em',
            zIndex: 1,
          }}>
            {stage.tag}
          </span>
        </div>
      </div>
    </section>
  );
};

export default PipelineStage;
