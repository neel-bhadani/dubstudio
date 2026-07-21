import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { useTheme } from './ThemeContext';

const ToastContext = createContext(null);

export const useToast = () => useContext(ToastContext);

let idCounter = 0;

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    const id = ++idCounter;
    setToasts((prev) => [...prev, { id, message, type, exiting: false }]);
    setTimeout(() => {
      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
      );
      setTimeout(() => removeToast(id), 350);
    }, 4000);
  }, [removeToast]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <ToastContainer toasts={toasts} onClose={removeToast} />
      <style>{keyframes}</style>
    </ToastContext.Provider>
  );
};

const ToastContainer = ({ toasts, onClose }) => (
  <div style={{
    position: 'fixed',
    top: '16px',
    right: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    zIndex: 9999,
    maxWidth: 'min(380px, calc(100vw - 32px))',
    pointerEvents: 'none',
  }}>
    {toasts.map((t) => (
      <ToastItem key={t.id} toast={t} onClose={() => onClose(t.id)} />
    ))}
  </div>
);

const ToastItem = ({ toast, onClose }) => {
  const { colors } = useTheme();
  const [mounted, setMounted] = useState(false);
  const raf = useRef(null);

  const typeConfig = {
    success: { border: colors.success, icon: 'M20 6L9 17l-5-5' },
    error: { border: colors.error, icon: 'M18 6L6 18M6 6l12 12' },
    warning: { border: colors.accent, icon: 'M12 9v4M12 17h.01' },
  };
  const t = typeConfig[toast.type] || typeConfig.success;

  useEffect(() => {
    raf.current = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf.current);
  }, []);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '10px',
        background: `color-mix(in srgb, ${colors.elevated} 85%, transparent)`,
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: `1px solid ${colors.divider}`,
        borderLeft: `3px solid ${t.border}`,
        borderRadius: '10px',
        padding: '12px 16px',
        color: colors.text,
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: '0.8125rem',
        lineHeight: 1.5,
        boxShadow: '0 8px 32px rgba(0,0,0,0.25)',
        pointerEvents: 'auto',
        position: 'relative',
        overflow: 'hidden',
        animation: toast.exiting
          ? 'toast-out 0.35s cubic-bezier(0.4, 0, 1, 1) forwards'
          : mounted
            ? 'toast-in 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards'
            : 'none',
        opacity: mounted ? undefined : 0,
        transform: mounted ? undefined : 'translateX(120%)',
      }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke={t.border} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: '16px', height: '16px', flexShrink: 0, marginTop: '2px' }}>
        <path d={t.icon} />
      </svg>
      <span style={{ flex: 1 }}>{toast.message}</span>
      <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: colors.textFaint, cursor: 'pointer', flexShrink: 0, padding: 0, width: '16px', height: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-label="Dismiss">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" width="14" height="14">
          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>

      <span style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        height: '2px',
        background: t.border,
        animation: 'toast-progress 4s linear forwards',
        borderRadius: '0 0 0 2px',
      }} />
    </div>
  );
};

const keyframes = `
@keyframes toast-in {
  from { transform: translateX(120%); opacity: 0; }
  to   { transform: translateX(0);    opacity: 1; }
}
@keyframes toast-out {
  from { transform: translateX(0);    opacity: 1; }
  to   { transform: translateX(120%); opacity: 0; }
}
@keyframes toast-progress {
  from { width: 100%; }
  to   { width: 0%; }
}
`;
