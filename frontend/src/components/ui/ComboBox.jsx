import { useState, useRef, useEffect } from 'react';
import { useTheme } from '../shared/ThemeContext';

const ComboBox = ({ value, onChange, options, placeholder, style }) => {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState(value);
  const [filtered, setFiltered] = useState(options);
  const ref = useRef(null);

  useEffect(() => {
    setInput(value);
  }, [value]);

  useEffect(() => {
    setFiltered(
      options.filter((o) => o.toLowerCase().includes(input.toLowerCase()))
    );
  }, [input, options]);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleSelect = (opt) => {
    setInput(opt);
    setOpen(false);
    onChange(opt);
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInput(val);
    setOpen(true);
    onChange(val);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && open && filtered.length > 0) {
      handleSelect(filtered[0]);
    }
    if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div ref={ref} style={{ position: 'relative', ...style }}>
      <div style={{ borderBottom: `1px solid ${colors.divider}`, display: 'flex', alignItems: 'center', padding: '2px 0' }}>
        <input
          type="text"
          value={input}
          onChange={handleInputChange}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          style={{
            width: '100%',
            background: 'transparent',
            border: 'none',
            padding: '8px 0',
            color: colors.text,
            fontSize: '0.875rem',
            fontFamily: "'Space Grotesk', sans-serif",
            outline: 'none',
          }}
        />
        <svg
          onClick={() => setOpen((prev) => !prev)}
          viewBox="0 0 24 24"
          fill="none"
          stroke={colors.textFaint}
          strokeWidth="2"
          strokeLinecap="round"
          width="14"
          height="14"
          style={{ cursor: 'pointer', flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </div>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 50,
            marginTop: '4px',
            background: colors.surface,
            border: `1px solid ${colors.divider}`,
            borderRadius: '8px',
            maxHeight: '200px',
            overflowY: 'auto',
            boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
          }}
        >
          {filtered.length === 0 ? (
            <div style={{ padding: '10px 12px', fontSize: '0.75rem', color: colors.textFaint }}>No matches — type custom value</div>
          ) : (
            filtered.map((opt) => (
              <div
                key={opt}
                onClick={() => handleSelect(opt)}
                style={{
                  padding: '10px 12px',
                  fontSize: '0.8125rem',
                  color: colors.text,
                  cursor: 'pointer',
                  background: opt === input ? colors.accentSofter : 'transparent',
                  borderBottom: `1px solid ${colors.divider}`,
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = colors.surface2; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = opt === input ? colors.accentSofter : 'transparent'; }}
              >
                {opt}
              </div>
            ))
          )}
          {!filtered.some((o) => o === input) && input.trim() && (
            <div
              onClick={() => {
                setOpen(false);
                onChange(input);
              }}
              style={{
                padding: '10px 12px',
                fontSize: '0.75rem',
                color: colors.accent,
                cursor: 'pointer',
                fontFamily: "'JetBrains Mono', monospace",
                borderTop: `1px solid ${colors.divider}`,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = colors.surface2; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              + Use &quot;{input}&quot;
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ComboBox;
