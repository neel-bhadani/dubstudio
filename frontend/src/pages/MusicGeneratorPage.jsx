import { useState, useEffect, useCallback, useRef } from 'react';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import { AppShell } from '../components/layout/AppShell';
import { musicService } from '../services/musicService';
import { useIsMobile } from '../hooks/useMediaQuery';

const MODELS = [
    { value: 'musicgen-small', label: 'MusicGen Small', desc: 'Fast, lightweight' },
    { value: 'musicgen-medium', label: 'MusicGen Medium', desc: 'Balanced quality' },
    { value: 'musicgen-large', label: 'MusicGen Large', desc: 'Best quality' },
    { value: 'audiocraft', label: 'AudioCraft', desc: 'Meta research' },
];

const DURATIONS = [
    { value: 5, label: '5s' },
    { value: 10, label: '10s' },
    { value: 15, label: '15s' },
    { value: 30, label: '30s' },
];

const GENRES = [
    { value: 'none', label: 'Any', icon: '♪' },
    { value: 'pop', label: 'Pop', icon: '♫' },
    { value: 'rock', label: 'Rock', icon: '🎸' },
    { value: 'electronic', label: 'Electronic', icon: '⚡' },
    { value: 'classical', label: 'Classical', icon: '🎻' },
    { value: 'jazz', label: 'Jazz', icon: '🎷' },
    { value: 'hip-hop', label: 'Hip-Hop', icon: '🎤' },
    { value: 'ambient', label: 'Ambient', icon: '🌊' },
    { value: 'cinematic', label: 'Cinematic', icon: '🎬' },
];

const PROMPT_SUGGESTIONS = [
    'A dreamy lo-fi hip-hop beat with vinyl crackle and mellow piano chords',
    'Epic orchestral build-up with sweeping strings and powerful brass crescendo',
    'Upbeat tropical house with bright synth leads and a bouncy bassline',
    'Dark ambient soundscape with deep drones and eerie reverberations',
    'Funky jazz groove with walking bass, brushed drums, and a soulful sax solo',
];

const STATUS_CONFIG = {
    queued: { bg: 'transparent', color: 'textDim', border: true, label: 'Queued' },
    processing: { bg: 'warmDim', color: 'warm', border: false, label: 'Generating' },
    completed: { bg: 'accentDim', color: 'accent', border: false, label: 'Ready' },
    failed: { bg: 'rgba(255,77,77,0.12)', color: 'error', border: false, label: 'Failed' },
    cancelled: { bg: 'rgba(255,255,255,0.04)', color: 'textMuted', border: false, label: 'Cancelled' },
};

const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '\u2014';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
};

const formatDuration = (secs) => {
    if (!secs) return '\u2014';
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return m > 0 ? `${m}:${s.toString().padStart(2, '0')}` : `${s}s`;
};

const WaveformViz = ({ active, color, height = 40, barCount = 32 }) => {
    const { colors } = useTheme();
    const c = color || colors.accent;
    const barsRef = useRef(null);

    useEffect(() => {
        if (!active || !barsRef.current) return;
        let raf;
        const bars = barsRef.current.children;
        const animate = () => {
            const t = performance.now() / 1000;
            for (let i = 0; i < bars.length; i++) {
                const h = 6 + Math.sin(i * 0.4 + t * 3.2) * 12 + Math.cos(i * 0.7 + t * 1.8) * 8;
                bars[i].style.height = `${Math.max(3, h)}px`;
            }
            raf = requestAnimationFrame(animate);
        };
        raf = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(raf);
    }, [active]);

    return (
        <div ref={barsRef} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, height }}>
            {Array.from({ length: barCount }).map((_, i) => {
                const baseH = 6 + Math.sin(i * 0.5) * 10 + Math.cos(i * 0.8) * 6;
                return (
                    <div key={i} style={{
                        width: 3,
                        height: active ? undefined : baseH,
                        borderRadius: 2,
                        background: active
                            ? `linear-gradient(180deg, ${c}, ${c}88)`
                            : `${c}44`,
                        transition: active ? 'none' : 'height 0.3s',
                        minHeight: 3,
                    }} />
                );
            })}
        </div>
    );
};

const MusicCard = ({ item, colors, isMobile, onDownload, onDelete, onCancel, onPlay, playing }) => {
    const status = item.status || 'queued';
    const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.queued;
    const id = item.id || item._id;
    const progress = item.progress || 0;

    return (
        <div style={{
            background: colors.surface,
            border: `1px solid ${colors.divider}`,
            borderRadius: 10,
            overflow: 'hidden',
            transition: 'border-color 0.2s, box-shadow 0.2s',
        }}
            onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = colors.borderStrong;
                if (status === 'completed') e.currentTarget.style.boxShadow = `0 0 20px ${colors.accentGlow}`;
            }}
            onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = colors.divider;
                e.currentTarget.style.boxShadow = 'none';
            }}
        >
            {/* Waveform / Visualizer */}
            <div style={{
                height: isMobile ? 88 : 100,
                background: status === 'completed'
                    ? `linear-gradient(135deg, ${colors.elevated}, ${colors.surface})`
                    : colors.elevated,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                overflow: 'hidden',
            }}>
                {status === 'processing' ? (
                    <div style={{ textAlign: 'center' }}>
                        <div style={{
                            width: isMobile ? 40 : 48,
                            height: isMobile ? 40 : 48,
                            borderRadius: '50%',
                            border: `3px solid ${colors.divider}`,
                            borderTopColor: colors.accent,
                            animation: 'spin 1s linear infinite',
                            margin: '0 auto 8px',
                        }} />
                        <span style={{
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: isMobile ? 10 : 11,
                            color: colors.textDim,
                        }}>{progress}%</span>
                    </div>
                ) : status === 'completed' ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '100%' ? 2 : 3, padding: '0 12px', width: '100%', justifyContent: 'center' }}>
                        <WaveformViz active={playing} barCount={isMobile ? 24 : 32} height={isMobile ? 48 : 56} />
                    </div>
                ) : status === 'failed' ? (
                    <svg width={isMobile ? 22 : 26} height={isMobile ? 22 : 26} viewBox="0 0 24 24" fill="none" stroke={colors.error} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
                    </svg>
                ) : (
                    <svg width={isMobile ? 24 : 28} height={isMobile ? 24 : 28} viewBox="0 0 24 24" fill="none" stroke={colors.textFaint} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 12h2M6 8v8M10 5v14M14 9v6M18 7v10M22 12h-2" />
                    </svg>
                )}

                {/* Status badge */}
                <div style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    fontSize: isMobile ? 9 : 10,
                    padding: '3px 8px',
                    borderRadius: 20,
                    background: colors[cfg.bg] || cfg.bg,
                    color: colors[cfg.color] || cfg.color,
                    border: cfg.border ? `1px solid ${colors.divider}` : 'none',
                    fontFamily: "'JetBrains Mono', monospace",
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                }}>
                    {status === 'processing' && (
                        <span style={{ width: 5, height: 5, borderRadius: '50%', background: colors.warm, animation: 'pulse 1.5s ease infinite' }} />
                    )}
                    {cfg.label}
                </div>

                {/* Play button overlay */}
                {status === 'completed' && (
                    <button
                        onClick={(e) => { e.stopPropagation(); onPlay(id); }}
                        style={{
                            position: 'absolute',
                            bottom: 8,
                            left: 8,
                            width: isMobile ? 30 : 34,
                            height: isMobile ? 30 : 34,
                            borderRadius: '50%',
                            background: playing ? colors.accent : colors.accentDim,
                            border: `2px solid ${colors.accent}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            transition: 'background 0.2s',
                        }}
                    >
                        {playing ? (
                            <svg width={isMobile ? 10 : 12} height={isMobile ? 10 : 12} viewBox="0 0 24 24" fill={colors.accent === '#00E6C3' ? '#06070A' : colors.accent}>
                                <rect x="5" y="4" width="5" height="16" rx="1" />
                                <rect x="14" y="4" width="5" height="16" rx="1" />
                            </svg>
                        ) : (
                            <svg width={isMobile ? 10 : 12} height={isMobile ? 10 : 12} viewBox="0 0 24 24" fill={colors.accent === '#00E6C3' ? '#06070A' : colors.accent}>
                                <polygon points="5 3 19 12 5 21 5 3" />
                            </svg>
                        )}
                    </button>
                )}
            </div>

            {/* Info */}
            <div style={{ padding: isMobile ? '10px 12px 12px' : '10px 14px 14px' }}>
                <div style={{
                    fontFamily: "'Space Grotesk', sans-serif",
                    fontSize: isMobile ? 12.5 : 13,
                    fontWeight: 500,
                    color: colors.text,
                    marginBottom: 6,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    lineHeight: 1.3,
                }}>
                    {item.prompt || 'Untitled generation'}
                </div>

                {/* Meta tags */}
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
                    <span style={{
                        fontSize: 9.5,
                        padding: '2px 7px',
                        borderRadius: 4,
                        background: colors.elevated,
                        border: `1px solid ${colors.divider}`,
                        color: colors.textDim,
                        fontFamily: "'JetBrains Mono', monospace",
                    }}>{item.model || '\u2014'}</span>
                    <span style={{
                        fontSize: 9.5,
                        padding: '2px 7px',
                        borderRadius: 4,
                        background: colors.elevated,
                        border: `1px solid ${colors.divider}`,
                        color: colors.textDim,
                        fontFamily: "'JetBrains Mono', monospace",
                    }}>{formatDuration(item.duration)}</span>
                    {item.style && item.style !== 'none' && (
                        <span style={{
                            fontSize: 9.5,
                            padding: '2px 7px',
                            borderRadius: 4,
                            background: colors.accentDim,
                            border: `1px solid ${colors.accent}22`,
                            color: colors.accent,
                            fontFamily: "'JetBrains Mono', monospace",
                        }}>{item.style}</span>
                    )}
                </div>

                {/* Progress bar */}
                {status === 'processing' && (
                    <div style={{ marginBottom: 10 }}>
                        <div style={{
                            height: 3,
                            borderRadius: 2,
                            background: colors.divider,
                            overflow: 'hidden',
                        }}>
                            <div style={{
                                height: '100%',
                                width: `${progress}%`,
                                borderRadius: 2,
                                background: `linear-gradient(90deg, ${colors.accent}, ${colors.warm})`,
                                transition: 'width 0.3s',
                            }} />
                        </div>
                    </div>
                )}

                {/* Footer */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: isMobile ? 9 : 10,
                        color: colors.textFaint,
                    }}>
                        {formatTimeAgo(item.createdAt)}
                    </span>
                    <div style={{ display: 'flex', gap: 4 }}>
                        {status === 'processing' && (
                            <button
                                onClick={() => onCancel(id)}
                                style={{
                                    background: 'none',
                                    border: `1px solid ${colors.divider}`,
                                    borderRadius: 4,
                                    padding: '3px 8px',
                                    color: colors.textDim,
                                    fontSize: isMobile ? 9.5 : 10,
                                    cursor: 'pointer',
                                    fontFamily: "'JetBrains Mono', monospace",
                                    transition: 'border-color 0.15s',
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.borderStrong; }}
                                onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.divider; }}
                            >Cancel</button>
                        )}
                        {status === 'completed' && (
                            <button
                                onClick={() => onDownload(id)}
                                style={{
                                    background: 'none',
                                    border: `1px solid ${colors.accent}44`,
                                    borderRadius: 4,
                                    padding: '3px 8px',
                                    color: colors.accent,
                                    fontSize: isMobile ? 9.5 : 10,
                                    cursor: 'pointer',
                                    fontFamily: "'JetBrains Mono', monospace",
                                    transition: 'background 0.15s',
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = colors.accentDim; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
                            >Download</button>
                        )}
                        {(status === 'completed' || status === 'failed' || status === 'cancelled') && (
                            <button
                                onClick={() => onDelete(id)}
                                style={{
                                    background: 'none',
                                    border: `1px solid ${colors.divider}`,
                                    borderRadius: 4,
                                    padding: '3px 8px',
                                    color: colors.textFaint,
                                    fontSize: isMobile ? 9.5 : 10,
                                    cursor: 'pointer',
                                    fontFamily: "'JetBrains Mono', monospace",
                                    transition: 'color 0.15s, border-color 0.15s',
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.color = colors.error; e.currentTarget.style.borderColor = `${colors.error}44`; }}
                                onMouseLeave={(e) => { e.currentTarget.style.color = colors.textFaint; e.currentTarget.style.borderColor = colors.divider; }}
                            >Delete</button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

const MusicGeneratorPage = ({ onLogout }) => {
    const { colors } = useTheme();
    const isMobile = useIsMobile();
    const { showToast } = useToast();

    const [generations, setGenerations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [activeFilter, setActiveFilter] = useState('all');
    const [playingId, setPlayingId] = useState(null);
    const audioRef = useRef(null);

    const [prompt, setPrompt] = useState('');
    const [model, setModel] = useState('musicgen-medium');
    const [duration, setDuration] = useState(10);
    const [style, setStyle] = useState('none');
    const [negativePrompt, setNegativePrompt] = useState('');
    const [showAdvanced, setShowAdvanced] = useState(false);

    const [confirmDelete, setConfirmDelete] = useState(null);
    const [confirmCancel, setConfirmCancel] = useState(null);
    const pollRef = useRef(null);

    const fetchGenerations = useCallback(() => {
        musicService.listGenerations()
            .then((data) => setGenerations(data || []))
            .catch(() => setGenerations([]))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => { fetchGenerations(); }, [fetchGenerations]);

    useEffect(() => {
        const hasActive = generations.some((g) => g.status === 'processing' || g.status === 'queued');
        if (hasActive && !pollRef.current) {
            pollRef.current = setInterval(() => {
                musicService.listGenerations()
                    .then((data) => setGenerations(data || []))
                    .catch(() => {});
            }, 5000);
        } else if (!hasActive && pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
        }
        return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
    }, [generations]);

    useEffect(() => {
        return () => { if (audioRef.current) { audioRef.current.pause(); } };
    }, []);

    const handlePlay = (id) => {
        if (playingId === id) {
            if (audioRef.current) audioRef.current.pause();
            setPlayingId(null);
            return;
        }
        const gen = generations.find((g) => (g.id || g._id) === id);
        if (!gen) return;
        const url = musicService.getDownloadUrl(id);
        if (audioRef.current) audioRef.current.pause();
        const audio = new Audio(url);
        audio.onended = () => setPlayingId(null);
        audio.onerror = () => { showToast('Failed to play audio', 'error'); setPlayingId(null); };
        audio.play().catch(() => setPlayingId(null));
        audioRef.current = audio;
        setPlayingId(id);
    };

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            showToast('Please enter a prompt', 'error');
            return;
        }
        setGenerating(true);
        try {
            const gen = await musicService.generate({
                prompt: prompt.trim(),
                model,
                duration,
                style,
                negativePrompt: negativePrompt.trim() || undefined,
            });
            setGenerations((prev) => [gen, ...prev]);
            showToast('Music generation queued', 'success');
            setPrompt('');
            setNegativePrompt('');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setGenerating(false);
        }
    };

    const handleDownload = (id) => {
        const url = musicService.getDownloadUrl(id);
        const a = document.createElement('a');
        a.href = url;
        a.download = '';
        a.click();
    };

    const handleDelete = (id) => setConfirmDelete(id);

    const confirmDeleteGeneration = async () => {
        const id = confirmDelete;
        setConfirmDelete(null);
        try {
            await musicService.deleteGeneration(id);
            if (playingId === id && audioRef.current) { audioRef.current.pause(); setPlayingId(null); }
            setGenerations((prev) => prev.filter((g) => (g.id || g._id) !== id));
            showToast('Generation deleted', 'success');
        } catch {
            showToast('Failed to delete generation', 'error');
        }
    };

    const handleCancel = (id) => setConfirmCancel(id);

    const confirmCancelGeneration = async () => {
        const id = confirmCancel;
        setConfirmCancel(null);
        try {
            await musicService.cancelGeneration(id);
            setGenerations((prev) => prev.map((g) => (g.id || g._id) === id ? { ...g, status: 'cancelled' } : g));
            showToast('Generation cancelled', 'success');
        } catch {
            showToast('Failed to cancel', 'error');
        }
    };

    const filtered = activeFilter === 'all' ? generations : generations.filter((g) => g.status === activeFilter);
    const counts = {
        all: generations.length,
        processing: generations.filter((g) => g.status === 'processing' || g.status === 'queued').length,
        completed: generations.filter((g) => g.status === 'completed').length,
        failed: generations.filter((g) => g.status === 'failed').length,
    };

    return (
        <AppShell onLogout={onLogout}>
            <style>{`
                @keyframes spin { to { transform: rotate(360deg); } }
                @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }
                @keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
            `}</style>
            <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '16px 12px' : '24px' }}>

                {/* Breadcrumb */}
                <div style={{
                    fontSize: 11,
                    color: colors.textDim,
                    marginBottom: 10,
                    fontFamily: "'JetBrains Mono', monospace",
                    letterSpacing: '0.03em',
                }}>
                    Dashboard / <span style={{ color: colors.accent }}>Music Gen</span>
                </div>

                {/* Topline */}
                <div style={{ marginBottom: isMobile ? 20 : 28 }}>
                    <h1 style={{
                        fontFamily: "'Space Grotesk', sans-serif",
                        fontWeight: 700,
                        fontSize: isMobile ? 20 : 24,
                        margin: 0,
                        color: colors.text,
                    }}>
                        Music Generator
                    </h1>
                    <p style={{
                        color: colors.textDim,
                        fontSize: isMobile ? 12 : 13,
                        marginTop: 4,
                        fontFamily: "'Space Grotesk', sans-serif",
                    }}>
                        Create music tracks from text descriptions using AI.
                    </p>
                </div>

                {/* Stat cards */}
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                    gap: 12,
                    marginBottom: isMobile ? 20 : 28,
                }}>
                    {[
                        { label: 'Total', value: counts.all, accent: false },
                        { label: 'Active', value: counts.processing, accent: false },
                        { label: 'Completed', value: counts.completed, accent: true },
                        { label: 'Failed', value: counts.failed, accent: false, error: counts.failed > 0 },
                    ].map((stat) => (
                        <div key={stat.label} style={{
                            background: colors.surface,
                            border: `1px solid ${colors.divider}`,
                            borderRadius: 8,
                            padding: isMobile ? '12px 14px' : '14px 18px',
                        }}>
                            <div style={{
                                fontSize: isMobile ? 9.5 : 10,
                                color: colors.textDim,
                                textTransform: 'uppercase',
                                letterSpacing: '0.08em',
                                marginBottom: 8,
                                fontFamily: "'JetBrains Mono', monospace",
                            }}>
                                {stat.label}
                            </div>
                            <div style={{
                                fontFamily: "'Space Grotesk', sans-serif",
                                fontWeight: 700,
                                fontSize: isMobile ? 22 : 26,
                                color: stat.error ? colors.error : stat.accent ? colors.accent : colors.text,
                            }}>
                                {stat.value}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Two-column layout */}
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '320px 1fr',
                    gap: isMobile ? 20 : 24,
                    alignItems: 'start',
                }}>

                    {/* LEFT: Generation panel */}
                    <div style={{ position: isMobile ? 'static' : 'sticky', top: 24 }}>
                        <div style={{
                            background: colors.surface,
                            border: `1px solid ${colors.divider}`,
                            borderRadius: 10,
                            padding: isMobile ? 16 : 20,
                        }}>
                            <div style={{
                                fontSize: isMobile ? 10 : 11,
                                textTransform: 'uppercase',
                                letterSpacing: '0.1em',
                                color: colors.textDim,
                                marginBottom: 16,
                                fontFamily: "'JetBrains Mono', monospace",
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                            }}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6" />
                                </svg>
                                New generation
                            </div>

                            {/* Prompt */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{
                                    display: 'block',
                                    fontSize: 10,
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    color: colors.textDim,
                                    marginBottom: 6,
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}>Prompt</label>
                                <textarea
                                    value={prompt}
                                    onChange={(e) => setPrompt(e.target.value)}
                                    placeholder="Describe the music you want to create..."
                                    rows={4}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        background: colors.field,
                                        border: `1px solid ${colors.divider}`,
                                        borderRadius: 6,
                                        color: colors.text,
                                        fontFamily: "'Space Grotesk', sans-serif",
                                        fontSize: isMobile ? 13 : 13.5,
                                        outline: 'none',
                                        resize: 'vertical',
                                        transition: 'border-color 0.2s',
                                        lineHeight: 1.5,
                                        minHeight: 90,
                                    }}
                                    onFocus={(e) => { e.currentTarget.style.borderColor = colors.accent; }}
                                    onBlur={(e) => { e.currentTarget.style.borderColor = colors.divider; }}
                                />
                                {prompt.length > 0 && (
                                    <div style={{
                                        textAlign: 'right',
                                        fontSize: 9.5,
                                        color: colors.textFaint,
                                        marginTop: 4,
                                        fontFamily: "'JetBrains Mono', monospace",
                                    }}>{prompt.length}/500</div>
                                )}
                            </div>

                            {/* Model */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{
                                    display: 'block',
                                    fontSize: 10,
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    color: colors.textDim,
                                    marginBottom: 8,
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}>Model</label>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {MODELS.map((m) => {
                                        const sel = model === m.value;
                                        return (
                                            <div
                                                key={m.value}
                                                onClick={() => setModel(m.value)}
                                                style={{
                                                    padding: '8px 10px',
                                                    borderRadius: 6,
                                                    border: `1px solid ${sel ? colors.accent : colors.divider}`,
                                                    background: sel ? colors.accentDim : 'transparent',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    transition: 'border-color 0.15s, background 0.15s',
                                                }}
                                                onMouseEnter={(e) => { if (!sel) e.currentTarget.style.borderColor = colors.borderStrong; }}
                                                onMouseLeave={(e) => { if (!sel) e.currentTarget.style.borderColor = colors.divider; }}
                                            >
                                                <span style={{
                                                    fontSize: 12,
                                                    color: sel ? colors.accent : colors.text,
                                                    fontFamily: "'Space Grotesk', sans-serif",
                                                    fontWeight: sel ? 500 : 400,
                                                }}>{m.label}</span>
                                                <span style={{
                                                    fontSize: 10,
                                                    color: colors.textFaint,
                                                    fontFamily: "'JetBrains Mono', monospace",
                                                }}>{m.desc}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Duration */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{
                                    display: 'block',
                                    fontSize: 10,
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    color: colors.textDim,
                                    marginBottom: 8,
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}>Duration</label>
                                <div style={{ display: 'flex', gap: 6 }}>
                                    {DURATIONS.map((d) => (
                                        <button
                                            key={d.value}
                                            onClick={() => setDuration(d.value)}
                                            style={{
                                                flex: 1,
                                                padding: '7px 0',
                                                borderRadius: 6,
                                                border: `1px solid ${duration === d.value ? colors.accent : colors.divider}`,
                                                background: duration === d.value ? colors.accentDim : 'transparent',
                                                color: duration === d.value ? colors.accent : colors.textDim,
                                                fontSize: isMobile ? 11 : 12,
                                                fontFamily: "'JetBrains Mono', monospace",
                                                cursor: 'pointer',
                                                transition: 'border-color 0.15s, background 0.15s',
                                            }}
                                        >{d.label}</button>
                                    ))}
                                </div>
                            </div>

                            {/* Genre / Style */}
                            <div style={{ marginBottom: 16 }}>
                                <label style={{
                                    display: 'block',
                                    fontSize: 10,
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    color: colors.textDim,
                                    marginBottom: 8,
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}>Genre</label>
                                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                                    {GENRES.map((g) => {
                                        const sel = style === g.value;
                                        return (
                                            <button
                                                key={g.value}
                                                onClick={() => setStyle(g.value)}
                                                style={{
                                                    padding: '5px 10px',
                                                    borderRadius: 20,
                                                    border: `1px solid ${sel ? colors.accent : colors.divider}`,
                                                    background: sel ? colors.accentDim : 'transparent',
                                                    color: sel ? colors.accent : colors.textDim,
                                                    fontSize: 11,
                                                    fontFamily: "'Space Grotesk', sans-serif",
                                                    cursor: 'pointer',
                                                    transition: 'all 0.15s',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 4,
                                                }}
                                            >
                                                <span style={{ fontSize: 12 }}>{g.icon}</span>
                                                {g.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Advanced toggle */}
                            <button
                                onClick={() => setShowAdvanced(!showAdvanced)}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    color: colors.textDim,
                                    fontSize: 11,
                                    fontFamily: "'JetBrains Mono', monospace",
                                    cursor: 'pointer',
                                    padding: 0,
                                    marginBottom: showAdvanced ? 12 : 0,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    transition: 'color 0.15s',
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.color = colors.accent; }}
                                onMouseLeave={(e) => { e.currentTarget.style.color = colors.textDim; }}
                            >
                                <span style={{ transform: showAdvanced ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', display: 'inline-block' }}>{'\u25B8'}</span>
                                Negative prompt
                            </button>

                            {showAdvanced && (
                                <div style={{ marginBottom: 16, marginTop: 8 }}>
                                    <input
                                        value={negativePrompt}
                                        onChange={(e) => setNegativePrompt(e.target.value)}
                                        placeholder="Things to avoid..."
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            background: colors.field,
                                            border: `1px solid ${colors.divider}`,
                                            borderRadius: 6,
                                            color: colors.text,
                                            fontFamily: "'JetBrains Mono', monospace",
                                            fontSize: 12,
                                            outline: 'none',
                                            transition: 'border-color 0.2s',
                                        }}
                                        onFocus={(e) => { e.currentTarget.style.borderColor = colors.accent; }}
                                        onBlur={(e) => { e.currentTarget.style.borderColor = colors.divider; }}
                                    />
                                </div>
                            )}

                            {/* Generate button */}
                            <button
                                onClick={handleGenerate}
                                disabled={generating || !prompt.trim()}
                                style={{
                                    width: '100%',
                                    padding: '12px 0',
                                    background: generating || !prompt.trim()
                                        ? colors.elevated
                                        : `linear-gradient(135deg, ${colors.accent}, #00C4A7)`,
                                    color: generating || !prompt.trim() ? colors.textDim : '#06070A',
                                    border: `1px solid ${generating || !prompt.trim() ? colors.divider : colors.accent}`,
                                    borderRadius: 8,
                                    fontFamily: "'JetBrains Mono', monospace",
                                    fontSize: 12.5,
                                    letterSpacing: '0.04em',
                                    textTransform: 'uppercase',
                                    cursor: generating ? 'wait' : 'pointer',
                                    fontWeight: 600,
                                    transition: 'all 0.2s',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 8,
                                }}
                                onMouseEnter={(e) => {
                                    if (!generating && prompt.trim()) {
                                        e.currentTarget.style.boxShadow = `0 0 20px ${colors.accentGlow}`;
                                    }
                                }}
                                onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; }}
                            >
                                {generating ? (
                                    <>
                                        <div style={{
                                            width: 14, height: 14,
                                            border: `2px solid ${colors.textDim}`,
                                            borderTopColor: colors.accent,
                                            borderRadius: '50%',
                                            animation: 'spin 1s linear infinite',
                                        }} />
                                        Generating...
                                    </>
                                ) : (
                                    <>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
                                        </svg>
                                        Generate music
                                    </>
                                )}
                            </button>
                        </div>

                        {/* Prompt suggestions (shown when prompt is empty) */}
                        {!prompt && (
                            <div style={{
                                marginTop: 12,
                                padding: '14px 16px',
                                background: colors.surface,
                                border: `1px solid ${colors.divider}`,
                                borderRadius: 10,
                            }}>
                                <div style={{
                                    fontSize: 10,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.1em',
                                    color: colors.textFaint,
                                    marginBottom: 10,
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}>Try a prompt</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {PROMPT_SUGGESTIONS.map((s, i) => (
                                        <button
                                            key={i}
                                            onClick={() => setPrompt(s)}
                                            style={{
                                                textAlign: 'left',
                                                background: 'none',
                                                border: `1px solid transparent`,
                                                borderRadius: 6,
                                                padding: '7px 10px',
                                                color: colors.textDim,
                                                fontSize: 11.5,
                                                fontFamily: "'Space Grotesk', sans-serif",
                                                cursor: 'pointer',
                                                lineHeight: 1.4,
                                                transition: 'border-color 0.15s, color 0.15s, background 0.15s',
                                            }}
                                            onMouseEnter={(e) => {
                                                e.currentTarget.style.borderColor = colors.divider;
                                                e.currentTarget.style.color = colors.text;
                                                e.currentTarget.style.background = colors.field;
                                            }}
                                            onMouseLeave={(e) => {
                                                e.currentTarget.style.borderColor = 'transparent';
                                                e.currentTarget.style.color = colors.textDim;
                                                e.currentTarget.style.background = 'none';
                                            }}
                                        >
                                            {s.length > 70 ? s.slice(0, 70) + '...' : s}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* RIGHT: Results */}
                    <div>
                        {/* Filter bar */}
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 16,
                            flexWrap: 'wrap',
                            gap: 8,
                        }}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {[
                                    { key: 'all', label: 'All', count: counts.all },
                                    { key: 'processing', label: 'Active', count: counts.processing },
                                    { key: 'completed', label: 'Completed', count: counts.completed },
                                    { key: 'failed', label: 'Failed', count: counts.failed },
                                ].map((f) => (
                                    <button
                                        key={f.key}
                                        onClick={() => setActiveFilter(f.key)}
                                        style={{
                                            fontSize: isMobile ? 10.5 : 11,
                                            padding: isMobile ? '5px 10px' : '6px 12px',
                                            borderRadius: 20,
                                            border: `1px solid ${activeFilter === f.key ? colors.accent : colors.divider}`,
                                            background: activeFilter === f.key ? colors.accentDim : 'transparent',
                                            color: activeFilter === f.key ? colors.accent : colors.textDim,
                                            cursor: 'pointer',
                                            fontFamily: "'JetBrains Mono', monospace",
                                            transition: 'all 0.15s',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 5,
                                        }}
                                    >
                                        {f.label}
                                        <span style={{
                                            fontSize: 9,
                                            padding: '1px 5px',
                                            borderRadius: 10,
                                            background: activeFilter === f.key ? `${colors.accent}22` : colors.elevated,
                                            color: activeFilter === f.key ? colors.accent : colors.textFaint,
                                        }}>{f.count}</span>
                                    </button>
                                ))}
                            </div>
                            <div style={{
                                fontSize: 10.5,
                                color: colors.textFaint,
                                fontFamily: "'JetBrains Mono', monospace",
                            }}>
                                {filtered.length} track{filtered.length !== 1 ? 's' : ''}
                            </div>
                        </div>

                        {/* Grid */}
                        {loading ? (
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(260px, 1fr))',
                                gap: 14,
                            }}>
                                {[1, 2, 3].map((i) => (
                                    <div key={i} style={{
                                        background: colors.surface,
                                        border: `1px solid ${colors.divider}`,
                                        borderRadius: 10,
                                        overflow: 'hidden',
                                    }}>
                                        <div style={{
                                            height: 100,
                                            background: `linear-gradient(90deg, ${colors.elevated}, ${colors.surface}, ${colors.elevated})`,
                                            backgroundSize: '200% 100%',
                                            animation: 'shimmer 1.5s ease infinite',
                                        }} />
                                        <div style={{ padding: 14 }}>
                                            <div style={{
                                                height: 12,
                                                width: '70%',
                                                borderRadius: 4,
                                                background: `linear-gradient(90deg, ${colors.elevated}, ${colors.surface}, ${colors.elevated})`,
                                                backgroundSize: '200% 100%',
                                                animation: 'shimmer 1.5s ease infinite',
                                                marginBottom: 8,
                                            }} />
                                            <div style={{
                                                height: 10,
                                                width: '45%',
                                                borderRadius: 4,
                                                background: `linear-gradient(90deg, ${colors.elevated}, ${colors.surface}, ${colors.elevated})`,
                                                backgroundSize: '200% 100%',
                                                animation: 'shimmer 1.5s ease infinite',
                                            }} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : filtered.length === 0 ? (
                            <div style={{
                                textAlign: 'center',
                                padding: isMobile ? '48px 16px' : '72px 22px',
                                background: colors.surface,
                                border: `1px solid ${colors.divider}`,
                                borderRadius: 10,
                            }}>
                                <div style={{
                                    width: 56,
                                    height: 56,
                                    borderRadius: 12,
                                    background: colors.accentDim,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    margin: '0 auto 16px',
                                }}>
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
                                    </svg>
                                </div>
                                <div style={{
                                    fontFamily: "'Space Grotesk', sans-serif",
                                    fontSize: isMobile ? 13 : 14,
                                    fontWeight: 500,
                                    color: colors.text,
                                    marginBottom: 6,
                                }}>
                                    {activeFilter !== 'all' ? 'No matching tracks' : 'No tracks generated yet'}
                                </div>
                                <div style={{
                                    fontFamily: "'Space Grotesk', sans-serif",
                                    fontSize: isMobile ? 12 : 12.5,
                                    color: colors.textDim,
                                    maxWidth: 280,
                                    margin: '0 auto',
                                    lineHeight: 1.5,
                                }}>
                                    {activeFilter !== 'all'
                                        ? 'Try a different filter to see more results.'
                                        : 'Describe your music in the prompt panel and hit Generate.'}
                                </div>
                            </div>
                        ) : (
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(260px, 1fr))',
                                gap: 14,
                            }}>
                                {filtered.map((g) => (
                                    <MusicCard
                                        key={g.id || g._id}
                                        item={g}
                                        colors={colors}
                                        isMobile={isMobile}
                                        onDownload={handleDownload}
                                        onDelete={handleDelete}
                                        onCancel={handleCancel}
                                        onPlay={handlePlay}
                                        playing={playingId === (g.id || g._id)}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <ConfirmDialog
                open={!!confirmDelete}
                title="Delete track"
                message="Are you sure you want to delete this music generation? This action cannot be undone."
                confirmLabel="Delete"
                danger
                onConfirm={confirmDeleteGeneration}
                onCancel={() => setConfirmDelete(null)}
            />
            <ConfirmDialog
                open={!!confirmCancel}
                title="Cancel generation"
                message="Are you sure you want to cancel this music generation?"
                confirmLabel="Cancel generation"
                danger
                onConfirm={confirmCancelGeneration}
                onCancel={() => setConfirmCancel(null)}
            />
        </AppShell>
    );
};

export default MusicGeneratorPage;
