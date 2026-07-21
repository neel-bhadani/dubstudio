import { useState, useRef, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { useIsMobile } from '../hooks/useMediaQuery';
import { AppShell } from '../components/layout/AppShell';
import { jobService } from '../services/jobService';
import { API_BASE } from '../constants/api';

const MOCK_TRANSCRIPT = [
  { t: '00:00', text: 'Hey everyone, thanks for joining us today.' },
  { t: '00:14', text: 'We\'re going to walk through everything shipping this quarter.' },
  { t: '00:41', text: 'First up — the new dubbing pipeline itself.' },
  { t: '01:20', text: 'It runs in seven stages, fully automated end to end.' },
  { t: '02:05', text: 'Let\'s start with source separation.' },
  { t: '03:12', text: 'From there, transcription and diarization tag every speaker.' },
  { t: '04:37', text: 'Translation happens next, timing-aware, not just literal.' },
  { t: '05:50', text: 'Then voice matching picks or clones the right voice.' },
  { t: '07:02', text: 'Synthesis generates the dubbed performance.' },
  { t: '08:44', text: 'Lip-sync reshapes the mouth to match the new audio.' },
  { t: '10:15', text: 'And finally, remix and mux deliver the finished file.' },
];

const WatchPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { id } = useParams();
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(38);
  const [lang, setLang] = useState('dub');
  const [ccVisible, setCcVisible] = useState(true);
  const isMobile = useIsMobile();

  useEffect(() => {
    setLoading(true);
    jobService.getJob(id)
      .then((ep) => {
        if (ep.status !== 'complete' && ep.status !== 'completed') {
          navigate(`/job/${id}`);
          return;
        }
        setJob(ep);
      })
      .catch(() => navigate('/jobs'))
      .finally(() => setLoading(false));
  }, [id, navigate]);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const start = performance.now();
    const draw = () => {
      const t = (performance.now() - start) / 1000;
      const w = canvas.width, h = canvas.height;
      ctx.fillStyle = '#0A0B0D';
      ctx.fillRect(0, 0, w, h);
      const bars = 70, bw = w / bars;
      for (let i = 0; i < bars; i++) {
        const n = Math.sin(i * 0.3 + t * 0.6) * 0.5 + 0.5;
        const bh = n * h * 0.25;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,230,195,0.10)' : 'rgba(255,61,138,0.08)';
        ctx.fillRect(i * bw, h / 2 - bh / 2, bw - 1, bh);
      }
      animRef.current = requestAnimationFrame(draw);
    };
    draw();
  }, []);

  useEffect(() => {
    if (job) drawCanvas();
    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  }, [job, drawCanvas]);

  const handleProgressClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width * 100).toFixed(1);
    setProgress(parseFloat(pct));
  };

  const formatDuration = (s) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  };

  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '—';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} hr ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  if (loading) {
    return (
      <AppShell onLogout={onLogout}>
        <div style={{ maxWidth: 920, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', padding: '80px 0', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
            Loading...
          </div>
        </div>
      </AppShell>
    );
  }

  if (!job) return null;

  const title = job.title || 'Untitled';
  const dur = job.durationSeconds || job.duration || 12 * 60 + 4;
  const langCode = job.language || 'ES';
  const langLabel = { ES: 'Spanish', FR: 'French', DE: 'German', PT: 'Portuguese', JA: 'Japanese', IT: 'Italian', HI: 'Hindi', KO: 'Korean' }[langCode] || langCode;
  const sourceLang = job.sourceLanguage || 'English';
  const voice = job.voice || job.voiceProfile || 'Auto-match';
  const lipSync = job.lipSync !== undefined ? (job.lipSync ? 'Enabled' : 'Disabled') : 'Enabled';
  const bgScore = job.backgroundScore || 'Preserved';
  const currentCaption = lang === 'dub'
    ? `Hola a todos, gracias por acompañarnos hoy.`
    : `Hey everyone, thanks for joining us today.`;

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 920, width: '100%', margin: '0 auto', padding: isMobile ? '0 12px' : '0' }}>
        {/* Back button */}
        <div style={{ marginBottom: 14, fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5 }}>
          <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', color: colors.textDim, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', gap: 4, fontFamily: 'inherit', fontSize: 'inherit' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
            Back
          </button>
        </div>
        {/* Head */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, flexWrap: 'wrap', gap: 14 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 21, margin: '0 0 6px', color: colors.text }}>
              {title}
            </h1>
            <div style={{ color: colors.textDim, fontSize: 12.5, display: 'flex', gap: 14, flexWrap: 'wrap', fontFamily: "'Space Grotesk', sans-serif" }}>
              <span>Duration: {formatDuration(dur)}</span>
              <span>Delivered · 7/7 stages</span>
              <span>Queued {formatTimeAgo(job.createdAt)}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, width: isMobile ? '100%' : 'auto' }}>
            <button
              style={{
                background: 'transparent', border: `1px solid ${colors.borderStrong}`,
                color: colors.text, padding: '10px 16px', borderRadius: 6,
                fontFamily: "'JetBrains Mono', monospace", fontSize: 12, cursor: 'pointer',
              }}
            >
              Share
            </button>
            <button
              onClick={() => {
                const token = localStorage.getItem('token');
                const url = `${API_BASE}/jobs/${id}/file?token=${encodeURIComponent(token || '')}`;
                const a = document.createElement('a');
                a.href = url;
                a.download = `${job?.title || 'dub'}.mp4`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
              }}
              style={{
                background: colors.accent, color: '#06070A', border: 'none',
                padding: '10px 18px', borderRadius: 6,
                fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Download ⤓
            </button>
          </div>
        </div>

        {/* Language switch */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          {[
            { key: 'dub', label: `Dubbed · ${langLabel} (${langCode})` },
            { key: 'orig', label: `Original · ${sourceLang}` },
          ].map((opt) => (
            <button
              key={opt.key}
              onClick={() => setLang(opt.key)}
              style={{
                background: lang === opt.key ? colors.accentDim : colors.field,
                border: `1px solid ${lang === opt.key ? colors.accent : colors.divider}`,
                color: lang === opt.key ? colors.accent : colors.textDim,
                padding: '8px 14px', borderRadius: 20,
                fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, cursor: 'pointer',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Player */}
        <div style={{ position: 'relative', aspectRatio: '16/9', background: '#000', border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden', marginBottom: 14 }}>
          <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 45%, rgba(0,0,0,0.15), rgba(0,0,0,0.55) 80%)' }} />
          <div style={{ position: 'absolute', top: 14, left: 14, fontSize: 10.5, padding: '4px 9px', borderRadius: 5, background: 'rgba(0,0,0,0.5)', border: `1px solid ${colors.borderStrong}`, color: colors.textDim }}>
            CC · {lang === 'dub' ? langCode : 'EN'}
          </div>
          {ccVisible && (
            <div style={{ position: 'absolute', bottom: 56, left: 0, right: 0, textAlign: 'center', fontSize: 14, color: '#fff', padding: '0 40px', textShadow: '0 2px 6px rgba(0,0,0,0.8)' }}>
              {currentCaption}
            </div>
          )}
          <div
            onClick={() => setPlaying(!playing)}
            style={{
              position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
              width: isMobile ? 48 : 64, height: isMobile ? 48 : 64, borderRadius: '50%',
              background: 'rgba(255,255,255,0.08)', border: `1px solid ${colors.borderStrong}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 22, color: colors.text, cursor: 'pointer',
              backdropFilter: 'blur(4px)', opacity: playing ? 0 : 1,
              transition: 'opacity 0.2s',
            }}
          >
            ▶
          </div>

          {/* Controls */}
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '10px 16px 14px' }}>
            <div
              onClick={handleProgressClick}
              style={{ height: 3, background: 'rgba(255,255,255,0.2)', borderRadius: 2, marginBottom: 10, cursor: 'pointer', position: 'relative' }}
            >
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, background: colors.accent, borderRadius: 2, width: `${progress}%` }} />
              <div style={{ position: 'absolute', top: '50%', left: `${progress}%`, width: 9, height: 9, borderRadius: '50%', background: colors.accent, transform: 'translate(-50%,-50%)' }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#fff', fontSize: isMobile ? 10 : 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 14 }}>
                <span onClick={() => setPlaying(!playing)} style={{ cursor: 'pointer', fontSize: 15 }}>{playing ? '❙❙' : '▶'}</span>
                <span style={{ fontSize: 15 }}>🔊</span>
                <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11 }}>
                  {Math.floor(dur * progress / 100 / 60)}:{String(Math.floor(dur * progress / 100 % 60)).padStart(2, '0')} / {formatDuration(dur)}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 10 : 14 }}>
                <span onClick={() => setCcVisible(!ccVisible)} title="Captions" style={{ cursor: 'pointer', fontSize: 14, color: 'rgba(255,255,255,0.85)', opacity: ccVisible ? 1 : 0.4 }}>CC</span>
                <span title="Settings" style={{ cursor: 'pointer', fontSize: 14, color: 'rgba(255,255,255,0.85)' }}>⚙</span>
                <span title="Fullscreen" style={{ cursor: 'pointer', fontSize: 14, color: 'rgba(255,255,255,0.85)' }}>⛶</span>
              </div>
            </div>
          </div>
        </div>

        {/* Details + Transcript grid */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 20 }}>
          {/* Dub details */}
          <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 14 : 20 }}>
            <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 13.5, margin: '0 0 14px', color: colors.text }}>
              Dub details
            </h3>
            {[
              ['Source language', sourceLang],
              ['Target language', `${langLabel} (${langCode})`],
              ['Voice', voice],
              ['Lip-sync', lipSync],
              ['Background score & fx', bgScore],
            ].map(([label, value], i, arr) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '8px 0', borderBottom: i < arr.length - 1 ? `1px solid ${colors.divider}` : 'none', color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>
                <span>{label}</span>
                <b style={{ color: colors.text, fontWeight: 500 }}>{value}</b>
              </div>
            ))}
          </div>

          {/* Transcript */}
          <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 14 : 20 }}>
            <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 13.5, margin: '0 0 14px', color: colors.text }}>
              Transcript
            </h3>
            <div style={{ maxHeight: 200, overflowY: 'auto', fontSize: 12.5, lineHeight: 1.9 }}>
              {MOCK_TRANSCRIPT.map((line, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex', gap: 10, padding: '6px 0', cursor: 'pointer', borderRadius: 4,
                    color: i === 6 ? colors.accent : colors.textDim,
                  }}
                >
                  <span style={{ flexShrink: 0, width: 44, color: colors.textDim }}>{line.t}</span>
                  <span>{line.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
};

export default WatchPage;
