import { useState, useEffect } from 'react';

/**
 * Returns true while the viewport is narrower than `breakpoint` px.
 * Defaults to 768 (standard tablet breakpoint).
 */
export function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < breakpoint);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < breakpoint);
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [breakpoint]);

  return isMobile;
}