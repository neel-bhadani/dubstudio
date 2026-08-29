import { useTheme } from '../shared/ThemeContext';

const BARS = [4,7,12,9,14,18,11,16,20,14,10,8,15,22,18,12,9,16,13,19,15,10,6,11];

export const Waveform = ({ height = 24, barWidth = 3, color, active = false, bars = BARS }) => {
  const { colors } = useTheme();
  const waveColor = color || (active ? colors.accent : colors.textFaint);

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: `${height}px` }}>
      {bars.map((h, i) => (
        <div
          key={i}
          style={{
            width: `${barWidth}px`,
            borderRadius: '2px',
            background: waveColor,
            height: `${Math.max(2, h * (height / 28))}px`,
            opacity: active ? 0.8 : 0.35,
            transition: 'opacity 0.2s',
          }}
        />
      ))}
    </div>
  );
};
