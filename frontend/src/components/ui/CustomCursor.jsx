import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../shared/ThemeContext';

const INTERACTIVE = 'a, [role="button"], [tabindex]:not([tabindex="-1"]), .hoverable, [data-cursor]';

const CustomCursor = () => {
  const dotRef = useRef(null);
  const ringRef = useRef(null);
  const pos = useRef({ x: -100, y: -100 });
  const target = useRef({ x: -100, y: -100 });
  const raf = useRef(null);
  const [hovering, setHovering] = useState(false);
  const { colors } = useTheme();

  const prefersReduced = typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = typeof window !== 'undefined'
    && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  useEffect(() => {
    if (prefersReduced || isTouch) return;

    const onMove = (e) => {
      target.current = { x: e.clientX, y: e.clientY };
      const el = e.target;
      const match = el ? (el.matches(INTERACTIVE) || el.closest(INTERACTIVE)) : null;
      setHovering(!!match);
    };

    document.addEventListener('mousemove', onMove, { passive: true });

    const tick = () => {
      const dx = target.current.x - pos.current.x;
      const dy = target.current.y - pos.current.y;
      pos.current.x += dx * 0.15;
      pos.current.y += dy * 0.15;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate(${target.current.x}px, ${target.current.y}px)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate(${pos.current.x}px, ${pos.current.y}px)`;
      }

      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);

    return () => {
      document.removeEventListener('mousemove', onMove);
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, []);

  if (prefersReduced || isTouch) return null;

  return (
    <>
      <div
        ref={dotRef}
        style={{
          position: 'fixed', top: -3, left: -3,
          width: hovering ? 20 : 6, height: hovering ? 20 : 6,
          borderRadius: '50%',
          background: hovering ? 'transparent' : colors.accent,
          border: hovering ? `1.5px solid ${colors.accent}` : 'none',
          pointerEvents: 'none',
          zIndex: 99999,
          mixBlendMode: 'difference',
          transition: 'width 0.25s, height 0.25s, background 0.25s, border 0.25s',
        }}
      />
      <div
        ref={ringRef}
        style={{
          position: 'fixed', top: -12, left: -12,
          width: 24, height: 24,
          borderRadius: '50%',
          border: `1px solid ${colors.accent}`,
          opacity: 0.5,
          pointerEvents: 'none',
          zIndex: 99998,
          mixBlendMode: 'difference',
          transition: 'width 0.3s, height 0.3s, opacity 0.3s',
        }}
      />
    </>
  );
};

export default CustomCursor;
