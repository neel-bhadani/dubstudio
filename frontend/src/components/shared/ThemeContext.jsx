import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { darkColors } from '../../styles/theme';

const ThemeContext = createContext(null);

export const useTheme = () => useContext(ThemeContext);

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export const ThemeProvider = ({ children }) => {
  const [brightness, setBrightnessState] = useState(() => {
    try {
      const saved = localStorage.getItem('brightness');
      return saved ? clamp(parseFloat(saved), 0.3, 1.5) : 1.0;
    } catch { return 1.0; }
  });

  const setBrightness = useCallback((val) => {
    const clamped = clamp(val, 0.3, 1.5);
    setBrightnessState(clamped);
    try { localStorage.setItem('brightness', String(clamped)); } catch { }
  }, []);

  useEffect(() => {
    document.documentElement.style.filter = `brightness(${brightness})`;
    return () => { document.documentElement.style.filter = ''; };
  }, [brightness]);

  return (
    <ThemeContext.Provider value={{ brightness, setBrightness, colors: darkColors }}>
      {children}
    </ThemeContext.Provider>
  );
};
