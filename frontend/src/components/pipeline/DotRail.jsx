import { useState, useEffect } from 'react';

const DotRail = ({ total, activeIndex }) => {
  const [hovered, setHovered] = useState(null);

  const scrollTo = (i) => {
    const el = document.getElementById('pipeline-stage-' + i);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div style={{
      position: 'fixed',
      right: 28,
      top: '50%',
      transform: 'translateY(-50%)',
      zIndex: 50,
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      alignItems: 'center',
    }}>
      {Array.from({ length: total }).map((_, i) => {
        const isActive = i === activeIndex;
        return (
          <div
            key={i}
            onClick={() => scrollTo(i)}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: isActive ? '#00E6C3' : hovered === i ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.18)',
              transform: isActive ? 'scale(1.6)' : 'scale(1)',
              transition: 'background 0.3s, transform 0.3s',
              cursor: 'pointer',
            }}
          />
        );
      })}
    </div>
  );
};

export default DotRail;
