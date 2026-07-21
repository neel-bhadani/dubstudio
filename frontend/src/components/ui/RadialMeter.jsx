import { useTheme } from '../shared/ThemeContext';

export const RadialMeter = ({ size = 120, progress = 0, strokeWidth = 6, label, sublabel }) => {
  const { colors } = useTheme();
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const center = size / 2;
  const offset = circ - (progress / 100) * circ;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={center} cy={center} r={r} fill="none" stroke={colors.surface2} strokeWidth={strokeWidth} />
        <circle
          cx={center} cy={center} r={r} fill="none"
          stroke={colors.accent}
          strokeWidth={strokeWidth} strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${center} ${center})`}
          style={{ transition: 'stroke-dashoffset 0.3s ease' }}
        />
        <text x={center} y={center - (sublabel ? 6 : 0)} textAnchor="middle" dominantBaseline="central"
          fill={colors.text} fontFamily="'Inter', sans-serif" fontSize={size * 0.22} fontWeight={300}>
          {Math.round(progress)}%
        </text>
        {sublabel && (
          <text x={center} y={center + 14} textAnchor="middle" dominantBaseline="central"
            fill={colors.textDim} fontFamily="'Inter', sans-serif" fontSize={size * 0.1}>
            {sublabel}
          </text>
        )}
      </svg>
      {label && (
        <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.6875rem', color: colors.textDim }}>
          {label}
        </span>
      )}
    </div>
  );
};
