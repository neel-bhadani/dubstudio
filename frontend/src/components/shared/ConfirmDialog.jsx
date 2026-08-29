import { useEffect, useRef } from 'react';
import { useTheme } from './ThemeContext';

const ConfirmDialog = ({ open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, onConfirm, onCancel }) => {
  const { colors } = useTheme();
  const backdropRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      ref={backdropRef}
      onClick={(e) => { if (e.target === backdropRef.current) onCancel(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 9998,
        background: 'rgba(0,0,0,0.55)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16,
      }}
    >
      <div style={{
        background: colors.surface,
        border: `1px solid ${colors.divider}`,
        borderRadius: 10,
        padding: '28px 30px 22px',
        maxWidth: 380,
        width: '100%',
        boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
      }}>
        <div style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontWeight: 600, fontSize: 15,
          color: colors.text, marginBottom: 8,
        }}>
          {title}
        </div>
        <div style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: 13, color: colors.textDim,
          lineHeight: 1.5, marginBottom: 22,
        }}>
          {message}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            onClick={onCancel}
            style={{
              padding: '8px 16px', borderRadius: 6,
              border: `1px solid ${colors.divider}`,
              background: 'transparent', color: colors.textDim,
              fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
              cursor: 'pointer',
            }}
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            style={{
              padding: '8px 16px', borderRadius: 6,
              border: 'none',
              background: danger ? colors.error : colors.accent,
              color: danger ? '#fff' : '#06070A',
              fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
              cursor: 'pointer', fontWeight: 500,
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
