import { useState, useEffect, useCallback, useRef } from 'react';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import { AppShell } from '../components/layout/AppShell';
import { videoGeneratorService } from '../services/videoGeneratorService';
import { useIsMobile } from '../hooks/useMediaQuery';

const MODELS = [
    { value: 'stable-video', label: 'Stable Video Diffusion' },
    { value: 'runway-gen3', label: 'Runway Gen-3' },
    { value: 'kling-1.5', label: 'Kling 1.5' },
];

const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4'];

const STYLES = [
    { value: 'cinematic', label: 'Cinematic' },
    { value: 'anime', label: 'Anime' },
    { value: '3d-render', label: '3D Render' },
    { value: 'realistic', label: 'Realistic' },
    { value: 'watercolor', label: 'Watercolor' },
    { value: 'none', label: 'None' },
];

const DURATIONS = [
    { value: 2, label: '2s' },
    { value: 4, label: '4s' },
    { value: 6, label: '6s' },
    { value: 8, label: '8s' },
];

const STATUS_CONFIG = {
    queued: { bg: 'transparent', color: 'textDim', border: true, label: 'Queued' },
    processing: { bg: 'warmDim', color: 'warm', border: false, label: 'Generating' },
    completed: { bg: 'accentDim', color: 'accent', border: false, label: 'Completed' },
    failed: { bg: 'rgba(255,77,77,0.12)', color: 'error', border: false, label: 'Failed' },
    cancelled: { bg: 'rgba(255,255,255,0.04)', color: 'textMuted', border: false, label: 'Cancelled' },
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

const VideoCard = ({ video, colors, isMobile, onDownload, onDelete, onCancel }) => {
    const status = video.status || 'queued';
    const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.queued;
    const vid = video.id || video._id;
    const progress = video.progress || 0;

    return (
        <div style={{
            background: colors.surface,
            border: `1px solid ${colors.divider}`,
            borderRadius: 8,
            overflow: 'hidden',
            transition: 'border-color 0.2s',
        }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.borderStrong; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.divider; }}
        >
            {/* Thumbnail / Preview */}
            <div style={{
                aspectRatio: video.aspectRatio || '16/9',
                background: colors.elevated,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                overflow: 'hidden',
            }}>
                {video.thumbnailUrl ? (
                    <img src={video.thumbnailUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : status === 'processing' ? (
                    <div style={{ textAlign: 'center' }}>
                        <div style={{
                            width: isMobile ? 48 : 56,
                            height: isMobile ? 48 : 56,
                            borderRadius: '50%',
                            border: `3px solid ${colors.divider}`,
                            borderTopColor: colors.accent,
                            animation: 'spin 1s linear infinite',
                            margin: '0 auto 10px',
                        }} />
                        <span style={{
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: isMobile ? 11 : 12,
                            color: colors.textDim,
                        }}>{progress}%</span>
                    </div>
                ) : status === 'completed' ? (
                    <div style={{
                        width: isMobile ? 40 : 48,
                        height: isMobile ? 40 : 48,
                        borderRadius: '50%',
                        background: colors.accentDim,
                        border: `2px solid ${colors.accent}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                    }}>
                        <svg width={isMobile ? 16 : 20} height={isMobile ? 16 : 20} viewBox="0 0 24 24" fill={colors.accent}>
                            <polygon points="5 3 19 12 5 21 5 3" />
                        </svg>
                    </div>
                ) : status === 'failed' ? (
                    <svg width={isMobile ? 24 : 28} height={isMobile ? 24 : 28} viewBox="0 0 24 24" fill="none" stroke={colors.error} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
                    </svg>
                ) : (
                    <span style={{ color: colors.textFaint, fontSize: isMobile ? 10 : 11, fontFamily: "'JetBrains Mono', monospace" }}>No preview</span>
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
            </div>

            {/* Info */}
            <div style={{ padding: isMobile ? 12 : 14 }}>
                <div style={{
                    fontFamily: "'Space Grotesk', sans-serif",
                    fontSize: isMobile ? 13 : 14,
                    fontWeight: 500,
                    color: colors.text,
                    marginBottom: 4,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                }}>
                    {video.prompt || 'Untitled generation'}
                </div>
                <div style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: isMobile ? 10 : 11,
                    color: colors.textDim,
                    marginBottom: 10,
                    display: 'flex',
                    gap: 8,
                    flexWrap: 'wrap',
                }}>
                    <span>{video.model || '—'}</span>
                    <span style={{ color: colors.divider }}>|</span>
                    <span>{video.aspectRatio || '16:9'}</span>
                    <span style={{ color: colors.divider }}>|</span>
                    <span>{video.duration || 4}s</span>
                </div>

                {/* Progress bar for processing */}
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
                                background: colors.accent,
                                transition: 'width 0.3s',
                            }} />
                        </div>
                    </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: isMobile ? 9.5 : 10,
                        color: colors.textFaint,
                    }}>
                        {formatTimeAgo(video.createdAt)}
                    </span>
                    <div style={{ display: 'flex', gap: 4 }}>
                        {status === 'processing' && (
                            <button
                                onClick={() => onCancel(vid)}
                                style={{
                                    background: 'none',
                                    border: `1px solid ${colors.divider}`,
                                    borderRadius: 4,
                                    padding: '4px 8px',
                                    color: colors.textDim,
                                    fontSize: isMobile ? 10 : 11,
                                    cursor: 'pointer',
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}
                            >Cancel</button>
                        )}
                        {status === 'completed' && (
                            <button
                                onClick={() => onDownload(vid)}
                                style={{
                                    background: 'none',
                                    border: `1px solid ${colors.accent}`,
                                    borderRadius: 4,
                                    padding: '4px 8px',
                                    color: colors.accent,
                                    fontSize: isMobile ? 10 : 11,
                                    cursor: 'pointer',
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}
                            >Download</button>
                        )}
                        {(status === 'completed' || status === 'failed' || status === 'cancelled') && (
                            <button
                                onClick={() => onDelete(vid)}
                                style={{
                                    background: 'none',
                                    border: `1px solid ${colors.divider}`,
                                    borderRadius: 4,
                                    padding: '4px 8px',
                                    color: colors.error,
                                    fontSize: isMobile ? 10 : 11,
                                    cursor: 'pointer',
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}
                            >Delete</button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

const VideoGeneratorPage = ({ onLogout }) => {
    const { colors } = useTheme();
    const isMobile = useIsMobile();
    const { showToast } = useToast();

    const [videos, setVideos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [activeFilter, setActiveFilter] = useState('all');

    // Form state
    const [prompt, setPrompt] = useState('');
    const [model, setModel] = useState('stable-video');
    const [aspectRatio, setAspectRatio] = useState('16:9');
    const [duration, setDuration] = useState(4);
    const [style, setStyle] = useState('cinematic');
    const [negativePrompt, setNegativePrompt] = useState('');
    const [showAdvanced, setShowAdvanced] = useState(false);

    const [confirmDelete, setConfirmDelete] = useState(null);
    const [confirmCancel, setConfirmCancel] = useState(null);
    const pollRef = useRef(null);

    const fetchVideos = useCallback(() => {
        videoGeneratorService.listVideos()
            .then((data) => setVideos(data || []))
            .catch(() => setVideos([]))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => { fetchVideos(); }, [fetchVideos]);

    // Poll active generations
    useEffect(() => {
        const hasActive = videos.some((v) => v.status === 'processing' || v.status === 'queued');
        if (hasActive && !pollRef.current) {
            pollRef.current = setInterval(() => {
                videoGeneratorService.listVideos()
                    .then((data) => setVideos(data || []))
                    .catch(() => {});
            }, 5000);
        } else if (!hasActive && pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
        }
        return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
    }, [videos]);

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            showToast('Please enter a prompt', 'error');
            return;
        }
        setGenerating(true);
        try {
            const video = await videoGeneratorService.generate({
                prompt: prompt.trim(),
                model,
                aspectRatio,
                duration,
                style,
                negativePrompt: negativePrompt.trim() || undefined,
            });
            setVideos((prev) => [video, ...prev]);
            showToast('Video generation queued', 'success');
            setPrompt('');
            setNegativePrompt('');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setGenerating(false);
        }
    };

    const handleDownload = (id) => {
        const url = videoGeneratorService.getDownloadUrl(id);
        const a = document.createElement('a');
        a.href = url;
        a.download = '';
        a.click();
    };

    const handleDelete = async (id) => {
        setConfirmDelete(id);
    };

    const confirmDeleteVideo = async () => {
        const id = confirmDelete;
        setConfirmDelete(null);
        try {
            await videoGeneratorService.deleteVideo(id);
            setVideos((prev) => prev.filter((v) => (v.id || v._id) !== id));
            showToast('Video deleted', 'success');
        } catch {
            showToast('Failed to delete video', 'error');
        }
    };

    const handleCancel = (id) => {
        setConfirmCancel(id);
    };

    const confirmCancelVideo = async () => {
        const id = confirmCancel;
        setConfirmCancel(null);
        try {
            await videoGeneratorService.cancelVideo(id);
            setVideos((prev) => prev.map((v) => (v.id || v._id) === id ? { ...v, status: 'cancelled' } : v));
            showToast('Generation cancelled', 'success');
        } catch {
            showToast('Failed to cancel', 'error');
        }
    };

    const filtered = activeFilter === 'all' ? videos : videos.filter((v) => v.status === activeFilter);
    const counts = {
        all: videos.length,
        processing: videos.filter((v) => v.status === 'processing' || v.status === 'queued').length,
        completed: videos.filter((v) => v.status === 'completed').length,
        failed: videos.filter((v) => v.status === 'failed').length,
    };

    return (
        <AppShell onLogout={onLogout}>
            <style>{`
                @keyframes spin { to { transform: rotate(360deg); } }
                @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }
            `}</style>
            <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '0 12px' : '0' }}>
                {/* Topline */}
                <div style={{ marginBottom: isMobile ? 20 : 28 }}>
                    <h1 style={{
                        fontFamily: "'Space Grotesk', sans-serif",
                        fontWeight: 700,
                        fontSize: isMobile ? 20 : 24,
                        margin: 0,
                        color: colors.text,
                    }}>
                        Video Generator
                    </h1>
                    <p style={{
                        color: colors.textDim,
                        fontSize: isMobile ? 12 : 13,
                        marginTop: 4,
                        fontFamily: "'Space Grotesk', sans-serif",
                    }}>
                        Generate videos from text prompts using AI models.
                    </p>
                </div>

                {/* Generation form */}
                <div style={{
                    background: colors.surface,
                    border: `1px solid ${colors.divider}`,
                    borderRadius: 8,
                    padding: isMobile ? 16 : 24,
                    marginBottom: isMobile ? 20 : 24,
                }}>
                    <div style={{
                        fontSize: isMobile ? 10 : 11,
                        textTransform: 'uppercase',
                        letterSpacing: '0.1em',
                        color: colors.textDim,
                        marginBottom: 14,
                        fontFamily: "'JetBrains Mono', monospace",
                    }}>
                        New generation
                    </div>

                    {/* Prompt */}
                    <div style={{ marginBottom: 14 }}>
                        <textarea
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder="A golden retriever running through a field of wildflowers at sunset, cinematic lighting..."
                            rows={3}
                            style={{
                                width: '100%',
                                padding: '12px 14px',
                                background: colors.field,
                                border: `1px solid ${colors.divider}`,
                                borderRadius: 6,
                                color: colors.text,
                                fontFamily: "'Space Grotesk', sans-serif",
                                fontSize: isMobile ? 13 : 14,
                                outline: 'none',
                                resize: 'vertical',
                                transition: 'border-color 0.2s',
                            }}
                            onFocus={(e) => { e.currentTarget.style.borderColor = colors.accent; }}
                            onBlur={(e) => { e.currentTarget.style.borderColor = colors.divider; }}
                        />
                    </div>

                    {/* Model + Aspect + Duration row */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: isMobile ? '1fr 1fr' : '1fr 1fr 1fr',
                        gap: 12,
                        marginBottom: 14,
                    }}>
                        <div>
                            <label style={{
                                display: 'block',
                                fontSize: 10,
                                letterSpacing: '0.08em',
                                textTransform: 'uppercase',
                                color: colors.textDim,
                                marginBottom: 6,
                                fontFamily: "'JetBrains Mono', monospace",
                            }}>Model</label>
                            <select
                                value={model}
                                onChange={(e) => setModel(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '9px 12px',
                                    background: colors.field,
                                    border: `1px solid ${colors.divider}`,
                                    borderRadius: 6,
                                    color: colors.text,
                                    fontFamily: "'JetBrains Mono', monospace",
                                    fontSize: isMobile ? 11 : 12,
                                    cursor: 'pointer',
                                    outline: 'none',
                                }}
                            >
                                {MODELS.map((m) => (
                                    <option key={m.value} value={m.value}>{m.label}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label style={{
                                display: 'block',
                                fontSize: 10,
                                letterSpacing: '0.08em',
                                textTransform: 'uppercase',
                                color: colors.textDim,
                                marginBottom: 6,
                                fontFamily: "'JetBrains Mono', monospace",
                            }}>Aspect Ratio</label>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                {ASPECT_RATIOS.map((ar) => (
                                    <button
                                        key={ar}
                                        onClick={() => setAspectRatio(ar)}
                                        style={{
                                            padding: '6px 10px',
                                            borderRadius: 4,
                                            border: `1px solid ${aspectRatio === ar ? colors.accent : colors.divider}`,
                                            background: aspectRatio === ar ? colors.accentDim : 'transparent',
                                            color: aspectRatio === ar ? colors.accent : colors.textDim,
                                            fontSize: isMobile ? 10 : 11,
                                            fontFamily: "'JetBrains Mono', monospace",
                                            cursor: 'pointer',
                                        }}
                                    >{ar}</button>
                                ))}
                            </div>
                        </div>
                        <div style={{ gridColumn: isMobile ? 'span 2' : undefined }}>
                            <label style={{
                                display: 'block',
                                fontSize: 10,
                                letterSpacing: '0.08em',
                                textTransform: 'uppercase',
                                color: colors.textDim,
                                marginBottom: 6,
                                fontFamily: "'JetBrains Mono', monospace",
                            }}>Duration</label>
                            <div style={{ display: 'flex', gap: 4 }}>
                                {DURATIONS.map((d) => (
                                    <button
                                        key={d.value}
                                        onClick={() => setDuration(d.value)}
                                        style={{
                                            padding: '6px 12px',
                                            borderRadius: 4,
                                            border: `1px solid ${duration === d.value ? colors.accent : colors.divider}`,
                                            background: duration === d.value ? colors.accentDim : 'transparent',
                                            color: duration === d.value ? colors.accent : colors.textDim,
                                            fontSize: isMobile ? 10 : 11,
                                            fontFamily: "'JetBrains Mono', monospace",
                                            cursor: 'pointer',
                                        }}
                                    >{d.label}</button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Advanced toggle */}
                    <button
                        onClick={() => setShowAdvanced(!showAdvanced)}
                        style={{
                            background: 'none',
                            border: 'none',
                            color: colors.accent,
                            fontSize: isMobile ? 11 : 12,
                            fontFamily: "'JetBrains Mono', monospace",
                            cursor: 'pointer',
                            padding: 0,
                            marginBottom: showAdvanced ? 12 : 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                        }}
                    >
                        <span style={{ transform: showAdvanced ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', display: 'inline-block' }}>▸</span>
                        Advanced options
                    </button>

                    {showAdvanced && (
                        <div style={{ marginBottom: 14 }}>
                            <div style={{ marginBottom: 12 }}>
                                <label style={{
                                    display: 'block',
                                    fontSize: 10,
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    color: colors.textDim,
                                    marginBottom: 6,
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}>Style</label>
                                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                    {STYLES.map((s) => (
                                        <button
                                            key={s.value}
                                            onClick={() => setStyle(s.value)}
                                            style={{
                                                padding: '5px 10px',
                                                borderRadius: 4,
                                                border: `1px solid ${style === s.value ? colors.accent : colors.divider}`,
                                                background: style === s.value ? colors.accentDim : 'transparent',
                                                color: style === s.value ? colors.accent : colors.textDim,
                                                fontSize: isMobile ? 10 : 11,
                                                fontFamily: "'JetBrains Mono', monospace",
                                                cursor: 'pointer',
                                            }}
                                        >{s.label}</button>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label style={{
                                    display: 'block',
                                    fontSize: 10,
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    color: colors.textDim,
                                    marginBottom: 6,
                                    fontFamily: "'JetBrains Mono', monospace",
                                }}>Negative prompt</label>
                                <input
                                    value={negativePrompt}
                                    onChange={(e) => setNegativePrompt(e.target.value)}
                                    placeholder="Things to avoid in the generated video..."
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        background: colors.field,
                                        border: `1px solid ${colors.divider}`,
                                        borderRadius: 6,
                                        color: colors.text,
                                        fontFamily: "'JetBrains Mono', monospace",
                                        fontSize: isMobile ? 11 : 12,
                                        outline: 'none',
                                        transition: 'border-color 0.2s',
                                    }}
                                    onFocus={(e) => { e.currentTarget.style.borderColor = colors.accent; }}
                                    onBlur={(e) => { e.currentTarget.style.borderColor = colors.divider; }}
                                />
                            </div>
                        </div>
                    )}

                    {/* Generate button */}
                    <button
                        onClick={handleGenerate}
                        disabled={generating || !prompt.trim()}
                        style={{
                            padding: isMobile ? '11px 0' : '12px 24px',
                            background: colors.accent,
                            color: '#06070A',
                            border: 'none',
                            borderRadius: 6,
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: isMobile ? 11.5 : 12.5,
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                            cursor: generating ? 'wait' : 'pointer',
                            fontWeight: 500,
                            opacity: generating || !prompt.trim() ? 0.6 : 1,
                            transition: 'opacity 0.15s',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            width: isMobile ? '100%' : 'auto',
                        }}
                    >
                        {generating ? (
                            <>Queuing...</>
                        ) : (
                            <>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />
                                </svg>
                                Generate video
                            </>
                        )}
                    </button>
                </div>

                {/* Filter chips */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
                    {[
                        { key: 'all', label: `All (${counts.all})` },
                        { key: 'processing', label: `Active (${counts.processing})` },
                        { key: 'completed', label: `Completed (${counts.completed})` },
                        { key: 'failed', label: `Failed (${counts.failed})` },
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
                            }}
                        >{f.label}</button>
                    ))}
                </div>

                {/* Video grid */}
                {loading ? (
                    <div style={{
                        textAlign: 'center',
                        padding: isMobile ? '40px 16px' : '60px 22px',
                        color: colors.textDim,
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: isMobile ? 11 : 12,
                        letterSpacing: '0.06em',
                    }}>
                        Loading videos...
                    </div>
                ) : filtered.length === 0 ? (
                    <div style={{
                        textAlign: 'center',
                        padding: isMobile ? '48px 16px' : '72px 22px',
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
                                <polygon points="5 3 19 12 5 21 5 3" />
                            </svg>
                        </div>
                        <div style={{
                            fontFamily: "'Space Grotesk', sans-serif",
                            fontSize: isMobile ? 13 : 14,
                            fontWeight: 500,
                            color: colors.text,
                            marginBottom: 6,
                        }}>
                            {activeFilter !== 'all' ? 'No matching videos' : 'No videos generated yet'}
                        </div>
                        <div style={{
                            fontFamily: "'Space Grotesk', sans-serif",
                            fontSize: isMobile ? 12 : 12.5,
                            color: colors.textDim,
                        }}>
                            {activeFilter !== 'all' ? 'Try a different filter.' : 'Enter a prompt above to generate your first video.'}
                        </div>
                    </div>
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(280, 1fr))',
                        gap: 16,
                    }}>
                        {filtered.map((v) => (
                            <VideoCard
                                key={v.id || v._id}
                                video={v}
                                colors={colors}
                                isMobile={isMobile}
                                onDownload={handleDownload}
                                onDelete={handleDelete}
                                onCancel={handleCancel}
                            />
                        ))}
                    </div>
                )}
            </div>

            <ConfirmDialog
                open={!!confirmDelete}
                title="Delete video"
                message="Are you sure you want to delete this generated video? This action cannot be undone."
                confirmLabel="Delete"
                danger
                onConfirm={confirmDeleteVideo}
                onCancel={() => setConfirmDelete(null)}
            />
            <ConfirmDialog
                open={!!confirmCancel}
                title="Cancel generation"
                message="Are you sure you want to cancel this video generation?"
                confirmLabel="Cancel generation"
                danger
                onConfirm={confirmCancelVideo}
                onCancel={() => setConfirmCancel(null)}
            />
        </AppShell>
    );
};

export default VideoGeneratorPage;
