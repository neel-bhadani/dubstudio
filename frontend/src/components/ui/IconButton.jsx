import { useTheme } from '../shared/ThemeContext';

/**
 * @param {{ icon: React.ReactNode, onClick?: () => void, variant?: 'default'|'danger', label: string }} props
 */
export const IconButton = ({ icon, onClick, variant = 'default', label }) => {
  const { colors } = useTheme();

  const isDanger = variant === 'danger';

  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      style={{
        border: `1px solid ${isDanger ? colors.dangerDim : colors.divider}`,
        borderRadius: '8px',
        background: 'transparent',
        padding: '8px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: isDanger ? colors.danger : colors.textDim,
        cursor: 'pointer',
        outline: 'none',
        transition: 'background .15s, color .15s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = isDanger ? colors.dangerDim : colors.surface2;
        e.currentTarget.style.color = isDanger ? colors.danger : colors.text;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
        e.currentTarget.style.color = isDanger ? colors.danger : colors.textDim;
      }}
    >
      {icon}
    </button>
  );
};
