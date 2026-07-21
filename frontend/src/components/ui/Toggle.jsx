import { useTheme } from '../shared/ThemeContext';

export const Toggle = ({ options, selected, onChange, size = 'md' }) => {
  const { colors } = useTheme();

  const height = size === 'sm' ? 32 : 40;
  const pad = 3;

  return (
    <div
      style={{
        display: 'inline-flex',
        background: colors.glassBg,
        borderRadius: '9999px',
        padding: `${pad}px`,
        gap: '2px',
        border: `1px solid ${colors.glassBorder}`,
      }}
    >
      {options.map((opt) => {
        const active = selected === opt.value;
        return (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            style={{
              position: 'relative',
              padding: `0 ${size === 'sm' ? 14 : 18}px`,
              height: `${height - pad * 2}px`,
              borderRadius: '9999px',
              border: 'none',
              background: active ? colors.accentGrad : 'transparent',
              color: active ? '#fff' : colors.textDim,
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: size === 'sm' ? '0.75rem' : '0.8125rem',
              fontWeight: 500,
              cursor: 'pointer',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
