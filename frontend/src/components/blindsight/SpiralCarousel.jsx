import { useState, useEffect, useRef, useCallback } from 'react';
import { useTheme } from '../shared/ThemeContext';

const CLONES_BEFORE = 4;
const CLONES_AFTER = 5;

const SpiralCarousel = ({ items, onSelectItem, overlayItems }) => {
  const { colors } = useTheme();
  const realCount = items.length;
  const allItems = [
    ...items.slice(-CLONES_BEFORE).map((m, i) => ({ ...m, _clone: true, _cloneIdx: i })),
    ...items.map((m) => ({ ...m, _clone: false })),
    ...items.slice(0, CLONES_AFTER).map((m, i) => ({ ...m, _clone: true, _cloneIdx: i + CLONES_BEFORE })),
  ];
  const totalCount = allItems.length;

  const angleBetween = 50;
  const totalAngle = angleBetween * totalCount;
  const baseL = 179.4 - 4 * angleBetween;

  const [curProgress, setCurProgress] = useState(0);
  const progressRef = useRef(0);
  const targetRef = useRef(0);
  const rawPosRef = useRef(0);
  const rafRef = useRef(null);
  const containerRef = useRef(null);
  const [windowWidth, setWindowWidth] = useState(1920);

  useEffect(() => {
    const onResize = () => {
      setWindowWidth(containerRef.current?.offsetWidth || 1920);
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const scrollStep = angleBetween / totalAngle;

  const stepScroll = useCallback(() => {
    const diff = 0.1 * (targetRef.current - progressRef.current);
    progressRef.current += diff;
    setCurProgress(progressRef.current);
    if (Math.abs(targetRef.current - progressRef.current) <= 1e-4) {
      rafRef.current = null;
    } else {
      rafRef.current = requestAnimationFrame(stepScroll);
    }
  }, []);

  const addProgress = useCallback((delta) => {
    targetRef.current += delta;
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(stepScroll);
    }
  }, [stepScroll]);

  const goNext = useCallback(() => {
    addProgress(scrollStep);
  }, [addProgress, scrollStep]);

  const goPrev = useCallback(() => {
    addProgress(-scrollStep);
  }, [addProgress, scrollStep]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); goNext(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); goPrev(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [goNext, goPrev]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      let dy = e.deltaY;
      if (Math.abs(dy) > 600) dy = 200 * Math.sign(dy);
      else if (Math.abs(dy) < 25) dy *= 10;
      rawPosRef.current += dy;
      if (rawPosRef.current > 0) {
        targetRef.current = Math.ceil(rawPosRef.current / 240) * scrollStep;
      } else {
        targetRef.current = Math.floor(rawPosRef.current / 240) * scrollStep;
      }
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(stepScroll);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scrollStep, stepScroll]);

  const dragRef = useRef({ dragging: false, startX: 0, startProgress: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const drag = dragRef.current;
    const onDown = (e) => {
      drag.dragging = true;
      drag.startX = e.clientX || e.touches?.[0]?.clientX || 0;
      drag.startProgress = targetRef.current;
    };
    const onUp = () => { drag.dragging = false; };
    const onMove = (e) => {
      if (!drag.dragging) return;
      const x = e.clientX || e.touches?.[0]?.clientX || 0;
      const diff = drag.startX - x;
      if (Math.abs(diff) > 40) {
        if (diff > 0) goNext();
        else goPrev();
        drag.dragging = false;
      }
    };
    el.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('mousemove', onMove);
    el.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('touchend', onUp);
    window.addEventListener('touchmove', onMove, { passive: true });
    return () => {
      el.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('mousemove', onMove);
      el.removeEventListener('touchstart', onDown);
      window.addEventListener('touchend', onUp);
      window.addEventListener('touchmove', onMove);
    };
  }, [goNext, goPrev]);

  const getItemStyle = (index, progress) => {
    const u = windowWidth / 1920;
    const a = totalAngle;
    const s = angleBetween;
    let l = -(progress - Math.floor(progress)) * a + baseL;
    l += index * s;
    if (l < 0) l += a;

    const n = l;
    const hide = n < 45;
    const isCenter = n > 170 && n < 220;
    const isBlurred = n < 135;
    const isInteractive = !hide;

    const i = Math.pow(1.33, n / s);
    const t = 2781.2067557 * u / i;
    const d = 25 * u;
    const scaleVal = t / 880;
    const opacity = Math.min((1 - n / a) * totalCount, 1);
    const brightness = (a - n) / (a - 300) * 0.65;
    const overlayOpacity = n / (a - 300) * 0.65;

    if (hide) {
      return { display: 'none', opacity: 0 };
    }

    return {
      display: 'block',
      opacity,
      transform: `rotate(${n + 180}deg) translate(${-t}px, ${d}px) scale(${scaleVal}) rotate(${n / 7 - 25}deg)`,
      filter: isBlurred && !isCenter ? 'blur(20px)' : 'none',
      pointerEvents: isInteractive ? 'auto' : 'none',
      brightness,
      overlayOpacity,
      isCenter,
    };
  };

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute', inset: 0,
        overflow: 'hidden',
        userSelect: 'none',
        cursor: 'grab',
      }}
    >
      <div style={{
        position: 'absolute', inset: 0,
        background: 'transparent',
      }} />

      <div style={{
        position: 'absolute',
        top: '48.5vh',
        left: '85.5vw',
        transformOrigin: '50% 50%',
      }}>
        {allItems.map((item, i) => {
          const s = getItemStyle(i, curProgress);
          if (s.display === 'none') return null;

          const isClone = item._clone;
          const displayItem = isClone
            ? items[(items.findIndex((m) => m.slug === item.slug) + realCount) % realCount]
            : item;

          const handleClick = () => {
            if (s.isCenter && !isClone) {
              onSelectItem?.(displayItem);
            } else {
              let l = -(curProgress - Math.floor(curProgress)) * totalAngle + baseL;
              l += i * angleBetween;
              const n = l < 0 ? l + totalAngle : l;
              const r = Math.round((n - 179.4) / angleBetween);
              addProgress(r * scrollStep);
            }
          };

          return (
            <div
              key={`${displayItem.id}-${i}`}
              onClick={handleClick}
              style={{
                position: 'absolute',
                top: 0, left: 0,
                width: '880px', height: '480px',
                marginTop: '-240px', marginLeft: '-440px',
                borderRadius: '12px',
                overflow: 'hidden',
                cursor: !isClone ? 'pointer' : 'default',
                transition: 'opacity 0.5s ease, filter 0.5s ease',
                opacity: s.opacity,
                transform: s.transform,
                filter: s.filter,
                pointerEvents: s.pointerEvents,
              }}
            >
              <div style={{
                width: '100%', height: '100%',
                background: displayItem.gradient || 'rgba(14, 14, 18, 0.9)',
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                position: 'relative',
              }}>
                <span style={{
                  fontSize: 'clamp(3rem, 8vw, 6rem)',
                  lineHeight: 1,
                  opacity: s.isCenter ? 1 : Math.max(0.2, s.brightness),
                  transition: 'opacity 0.3s',
                  color: colors.accent,
                }}>
                  {displayItem.icon || '●'}
                </span>
                <div style={{
                  marginTop: '16px',
                  textAlign: 'center',
                  padding: '0 24px',
                }}>
                  <div style={{
                    color: '#fff',
                    fontSize: 'clamp(1rem, 2.5vw, 1.8rem)',
                    fontFamily: "'Space Grotesk', sans-serif",
                    fontWeight: 300,
                    letterSpacing: '-0.02em',
                    opacity: s.isCenter ? 1 : 0.5,
                    transition: 'opacity 0.3s',
                  }}>
                    {displayItem.title}
                  </div>
                  <div style={{
                    color: 'rgba(255,255,255,0.5)',
                    fontSize: 'clamp(0.5rem, 0.8vw, 0.75rem)',
                    fontFamily: "'Space Grotesk', sans-serif",
                    fontWeight: 300,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    marginTop: '6px',
                    opacity: s.isCenter ? 1 : 0.3,
                    transition: 'opacity 0.3s',
                  }}>
                    {displayItem.subtitle || displayItem.description}
                  </div>
                </div>
              </div>
              {!s.isCenter && (
                <div style={{
                  position: 'absolute', inset: 0,
                  background: `rgba(0,0,0,${s.overlayOpacity})`,
                  transition: 'background 0.3s',
                }} />
              )}
              {s.isCenter && (
                <div
                  style={{
                    position: 'absolute', bottom: '24px', left: '24px',
                    zIndex: 10,
                  }}
                >
                  <div style={{
                    color: '#fff',
                    fontSize: 'clamp(0.375rem, 0.5vw, 0.6rem)',
                    fontFamily: "'Space Grotesk', sans-serif",
                    fontWeight: 300, letterSpacing: '-0.02em',
                    marginBottom: '4px',
                    opacity: 0.5,
                  }}>
                    {displayItem.number}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <span style={{
                      color: '#fff',
                      fontSize: 'clamp(0.125rem, 0.15rem, 0.15rem)',
                      fontWeight: 700,
                      marginRight: '10px',
                    }}>
                      Explore →
                    </span>
                    <span style={{
                      color: colors.accent,
                      fontSize: 'clamp(0.375rem, 0.5vw, 0.6rem)',
                      fontFamily: "'Space Grotesk', sans-serif",
                      fontWeight: 300,
                    }}>
                      {displayItem.title}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {overlayItems}
    </div>
  );
};

export default SpiralCarousel;
