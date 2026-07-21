import { useState } from 'react';
import { useTheme } from '../shared/ThemeContext';
import { ChevronRightIcon } from './icons';

export const Accordion = ({ title, children, defaultOpen = false }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const { colors } = useTheme();

  return (
    <div
      style={{
        borderBottom: `1px solid ${colors.divider}`,
      }}
    >
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '18px 0',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: '1rem',
          fontWeight: 500,
          color: colors.text,
          textAlign: 'left',
        }}
      >
        {title}
        <span
          style={{
            transform: `rotate(${isOpen ? 90 : 0}deg)`,
            transition: 'transform 0.25s ease',
            display: 'flex',
            color: colors.textDim,
            flexShrink: 0,
          }}
        >
          <ChevronRightIcon size={18} />
        </span>
      </button>
      <div
        style={{
          display: 'grid',
          gridTemplateRows: isOpen ? '1fr' : '0fr',
          transition: 'grid-template-rows 0.3s ease',
        }}
      >
        <div style={{ overflow: 'hidden' }}>
          <div style={{ paddingBottom: '18px', color: colors.textDim, fontSize: '0.9375rem', lineHeight: 1.7 }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
