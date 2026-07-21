import { useState, useRef, useCallback, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { AppShell } from '../components/layout/AppShell';
import { jobService } from '../services/jobService';
import { API_BASE } from '../constants/api';

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const QUALITIES = ['Auto', '1080p', '720p', '480p', '360p'];
const SKIP_TIME = 10;

const fmt = (s) => {
  if (!s || !isFinite(s)) return '0:00';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
};

export default function VideoPlayerPage({ onLogout }) {
  const { colors } = useTheme();
  const { id } = useParams();
  const navigate = useNavigate();

  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const progressRef = useRef(null);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [captions, setCaptions] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [showUI, setShowUI] = useState(true);
  const [bufferWidth, setBufferWidth] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsSubmenu, setSettingsSubmenu] = useState(null);
  const [quality, setQuality] = useState('Auto');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [hoverPct, setHoverPct] = useState(null);
  const [ended, setEnded] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [hoverProgress, setHoverProgress] = useState(false);
  const [volumeHover, setVolumeHover] = useState(false);
  const [isTheater, setIsTheater] = useState(false);

  const timerRef = useRef(null);
  const prevVol = useRef(1);
  const settingsWrapRef = useRef(null);
  const playStartRef = useRef(0);

  const hasMenuOpen = showSettings;

  const DEMO_VIDEOS = [
    { id: 'demo1', src: 'https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4', title: 'Big Buck Bunny' },
    { id: 'demo2', src: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', title: "Elephant's Dream" },
    { id: 'demo3', src: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', title: 'For Bigger Blazes' },
  ];
  const isDemo = DEMO_VIDEOS.some((v) => v.id === id);

  const [currentVideo, setCurrentVideo] = useState(() => {
    const demo = DEMO_VIDEOS.find((v) => v.id === id);
    return demo || { id, src: '', title: 'Loading...' };
  });

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !currentVideo?.src) return;
    setVideoReady(false);
    setCurrentTime(0); setDuration(0); setPlaying(false); setBufferWidth(0); setEnded(false);
    const onMeta = () => { setDuration(v.duration); setVideoReady(true); };
    const onTime = () => { setCurrentTime(v.currentTime); if (v.duration && isFinite(v.duration)) setDuration(v.duration); };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnd = () => { setPlaying(false); setEnded(true); };
    const onProg = () => { if (v.buffered.length > 0) setBufferWidth((v.buffered.end(v.buffered.length - 1) / v.duration) * 100); };
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('ended', onEnd);
    v.addEventListener('progress', onProg);
    v.load();
    if (v.readyState >= 1 && v.duration && isFinite(v.duration)) { setDuration(v.duration); setVideoReady(true); }
    return () => {
      v.removeEventListener('loadedmetadata', onMeta);
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('ended', onEnd);
      v.removeEventListener('progress', onProg);
    };
  }, [id, currentVideo?.src]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const iv = setInterval(() => {
      const el = videoRef.current;
      if (el && !el.paused) setCurrentTime(el.currentTime);
    }, 100);
    return () => clearInterval(iv);
  }, [id]);

  useEffect(() => {
    if (isDemo) return;
    jobService.getJob(id)
      .then((ep) => {
        if (ep) {
          const token = localStorage.getItem('token');
          setCurrentVideo({
            id: ep._id || ep.id,
            src: `${API_BASE}/jobs/${ep._id || ep.id}/file?token=${encodeURIComponent(token || '')}`,
            title: ep.title || 'Untitled',
          });
        }
      })
      .catch(() => setCurrentVideo((p) => ({ ...p, title: 'Job not found' })));
  }, [id, isDemo]);

  useEffect(() => {
    const fsHandler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', fsHandler);
    return () => document.removeEventListener('fullscreenchange', fsHandler);
  }, []);

  const resetTimer = useCallback(() => {
    clearTimeout(timerRef.current);
    if (playing && !showSettings) {
      const delay = (Date.now() - playStartRef.current) < 800 ? 5000 : 3000;
      timerRef.current = setTimeout(() => { setShowUI(false); }, delay);
    }
  }, [playing, showSettings]);

  const showControls = useCallback(() => {
    setShowUI(true);
    resetTimer();
  }, [resetTimer]);

  useEffect(() => {
    if (hasMenuOpen) { setShowUI(true); clearTimeout(timerRef.current); }
  }, [hasMenuOpen]);

  useEffect(() => {
    resetTimer();
    return () => clearTimeout(timerRef.current);
  }, [playing, resetTimer]);

  useEffect(() => {
    const onDown = (e) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(e.target)) { setShowSettings(false); setSettingsSubmenu(null); }
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { playStartRef.current = Date.now(); v.play().catch(() => {}); }
    else v.pause();
  }, []);

  const handleStop = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.pause(); v.currentTime = 0; setCurrentTime(0); setPlaying(false);
  }, []);

  const skip = useCallback((dir) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + dir * SKIP_TIME));
    setCurrentTime(v.currentTime);
  }, []);

  const replay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0; setCurrentTime(0); setEnded(false); v.play().catch(() => {});
  }, []);

  const seekTo = useCallback((e) => {
    const v = videoRef.current;
    const bar = progressRef.current;
    if (!v || !bar) return;
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    v.currentTime = pct * (v.duration || 0);
    setCurrentTime(v.currentTime);
  }, []);

  const dragSeek = useCallback((e) => {
    const v = videoRef.current;
    const bar = progressRef.current;
    if (!v || !bar) return;
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    v.currentTime = pct * (v.duration || 0);
    setCurrentTime(v.currentTime);
  }, []);

  useEffect(() => {
    if (!seeking) return;
    const onMove = (e) => dragSeek(e);
    const onUp = () => setSeeking(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [seeking, dragSeek]);

  const touchSeekStart = useCallback((e) => {
    setSeeking(true);
    const touch = e.touches[0];
    const v = videoRef.current;
    const bar = progressRef.current;
    if (!v || !bar) return;
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (touch.clientX - rect.left) / rect.width));
    v.currentTime = pct * (v.duration || 0);
    setCurrentTime(v.currentTime);
  }, []);

  const handleVol = useCallback((e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    const v = videoRef.current;
    if (v) { v.volume = val; v.muted = val === 0; setMuted(val === 0); }
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (muted) { v.muted = false; setMuted(false); setVolume(prevVol.current); v.volume = prevVol.current; }
    else { prevVol.current = volume; v.muted = true; setMuted(true); }
  }, [muted, volume]);

  const changeSpeed = useCallback((s) => {
    setSpeed(s);
    const v = videoRef.current;
    if (v) v.playbackRate = s;
    setSettingsSubmenu(null);
    setShowSettings(false);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!document.fullscreenElement) el?.requestFullscreen?.();
    else document.exitFullscreen();
  }, []);

  const togglePiP = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await v.requestPictureInPicture(); } catch {}
  }, []);

  const handleDoubleClick = useCallback(() => {
    toggleFullscreen();
  }, [toggleFullscreen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const v = videoRef.current;
      if (!v) return;
      switch (e.code) {
        case 'Space': case 'KeyK': e.preventDefault(); togglePlay(); break;
        case 'KeyF': e.preventDefault(); toggleFullscreen(); break;
        case 'KeyM': e.preventDefault(); toggleMute(); break;
        case 'ArrowLeft': case 'KeyJ': e.preventDefault(); skip(-1); break;
        case 'ArrowRight': case 'KeyL': e.preventDefault(); skip(1); break;
        case 'ArrowUp': e.preventDefault(); { const n = Math.min(1, volume + 0.1); setVolume(n); v.volume = n; if (n > 0) { v.muted = false; setMuted(false); } } break;
        case 'ArrowDown': e.preventDefault(); { const n = Math.max(0, volume - 0.1); setVolume(n); v.volume = n; if (n === 0) { v.muted = true; setMuted(true); } } break;
        case 'Escape': setShowSettings(false); setSettingsSubmenu(null); break;
        case 'Comma': if (e.shiftKey) { e.preventDefault(); changeSpeed(Math.max(0.25, speed - 0.25)); } break;
        case 'Period': if (e.shiftKey) { e.preventDefault(); changeSpeed(Math.min(2, speed + 0.25)); } break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, toggleFullscreen, toggleMute, skip, changeSpeed, speed, volume]);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  const volIcon = () => {
    if (muted || volume === 0) return 'muted';
    if (volume < 0.33) return 'low';
    if (volume < 0.66) return 'mid';
    return 'high';
  };

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: isTheater ? 1200 : 960, margin: '0 auto', transition: 'max-width 0.3s' }}>
        <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8, fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem' }}>
          <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', color: colors.textDim, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', gap: 4, fontFamily: 'inherit', fontSize: 'inherit' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
            Back
          </button>
          <span style={{ color: colors.textFaint }}>/</span>
          <span style={{ color: colors.text }}>{currentVideo?.title || `Job ${id}`}</span>
        </div>

        {/* Player container */}
        <div
          ref={containerRef}
          onMouseMove={showControls}
          onMouseEnter={() => setShowUI(true)}
          onMouseLeave={() => { if (!hasMenuOpen && !seeking) { setShowUI(false); setHoverProgress(false); } }}
          style={{
            position: 'relative', width: '100%', aspectRatio: '16 / 9',
            background: '#000', borderRadius: isTheater ? 12 : 12,
            cursor: showUI ? 'default' : 'none',
            userSelect: 'none', overflow: 'hidden',
          }}
        >
          <video
            ref={videoRef}
            src={currentVideo?.src}
            onClick={togglePlay}
            onDoubleClick={handleDoubleClick}
            style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }}
            autoPlay={autoPlay}
            playsInline
          />

          {/* Big center play button */}
          {!playing && videoReady && (
            <div onClick={(e) => { e.stopPropagation(); togglePlay(); }}
              style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 3 }}>
              <div style={{
                width: 68, height: 68, borderRadius: '50%',
                background: 'rgba(0,0,0,0.7)', border: '3px solid rgba(255,255,255,0.9)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'transform 0.15s, background 0.15s',
              }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.1)'; e.currentTarget.style.background = 'rgba(0,230,195,0.9)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.background = 'rgba(0,0,0,0.7)'; }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="#fff" style={{ marginLeft: 3 }}><polygon points="6,3 20,12 6,21" /></svg>
              </div>
            </div>
          )}

          {/* Ended overlay */}
          {ended && (
            <div onClick={(e) => { e.stopPropagation(); replay(); }}
              style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: 'rgba(0,0,0,0.5)', zIndex: 3 }}>
              <div style={{
                width: 68, height: 68, borderRadius: '50%',
                background: 'rgba(0,0,0,0.7)', border: '3px solid rgba(255,255,255,0.9)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'transform 0.15s, background 0.15s',
              }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.1)'; e.currentTarget.style.background = 'rgba(0,230,195,0.9)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.background = 'rgba(0,0,0,0.7)'; }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
                </svg>
              </div>
            </div>
          )}

          {/* Captions */}
          {captions && (
            <div style={{ position: 'absolute', bottom: 70, left: 0, right: 0, textAlign: 'center', padding: '8px 24px', zIndex: 4, pointerEvents: 'none' }}>
              <span style={{ background: 'rgba(0,0,0,0.8)', color: '#fff', padding: '4px 12px', borderRadius: 4, fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem' }}>
                [Sample caption]
              </span>
            </div>
          )}

          {/* Controls */}
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            opacity: showUI ? 1 : 0,
            transition: 'opacity 0.25s',
            pointerEvents: showUI ? 'auto' : 'none',
            zIndex: 5,
          }}>
            {/* Progress bar — YouTube style: sits at top of controls */}
            <div
              ref={progressRef}
              onMouseDown={(e) => { setSeeking(true); seekTo(e); }}
              onMouseEnter={() => setHoverProgress(true)}
              onMouseLeave={() => { setHoverProgress(false); setHoverPct(null); }}
              onMouseMove={(e) => { const r = progressRef.current?.getBoundingClientRect(); if (r) setHoverPct(((e.clientX - r.left) / r.width) * 100); }}
              onTouchStart={touchSeekStart}
              style={{
                width: '100%', height: hoverProgress || seeking ? 18 : 12,
                cursor: 'pointer', display: 'flex', alignItems: 'center',
                padding: '0', position: 'relative', touchAction: 'none',
                transition: 'height 0.1s',
              }}
            >
              {/* Rail */}
              <div style={{
                width: '100%', height: hoverProgress || seeking ? 5 : 3,
                borderRadius: 2, background: 'rgba(255,255,255,0.2)',
                position: 'relative', transition: 'height 0.1s',
              }}>
                {/* Buffer */}
                <div style={{ position: 'absolute', top: 0, left: 0, height: '100%', background: 'rgba(255,255,255,0.35)', borderRadius: 2, width: `${bufferWidth}%` }} />
                {/* Progress fill */}
                <div style={{ position: 'absolute', top: 0, left: 0, height: '100%', background: colors.accent, borderRadius: 2, width: `${progress}%`, transition: seeking ? 'none' : 'width 0.1s linear' }} />
                {/* Scrubber handle */}
                <div style={{
                  position: 'absolute', top: '50%', left: `${progress}%`,
                  transform: 'translate(-50%, -50%)',
                  width: hoverProgress || seeking ? 13 : 0,
                  height: hoverProgress || seeking ? 13 : 0,
                  borderRadius: '50%', background: colors.accent,
                  transition: seeking ? 'none' : 'left 0.1s linear, width 0.15s, height 0.15s',
                  opacity: hoverProgress || seeking ? 1 : 0,
                  boxShadow: '0 0 2px rgba(0,0,0,0.4)',
                }} />
              </div>
              {/* Hover time tooltip */}
              {hoverPct !== null && (hoverProgress || seeking) && (
                <div style={{
                  position: 'absolute', bottom: '100%', left: `${hoverPct}%`,
                  transform: 'translateX(-50%)', marginBottom: 8,
                  background: 'rgba(0,0,0,0.9)', color: '#fff',
                  padding: '3px 6px', borderRadius: 3,
                  fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.75rem',
                  fontWeight: 500, pointerEvents: 'none', whiteSpace: 'nowrap',
                  lineHeight: '1.2',
                }}>
                  {fmt((hoverPct / 100) * duration)}
                </div>
              )}
            </div>

            {/* Control bar */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 0,
              padding: '0 8px 6px',
              background: 'linear-gradient(transparent 0%, rgba(0,0,0,0.7) 100%)',
            }}>
              {/* LEFT side */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>

                {/* Play/Pause */}
                <CBtn onClick={togglePlay} title={playing ? 'Pause (k)' : 'Play (k)'}>
                  {playing ? (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><rect x="5" y="3" width="4.5" height="18" rx="1" /><rect x="14.5" y="3" width="4.5" height="18" rx="1" /></svg>
                  ) : (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><polygon points="6,3 20,12 6,21" /></svg>
                  )}
                </CBtn>

                {/* Next */}
                {isDemo && (() => {
                  const di = DEMO_VIDEOS.findIndex((v) => v.id === id);
                  return (
                    <CBtn onClick={() => di < DEMO_VIDEOS.length - 1 && navigate(`/job/${DEMO_VIDEOS[di + 1].id}/play`)} title="Next"
                      style={{ opacity: di >= DEMO_VIDEOS.length - 1 ? 0.3 : 1, pointerEvents: di >= DEMO_VIDEOS.length - 1 ? 'none' : 'auto' }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><polygon points="5,4 15,12 5,20" /><rect x="16" y="4" width="3" height="16" rx="0.5" /></svg>
                    </CBtn>
                  );
                })()}

                {/* Volume */}
                <div style={{ display: 'flex', alignItems: 'center' }}
                  onMouseEnter={() => setVolumeHover(true)}
                  onMouseLeave={() => setVolumeHover(false)}>
                  <CBtn onClick={toggleMute} title={muted ? 'Unmute (m)' : 'Mute (m)'}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff">
                      {volIcon() === 'muted' ? (
                        <><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><line x1="22" y1="9" x2="16" y2="15" stroke="#fff" strokeWidth="1.5" /><line x1="16" y1="9" x2="22" y2="15" stroke="#fff" strokeWidth="1.5" /></>
                      ) : volIcon() === 'low' ? (
                        <><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" fill="none" stroke="#fff" strokeWidth="1.5" /></>
                      ) : volIcon() === 'mid' ? (
                        <><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" fill="none" stroke="#fff" strokeWidth="1.5" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" fill="none" stroke="#fff" strokeWidth="1.5" /></>
                      ) : (
                        <><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" fill="none" stroke="#fff" strokeWidth="1.5" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" fill="none" stroke="#fff" strokeWidth="1.5" /></>
                      )}
                    </svg>
                  </CBtn>
                  <div style={{
                    width: volumeHover || muted ? 70 : 0,
                    overflow: 'hidden',
                    transition: 'width 0.2s',
                    display: 'flex', alignItems: 'center',
                  }}>
                    <input type="range" min="0" max="1" step="0.01"
                      value={muted ? 0 : volume} onChange={handleVol}
                      style={{ width: 70, cursor: 'pointer', accentColor: colors.accent }} />
                  </div>
                </div>

                {/* Time */}
                <span style={{
                  fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem',
                  color: '#fff', marginLeft: 8, fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap', letterSpacing: '0.02em',
                }}>
                  {fmt(currentTime)}<span style={{ color: 'rgba(255,255,255,0.5)', margin: '0 3px' }}>/</span>{fmt(duration)}
                </span>
              </div>

              <div style={{ flex: 1 }} />

              {/* RIGHT side */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>

                {/* Subtitles toggle */}
                <CBtn active={captions} onClick={() => setCaptions(!captions)} title="Subtitles/CC (c)">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.5">
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <text x="12" y="14.5" textAnchor="middle" fill="#fff" stroke="none" fontSize="8" fontWeight="600" fontFamily="sans-serif">CC</text>
                  </svg>
                </CBtn>

                {/* Settings gear */}
                <div ref={settingsWrapRef} style={{ position: 'relative' }}>
                  <CBtn onClick={() => { setShowSettings(!showSettings); setSettingsSubmenu(null); }} title="Settings" active={showSettings}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.5">
                      <circle cx="12" cy="12" r="3" />
                      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                    </svg>
                  </CBtn>

                  {/* Settings panel — YouTube style */}
                  {showSettings && (
                    <div style={{
                      position: 'absolute', bottom: '100%', right: 0, marginBottom: 10,
                      background: 'rgba(28,28,28,0.98)', borderRadius: 12,
                      boxShadow: '0 8px 40px rgba(0,0,0,0.7)',
                      padding: 0, zIndex: 30, minWidth: 250, maxHeight: 360,
                      overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)',
                      fontFamily: "'Space Grotesk', sans-serif",
                    }}>
                      {!settingsSubmenu && (
                        <>
                          {/* Playback speed row */}
                          <SettingsRow
                            label="Playback speed"
                            value={speed === 1 ? 'Normal' : `${speed}x`}
                            onClick={() => setSettingsSubmenu('speed')}
                          />
                          {/* Quality row */}
                          <SettingsRow
                            label="Quality"
                            value={quality}
                            onClick={() => setSettingsSubmenu('quality')}
                          />
                          {/* Subtitles row */}
                          <SettingsRow
                            label="Subtitles/CC"
                            value={captions ? 'English' : 'Off'}
                            onClick={() => setSettingsSubmenu('subtitles')}
                          />
                          {/* Autoplay row */}
                          <SettingsRow
                            label="Autoplay"
                            value={autoPlay ? 'On' : 'Off'}
                            onClick={() => setAutoPlay(!autoPlay)}
                            noArrow
                          />
                        </>
                      )}

                      {/* Speed submenu */}
                      {settingsSubmenu === 'speed' && (
                        <>
                          <SettingsSubHeader title="Playback speed" onBack={() => setSettingsSubmenu(null)} />
                          {SPEEDS.map((s) => (
                            <SettingsOption key={s} active={speed === s} onClick={() => changeSpeed(s)}>
                              {s === 1 ? 'Normal' : `${s}x`}
                            </SettingsOption>
                          ))}
                        </>
                      )}

                      {/* Quality submenu */}
                      {settingsSubmenu === 'quality' && (
                        <>
                          <SettingsSubHeader title="Quality" onBack={() => setSettingsSubmenu(null)} />
                          {QUALITIES.map((q) => (
                            <SettingsOption key={q} active={quality === q} onClick={() => { setQuality(q); setSettingsSubmenu(null); setShowSettings(false); }}>
                              {q}
                            </SettingsOption>
                          ))}
                        </>
                      )}

                      {/* Subtitles submenu */}
                      {settingsSubmenu === 'subtitles' && (
                        <>
                          <SettingsSubHeader title="Subtitles/CC" onBack={() => setSettingsSubmenu(null)} />
                          <SettingsOption active={!captions} onClick={() => { setCaptions(false); setSettingsSubmenu(null); setShowSettings(false); }}>
                            Off
                          </SettingsOption>
                          <SettingsOption active={captions} onClick={() => { setCaptions(true); setSettingsSubmenu(null); setShowSettings(false); }}>
                            English
                          </SettingsOption>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Mini player */}
                <CBtn onClick={togglePiP} title="Mini player (i)">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.5">
                    <rect x="2" y="3" width="20" height="14" rx="2" />
                    <rect x="12" y="11" width="8" height="5" rx="1" fill="rgba(255,255,255,0.3)" />
                  </svg>
                </CBtn>

                {/* Theater mode */}
                <CBtn onClick={() => setIsTheater(!isTheater)} title="Theater mode (t)">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.5">
                    {isTheater ? (
                      <><rect x="2" y="3" width="20" height="14" rx="2" /><polyline points="8 21 12 17 16 21" /></>
                    ) : (
                      <><rect x="2" y="3" width="20" height="14" rx="2" /><line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" /></>
                    )}
                  </svg>
                </CBtn>

                {/* Fullscreen */}
                <CBtn onClick={toggleFullscreen} title={isFullscreen ? 'Exit full screen (f)' : 'Full screen (f)'}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    {isFullscreen ? (
                      <><polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" /><line x1="14" y1="10" x2="21" y2="3" /><line x1="3" y1="21" x2="10" y2="14" /></>
                    ) : (
                      <><polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" /></>
                    )}
                  </svg>
                </CBtn>
              </div>
            </div>
          </div>
        </div>

        {/* Title below player */}
        <div style={{ marginTop: 12 }}>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.9375rem', color: colors.text, fontWeight: 500, lineHeight: 1.4 }}>
            {currentVideo?.title || `Job ${id}`}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function CBtn({ active, children, title, onClick, style }) {
  return (
    <button onClick={onClick} title={title}
      style={{
        background: 'none', border: 'none', color: '#fff',
        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '6px 8px', borderRadius: 4, transition: 'background 0.15s',
        flexShrink: 0, opacity: active ? 1 : 0.9, ...style,
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.15)'; e.currentTarget.style.opacity = '1'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.opacity = active ? '1' : '0.9'; }}>
      {children}
    </button>
  );
}

function SettingsRow({ label, value, onClick, noArrow }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      width: '100%', padding: '10px 16px', border: 'none', cursor: 'pointer',
      background: 'transparent', color: '#fff',
      fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem',
      borderBottom: '1px solid rgba(255,255,255,0.08)',
      transition: 'background 0.12s',
    }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
      <span style={{ color: 'rgba(255,255,255,0.9)' }}>{label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'rgba(255,255,255,0.5)' }}>
        <span>{value}</span>
        {!noArrow && (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        )}
      </span>
    </button>
  );
}

function SettingsSubHeader({ title, onBack }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '10px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)',
    }}>
      <button onClick={onBack} style={{
        background: 'none', border: 'none', cursor: 'pointer', color: '#fff',
        display: 'flex', alignItems: 'center', padding: 0,
      }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>
      <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem', color: '#fff', fontWeight: 500 }}>
        {title}
      </span>
    </div>
  );
}

function SettingsOption({ active, children, onClick }) {
  return (
    <button onClick={onClick} onPointerDown={(e) => e.stopPropagation()} style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      width: '100%', padding: '8px 16px 8px 32px', border: 'none', cursor: 'pointer',
      background: active ? 'rgba(255,255,255,0.08)' : 'transparent',
      color: active ? '#fff' : 'rgba(255,255,255,0.7)',
      fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem',
      transition: 'background 0.12s',
    }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'transparent'; }}>
      <span>{children}</span>
      {active && (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      )}
    </button>
  );
}
