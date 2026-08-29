import { useTheme } from '../shared/ThemeContext';

export const FilterChips = ({ options, active, onChange }) => {
  const { colors } = useTheme();

  const items = options.map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o
  );

  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 20 }}>
      {items.map((opt) => {
        const isActive = active === opt.value;
        return (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: '0.6875rem',
              letterSpacing: '0.05em',
              padding: '5px 14px',
              borderRadius: 9999,
              border: `1px solid ${isActive ? colors.accent : colors.divider}`,
              background: isActive ? `${colors.accent}18` : 'transparent',
              color: isActive ? colors.accent : colors.textDim,
              cursor: 'pointer',
              textTransform: 'uppercase' ,
              transition: 'border-color 0.2s, background 0.2s, color 0.2s',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
