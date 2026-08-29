import { useTheme } from '../shared/ThemeContext';

export const Button = ({ children, variant = 'primary', size = 'md', onClick, disabled, style, fullWidth, ...props }) => {
  const { colors } = useTheme();

  const sizes = {
    sm: { padding: '7px 16px', fontSize: '0.75rem' },
    md: { padding: '9px 22px', fontSize: '0.8125rem' },
    lg: { padding: '11px 30px', fontSize: '0.875rem' },
  };

  const vars = {
    primary: {
      background: colors.accentGrad,
      color: '#fff',
      border: 'none',
      boxShadow: `0 4px 20px ${colors.accentGlow}`,
    },
    secondary: {
      background: 'transparent',
      color: colors.accent,
      border: `1px solid ${colors.accentDim}`,
    },
    ghost: {
      background: 'transparent',
      color: colors.textDim,
      border: `1px solid ${colors.divider}`,
    },
  };

  const s = sizes[size] || sizes.md;
  const v = vars[variant] || vars.primary;

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        fontFamily: "'Space Grotesk', sans-serif",
        fontWeight: 500,
        borderRadius: 8,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        letterSpacing: '0.01em',
        transition: 'opacity 0.15s, transform 0.15s',
        ...s, ...v,
        ...(fullWidth ? { width: '100%' } : {}),
        ...style,
      }}
      onMouseEnter={(e) => { if (!disabled) e.currentTarget.style.transform = 'scale(1.02)'; }}
      onMouseLeave={(e) => { if (!disabled) e.currentTarget.style.transform = 'scale(1)'; }}
      {...props}
    >
      {children}
    </button>
  );
};
