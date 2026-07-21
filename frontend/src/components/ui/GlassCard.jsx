import { useTheme } from '../shared/ThemeContext';

export const GlassCard = ({ children, style, onClick, variant = 'default', padding = 'md', interactive = false, ...props }) => {
  const { colors } = useTheme();

  const pad = {
    none: '0', sm: '12px', md: '16px', lg: '24px', xl: '32px',
  };

  const variants = {
    default: {
      background: 'rgba(14, 14, 18, 0.85)',
      border: `1px solid ${colors.divider}`,
    },
    elevated: {
      background: 'rgba(20, 20, 26, 0.88)',
      border: `1px solid ${colors.glassBorder}`,
    },
    glass: {
      background: 'rgba(14, 14, 18, 0.6)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      border: `1px solid ${colors.divider}`,
    },
  };

  const v = variants[variant] || variants.default;

  return (
    <div
      onClick={onClick}
      style={{
        borderRadius: 12,
        padding: pad[padding] || pad.md,
        ...v,
        ...(interactive ? { cursor: 'pointer', transition: 'border-color 0.2s, transform 0.2s' } : {}),
        ...style,
      }}
      onMouseEnter={(e) => {
        if (interactive) {
          e.currentTarget.style.borderColor = colors.accentDim;
          e.currentTarget.style.transform = 'translateY(-1px)';
        }
      }}
      onMouseLeave={(e) => {
        if (interactive) {
          e.currentTarget.style.borderColor = colors.divider;
          e.currentTarget.style.transform = 'none';
        }
      }}
      {...props}
    >
      {children}
    </div>
  );
};
