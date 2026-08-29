import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../components/shared/ThemeContext';

const CYAN = '#00e5ff';
const MAGENTA = '#ff2fb0';

const useInView = (threshold = 0.15) => {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return [ref, visible];
};

const Section = ({ children, style }) => {
  const [ref, visible] = useInView();
  return (
    <div
      ref={ref}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(32px)',
        transition: 'opacity 0.7s ease, transform 0.7s ease',
        ...style,
      }}
    >
      {children}
    </div>
  );
};

const SectionLabel = ({ children, colors }) => (
  <div style={{
    fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase',
    color: CYAN, marginBottom: 14,
    fontFamily: "'JetBrains Mono', monospace",
  }}>
    {children}
  </div>
);

const SectionTitle = ({ children, colors }) => (
  <div style={{
    fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
    fontSize: 'clamp(24px, 3vw, 34px)', lineHeight: 1.2, marginBottom: 14,
  }}>
    {children}
  </div>
);

const SectionDesc = ({ children, colors }) => (
  <div style={{ color: colors.textDim, fontSize: 14.5, lineHeight: 1.7, maxWidth: 620 }}>
    {children}
  </div>
);

/* ─── Hero animated skeleton visual ─── */
const HeroVisual = () => {
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W, H;

    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      W = rect.width;
      H = rect.height;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const joints = [
      [0.5, 0.12], [0.42, 0.22], [0.58, 0.22], [0.36, 0.34],
      [0.64, 0.34], [0.44, 0.46], [0.56, 0.46], [0.38, 0.58],
      [0.62, 0.58], [0.42, 0.7], [0.58, 0.7], [0.36, 0.82],
      [0.64, 0.82], [0.32, 0.88], [0.68, 0.88],
    ];
    const bones = [
      [0, 1], [0, 2], [1, 3], [2, 4], [1, 5], [2, 6],
      [5, 6], [3, 7], [4, 8], [5, 9], [6, 10],
      [7, 11], [8, 12], [11, 13], [12, 14],
    ];
    const faceDots = [];
    for (let i = 0; i < 68; i++) {
      const a = (i / 68) * Math.PI * 2 - Math.PI / 2;
      const r = 0.08 + Math.random() * 0.025;
      faceDots.push([0.5 + Math.cos(a) * r, 0.16 + Math.sin(a) * r * 0.6]);
    }

    const start = performance.now();

    const draw = () => {
      const t = (performance.now() - start) / 1000;
      ctx.clearRect(0, 0, W, H);

      const scanY = (t * 60 % (H + 40)) - 20;
      const grad = ctx.createLinearGradient(0, scanY - 18, 0, scanY + 18);
      grad.addColorStop(0, 'rgba(0,229,255,0)');
      grad.addColorStop(0.5, 'rgba(0,229,255,0.08)');
      grad.addColorStop(1, 'rgba(0,229,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, scanY - 18, W, 36);

      ctx.strokeStyle = 'rgba(255,47,176,0.06)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const gy = H * (0.1 + i * 0.16);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      const sway = Math.sin(t * 0.8) * 0.03;
      const bonesToDraw = bones.filter((_, i) => i % 3 !== 0 || Math.sin(t + i) > -0.3);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      bonesToDraw.forEach(([a, b]) => {
        const ax = (joints[a][0] + sway) * W, ay = joints[a][1] * H;
        const bx = (joints[b][0] + sway) * W, by = joints[b][1] * H;
        const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2 + a + b));
        ctx.strokeStyle = `rgba(0,229,255,${0.25 + pulse * 0.45})`;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      });

      joints.forEach(([jx, jy]) => {
        const x = (jx + sway) * W, y = jy * H;
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = CYAN;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,229,255,0.12)';
        ctx.fill();
      });

      faceDots.forEach(([fx, fy]) => {
        const x = (fx + sway) * W, y = fy * H;
        const flicker = Math.sin(t * 3 + fx * 20) > 0.2 ? 1 : 0.3;
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,47,176,${0.35 + flicker * 0.45})`;
        ctx.fill();
      });

      const headX = (0.5 + sway) * W, headY = 0.12 * H;
      ctx.beginPath();
      ctx.arc(headX, headY, 12, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,47,176,${0.3 + 0.3 * Math.sin(t * 1.5)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      animRef.current = requestAnimationFrame(draw);
    };
    animRef.current = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animRef.current);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
    />
  );
};

/* ─── Pipeline arrow ─── */
const Arrow = ({ colors, mobile }) => (
  <div style={{
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    ...(mobile
      ? { width: 2, height: 24, margin: '0 auto' }
      : { height: 2, width: 32, flexShrink: 0 }),
  }}>
    <div style={{
      background: `linear-gradient(${mobile ? '180deg' : '90deg'}, ${CYAN}, ${MAGENTA})`,
      borderRadius: 1,
      ...(mobile ? { width: 2, height: '100%' } : { height: 2, width: '100%' }),
    }} />
  </div>
);

/* ─── Pipeline step box ─── */
const PipelineStep = ({ label, colors, mobile }) => (
  <div style={{
    padding: mobile ? '10px 12px' : '12px 18px',
    border: `1px solid rgba(0,229,255,0.2)`,
    borderRadius: 8,
    background: 'rgba(0,229,255,0.04)',
    textAlign: 'center',
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 11,
    letterSpacing: '0.04em',
    color: colors.text,
    whiteSpace: 'nowrap',
  }}>
    {label}
  </div>
);

/* ─── Capability card icons (CSS-drawn) ─── */
const PoseIcon = () => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
    <circle cx="20" cy="6" r="3" fill={CYAN} opacity="0.9" />
    <line x1="20" y1="9" x2="20" y2="22" stroke={CYAN} strokeWidth="2" strokeLinecap="round" />
    <line x1="20" y1="13" x2="10" y2="20" stroke={CYAN} strokeWidth="2" strokeLinecap="round" />
    <line x1="20" y1="13" x2="30" y2="20" stroke={CYAN} strokeWidth="2" strokeLinecap="round" />
    <line x1="20" y1="22" x2="13" y2="35" stroke={CYAN} strokeWidth="2" strokeLinecap="round" />
    <line x1="20" y1="22" x2="27" y2="35" stroke={CYAN} strokeWidth="2" strokeLinecap="round" />
    <circle cx="20" cy="6" r="5" stroke={CYAN} strokeWidth="0.8" opacity="0.25" />
    <circle cx="10" cy="20" r="3" stroke={CYAN} strokeWidth="0.8" opacity="0.25" />
    <circle cx="30" cy="20" r="3" stroke={CYAN} strokeWidth="0.8" opacity="0.25" />
    <circle cx="13" cy="35" r="3" stroke={CYAN} strokeWidth="0.8" opacity="0.25" />
    <circle cx="27" cy="35" r="3" stroke={CYAN} strokeWidth="0.8" opacity="0.25" />
  </svg>
);

const FaceIcon = () => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
    <ellipse cx="20" cy="18" rx="12" ry="14" stroke={MAGENTA} strokeWidth="1.5" opacity="0.4" />
    {[...Array(68)].map((_, i) => {
      const a = (i / 68) * Math.PI * 2 - Math.PI / 2;
      const rx = 10 + Math.sin(i * 0.5) * 2;
      const ry = 12 + Math.cos(i * 0.4) * 1.5;
      return (
        <circle
          key={i}
          cx={20 + Math.cos(a) * rx}
          cy={18 + Math.sin(a) * ry}
          r="0.9"
          fill={MAGENTA}
          opacity={0.4 + 0.6 * Math.abs(Math.sin(i * 0.3))}
        />
      );
    })}
  </svg>
);

const EmotionIcon = () => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
    <circle cx="20" cy="20" r="14" stroke={MAGENTA} strokeWidth="1.5" opacity="0.5" />
    <circle cx="14" cy="16" r="2" fill={MAGENTA} opacity="0.8" />
    <circle cx="26" cy="16" r="2" fill={MAGENTA} opacity="0.8" />
    <path d="M13 25 Q20 31 27 25" stroke={MAGENTA} strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.8" />
    <rect x="3" y="30" width="6" height="4" rx="1" fill={CYAN} opacity="0.5" />
    <rect x="10" y="33" width="6" height="3" rx="1" fill={MAGENTA} opacity="0.5" />
    <rect x="17" y="28" width="6" height="6" rx="1" fill={CYAN} opacity="0.4" />
    <rect x="24" y="31" width="6" height="5" rx="1" fill={MAGENTA} opacity="0.4" />
    <rect x="31" y="29" width="6" height="5" rx="1" fill={CYAN} opacity="0.5" />
  </svg>
);

const CameraIcon = () => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
    <rect x="4" y="10" width="32" height="22" rx="3" stroke={CYAN} strokeWidth="1.5" opacity="0.5" />
    <rect x="15" y="6" width="10" height="6" rx="1" stroke={CYAN} strokeWidth="1" opacity="0.3" />
    <circle cx="20" cy="21" r="7" stroke={CYAN} strokeWidth="1.5" opacity="0.7" />
    <circle cx="20" cy="21" r="4" stroke={CYAN} strokeWidth="0.8" opacity="0.35" />
    <circle cx="20" cy="21" r="1.5" fill={CYAN} opacity="0.9" />
    <line x1="4" y1="16" x2="36" y2="16" stroke={MAGENTA} strokeWidth="0.5" opacity="0.2" strokeDasharray="2 2" />
    <line x1="4" y1="26" x2="36" y2="26" stroke={MAGENTA} strokeWidth="0.5" opacity="0.2" strokeDasharray="2 2" />
  </svg>
);

/* ─── MoCapLensPage ─── */
const MoCapLensPage = () => {
  const { colors } = useTheme();
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const capabilities = [
    {
      icon: <PoseIcon />,
      title: 'Body Movement',
      desc: '17-point skeletal pose estimation captures full body kinematics — joints, limbs, and posture — every frame.',
    },
    {
      icon: <FaceIcon />,
      title: 'Facial Movement',
      desc: '68-point facial landmark tracking maps micro-expressions and subtle muscle movements with precision.',
    },
    {
      icon: <EmotionIcon />,
      title: 'Facial Expression',
      desc: '7-class FER+ expression classification reads the emotional tone behind every facial movement.',
    },
    {
      icon: <CameraIcon />,
      title: 'Camera Movement',
      desc: '8-class motion detection — static, pan-left, pan-right, tilt-up, tilt-down, zoom-in, zoom-out, and shake.',
    },
  ];

  const pipelineSteps = [
    'Video Upload', 'Frame Extraction', 'Shared Backbone', '4 Heads', 'JSON Timeline',
  ];

  const useCases = [
    { title: 'Animation', desc: 'Real-time skeletal data for character rigging and motion-driven animation pipelines.' },
    { title: 'Video Analytics', desc: 'Understand human behavior and camera intent across surveillance and marketing content.' },
    { title: 'Content Moderation', desc: 'Detect and classify facial expressions and body language at scale for platform safety.' },
    { title: 'Film & Editing', desc: 'Power editors with frame-level insight on camera moves and actor performance.' },
    { title: 'Character Analysis', desc: 'Quantify performance energy, expression arcs, and movement patterns across takes.' },
    { title: 'Research', desc: 'Open structured datasets for affective computing, HCI, and biomechanics research.' },
  ];

  return (
    <div style={{
      minHeight: '100vh',
      background: colors.bg,
      color: colors.text,
      fontFamily: "'Space Grotesk', sans-serif",
      overflowX: 'hidden',
    }}>
      {/* ── HERO ── */}
      <Section style={{ position: 'relative', minHeight: '100vh', display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0 }}>
          <HeroVisual />
          <div style={{
            position: 'absolute', inset: 0,
            background: `linear-gradient(180deg, ${colors.bg} 0%, transparent 30%, transparent 70%, ${colors.bg} 100%)`,
          }} />
        </div>

        <div style={{
          position: 'relative', zIndex: 2,
          maxWidth: 1200, margin: '0 auto', padding: isMobile ? '80px 24px 60px' : '120px 48px 80px',
          width: '100%',
        }}>
          <SectionLabel colors={colors}>
            <span style={{ color: MAGENTA }}>●</span> MoCapLens
          </SectionLabel>

          <div style={{
            fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
            fontSize: 'clamp(36px, 6vw, 72px)', lineHeight: 1.05,
            marginBottom: 20, maxWidth: 700,
          }}>
            <span style={{ color: CYAN }}>One</span> model.{' '}
            <span style={{ color: MAGENTA }}>Every</span> frame.{' '}
            Every movement.
          </div>

          <div style={{ color: colors.textDim, fontSize: 'clamp(14px, 1.6vw, 17px)', lineHeight: 1.75, maxWidth: 540, marginBottom: 36 }}>
            MoCapLens extracts body pose, facial landmarks, emotional expression, and camera motion from every frame of video — all in a single forward pass through one shared model.
          </div>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <a href="#" style={{
              padding: '13px 28px', borderRadius: 8,
              background: CYAN, color: '#06070A',
              fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5,
              letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600,
              textDecoration: 'none', cursor: 'pointer', transition: 'opacity 0.2s',
            }}
              onMouseEnter={e => e.currentTarget.style.opacity = '0.85'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}
            >
              Try MoCapLens
            </a>
            <a href="#" style={{
              padding: '13px 28px', borderRadius: 8,
              border: `1px solid ${colors.borderStrong}`, background: 'transparent',
              color: colors.text,
              fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5,
              letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 500,
              textDecoration: 'none', cursor: 'pointer', transition: 'border-color 0.2s',
            }}
              onMouseEnter={e => e.currentTarget.style.borderColor = MAGENTA}
              onMouseLeave={e => e.currentTarget.style.borderColor = colors.borderStrong}
            >
              View on GitHub
            </a>
          </div>
        </div>
      </Section>

      {/* ── FOUR CAPABILITIES ── */}
      <Section style={{
        maxWidth: 1200, margin: '0 auto',
        padding: isMobile ? '60px 24px' : '100px 48px',
      }}>
        <SectionLabel colors={colors}>What It Does</SectionLabel>
        <SectionTitle colors={colors}>Four capabilities. One pass.</SectionTitle>
        <SectionDesc colors={colors}>
          Every frame is processed once. Four task-specific heads read from the same shared features — body, face, expression, and camera — all simultaneously.
        </SectionDesc>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(250px, 1fr))',
          gap: 18, marginTop: 40,
        }}>
          {capabilities.map((cap) => (
            <div
              key={cap.title}
              style={{
                padding: '28px 24px',
                border: `1px solid ${colors.glassBorder}`,
                borderRadius: 10,
                background: colors.surface,
                transition: 'transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease',
                cursor: 'default',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = 'translateY(-4px)';
                e.currentTarget.style.borderColor = 'rgba(0,229,255,0.35)';
                e.currentTarget.style.boxShadow = '0 8px 32px rgba(0,229,255,0.1)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.borderColor = colors.glassBorder;
                e.currentTarget.style.boxShadow = 'none';
              }}
            >
              <div style={{ marginBottom: 16 }}>{cap.icon}</div>
              <div style={{
                fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600,
                fontSize: 16, marginBottom: 8,
              }}>
                {cap.title}
              </div>
              <div style={{ color: colors.textDim, fontSize: 13.5, lineHeight: 1.65 }}>
                {cap.desc}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ── HOW IT WORKS ── */}
      <Section style={{
        maxWidth: 1200, margin: '0 auto',
        padding: isMobile ? '60px 24px' : '100px 48px',
      }}>
        <SectionLabel colors={colors}>Pipeline</SectionLabel>
        <SectionTitle colors={colors}>How it works</SectionTitle>
        <SectionDesc colors={colors}>
          A clean five-stage pipeline — from raw video to structured JSON — with no manual steps in between.
        </SectionDesc>

        {isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0, marginTop: 40 }}>
            {pipelineSteps.map((step, i) => (
              <div key={step} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <PipelineStep label={step} colors={colors} mobile />
                {i < pipelineSteps.length - 1 && <Arrow colors={colors} mobile />}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginTop: 40, flexWrap: 'wrap', justifyContent: 'center' }}>
            {pipelineSteps.map((step, i) => (
              <div key={step} style={{ display: 'flex', alignItems: 'center' }}>
                <PipelineStep label={step} colors={colors} />
                {i < pipelineSteps.length - 1 && <Arrow colors={colors} />}
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* ── ARCHITECTURE ── */}
      <Section style={{
        maxWidth: 1200, margin: '0 auto',
        padding: isMobile ? '60px 24px' : '100px 48px',
      }}>
        <SectionLabel colors={colors}>Under the Hood</SectionLabel>
        <SectionTitle colors={colors}>Architecture</SectionTitle>
        <SectionDesc colors={colors} style={{ marginBottom: 40 }}>
          One shared CNN backbone extracts rich visual features from each frame. Four lightweight, task-specific heads branch off those same features in a single forward pass — trained jointly for temporal and semantic consistency across all outputs.
        </SectionDesc>

        {/* Architecture diagram */}
        <div style={{
          display: 'flex', flexDirection: isMobile ? 'column' : 'row',
          alignItems: 'center', justifyContent: 'center', gap: isMobile ? 0 : 0,
        }}>
          {/* Backbone */}
          <div style={{
            padding: '20px 28px',
            border: `1.5px solid ${CYAN}`,
            borderRadius: 10,
            background: 'rgba(0,229,255,0.05)',
            textAlign: 'center',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12, letterSpacing: '0.04em',
            color: CYAN, fontWeight: 500,
            ...(isMobile ? { width: '100%', marginBottom: 0 } : {}),
          }}>
            Shared CNN Backbone
          </div>

          {/* Branch lines (desktop) */}
          {!isMobile && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 16px' }}>
              {[0, 1, 2, 3].map(i => (
                <div key={i} style={{
                  width: 28, height: 2,
                  background: `linear-gradient(90deg, ${CYAN}, ${MAGENTA})`,
                  borderRadius: 1,
                }} />
              ))}
            </div>
          )}

          {/* Mobile vertical connector */}
          {isMobile && (
            <div style={{
              width: 2, height: 24,
              background: `linear-gradient(180deg, ${CYAN}, ${MAGENTA})`,
              borderRadius: 1,
              margin: '0 auto',
            }} />
          )}

          {/* 4 heads */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
            gap: 12,
            ...(isMobile ? { width: '100%' } : {}),
          }}>
            {['Pose Head', 'Landmark Head', 'Expression Head', 'Camera Head'].map((head, i) => (
              <div key={head} style={{
                padding: '16px 14px',
                border: `1px solid ${MAGENTA}`,
                borderRadius: 8,
                background: 'rgba(255,47,176,0.04)',
                textAlign: 'center',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 11, letterSpacing: '0.04em',
                color: MAGENTA, fontWeight: 500,
                opacity: 0.85,
              }}>
                {head}
              </div>
            ))}
          </div>
        </div>

        <div style={{
          marginTop: 28, color: colors.textDim, fontSize: 13, lineHeight: 1.7,
          textAlign: 'center', maxWidth: 560, margin: '28px auto 0',
        }}>
          Joint multi-task learning ensures temporal consistency — the model understands
          that a body turning left should correlate with the face turning left and the camera panning right.
        </div>
      </Section>

      {/* ── DATASETS / TRAINING ── */}
      <Section style={{
        maxWidth: 1200, margin: '0 auto',
        padding: isMobile ? '60px 24px' : '100px 48px',
      }}>
        <SectionLabel colors={colors}>Training Data</SectionLabel>
        <SectionTitle colors={colors}>Built on proven datasets</SectionTitle>
        <SectionDesc colors={colors}>
          MoCapLens is trained on established benchmarks for each of its four tasks,
          plus a custom synthetic dataset for camera motion classification.
        </SectionDesc>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
          gap: 14, marginTop: 36,
        }}>
          {[
            { name: 'COCO 2017', task: 'Pose Estimation', detail: '17-point skeletal keypoint annotation across 200K+ images with diverse body poses and occlusion scenarios.' },
            { name: 'Facial Landmark Dataset', task: '68-Point Tracking', detail: 'High-fidelity 68-point facial landmark annotation covering a wide range of expressions, angles, and lighting conditions.' },
            { name: 'FER+', task: 'Expression Classification', detail: '7-class emotion labels — happy, sad, angry, surprise, fear, disgust, neutral — built on the FER2013 foundation.' },
            { name: 'Synthetic Camera Dataset', task: 'Motion Classification', detail: 'Self-generated dataset with procedurally augmented footage labeled across 8 camera motion classes for robust real-world generalization.' },
          ].map((ds) => (
            <div key={ds.name} style={{
              padding: '22px 20px',
              border: `1px solid ${colors.glassBorder}`,
              borderRadius: 10,
              background: colors.surface,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600, fontSize: 15 }}>
                  {ds.name}
                </span>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                  letterSpacing: '0.06em', textTransform: 'uppercase',
                  color: CYAN, background: 'rgba(0,229,255,0.08)',
                  padding: '3px 8px', borderRadius: 4,
                }}>
                  {ds.task}
                </span>
              </div>
              <div style={{ color: colors.textDim, fontSize: 13, lineHeight: 1.65 }}>
                {ds.detail}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ── USE CASES ── */}
      <Section style={{
        maxWidth: 1200, margin: '0 auto',
        padding: isMobile ? '60px 24px' : '100px 48px',
      }}>
        <SectionLabel colors={colors}>Use Cases</SectionLabel>
        <SectionTitle colors={colors}>Where MoCapLens fits</SectionTitle>
        <SectionDesc colors={colors}>
          From animation studios to content platforms — any workflow that needs to understand human movement and camera intent.
        </SectionDesc>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
          gap: 14, marginTop: 36,
        }}>
          {useCases.map((uc) => (
            <div key={uc.title} style={{
              padding: '22px 20px',
              border: `1px solid ${colors.glassBorder}`,
              borderRadius: 10,
              background: colors.surface,
              transition: 'border-color 0.25s ease',
            }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(0,229,255,0.25)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = colors.glassBorder; }}
            >
              <div style={{
                fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600,
                fontSize: 15, marginBottom: 6,
              }}>
                {uc.title}
              </div>
              <div style={{ color: colors.textDim, fontSize: 13, lineHeight: 1.65 }}>
                {uc.desc}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ── FOOTER ── */}
      <div style={{
        borderTop: `1px solid ${colors.divider}`,
        padding: isMobile ? '40px 24px' : '40px 48px',
        maxWidth: 1200, margin: '0 auto',
      }}>
        <div style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'flex-start' : 'center',
          gap: 20,
        }}>
          <div>
            <div style={{
              fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
              fontSize: 15, marginBottom: 6,
            }}>
              Mo<span style={{ color: CYAN }}>Cap</span>Lens
            </div>
            <div style={{
              color: colors.textDim, fontSize: 12,
              fontFamily: "'JetBrains Mono', monospace",
            }}>
              © 2026 MoCapLens. A DubStudio product.
            </div>
          </div>

          <div style={{
            display: 'flex', gap: 24, fontSize: 12.5,
            color: colors.textDim,
            fontFamily: "'JetBrains Mono', monospace",
          }}>
            <a href="#" style={{ color: colors.textDim, textDecoration: 'none', transition: 'color 0.2s' }}
              onMouseEnter={e => e.currentTarget.style.color = CYAN}
              onMouseLeave={e => e.currentTarget.style.color = colors.textDim}
            >
              GitHub
            </a>
            <a href="#" style={{ color: colors.textDim, textDecoration: 'none', transition: 'color 0.2s' }}
              onMouseEnter={e => e.currentTarget.style.color = CYAN}
              onMouseLeave={e => e.currentTarget.style.color = colors.textDim}
            >
              Docs
            </a>
            <a href="#" style={{ color: colors.textDim, textDecoration: 'none', transition: 'color 0.2s' }}
              onMouseEnter={e => e.currentTarget.style.color = CYAN}
              onMouseLeave={e => e.currentTarget.style.color = colors.textDim}
            >
              Contact
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MoCapLensPage;
