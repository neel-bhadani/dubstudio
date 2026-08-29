import { useTheme } from '../shared/ThemeContext';

export const EmptyState = ({ title, description, action, icon }) => {
  const { colors } = useTheme();

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      textAlign: 'center',
      padding: '64px 32px',
      border: `1px dashed ${colors.divider}`,
      borderRadius: '12px',
    }}>
      {icon && (
        <div style={{ color: colors.textFaint, marginBottom: '16px' }}>
          {icon}
        </div>
      )}
      <h3 style={{
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: '1.125rem',
        fontWeight: 600,
        color: colors.text,
        margin: 0,
      }}>
        {title}
      </h3>
      {description && (
        <p style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: '0.875rem',
          color: colors.textDim,
          margin: '8px 0 0',
          maxWidth: '360px',
        }}>
          {description}
        </p>
      )}
      {action && (
        <button
          onClick={action.onClick}
          style={{
            marginTop: '24px',
            background: colors.accentGrad,
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            padding: '9px 16px',
            fontFamily: "'Space Grotesk', sans-serif",
            fontWeight: 500,
            fontSize: '0.8125rem',
            cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(0,230,195,0.25)',
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
};
