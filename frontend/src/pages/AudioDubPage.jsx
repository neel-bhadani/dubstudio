import { useState, useRef, useEffect, useCallback } from 'react';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import { useIsMobile } from '../hooks/useMediaQuery';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/ui/PageHeader';
import { dubService } from '../services/dubService';
import { languageService } from '../services/languageService';
import { jobStates } from '../styles/theme';

/** What the API accepts here. Checked before the upload so a wrong file is a
 *  toast rather than a round trip. */
const ACCEPTED = ['.mp3', '.wav', '.m4a'];

/** The five pipeline stages, in the words a listener would use. */
const STAGE_LABELS = {
    separate: 'Separating vocals from the background',
    transcribe: 'Transcribing',
    translate: 'Translating',
    synthesize: 'Speaking the translation',
    composite: 'Mixing the final track',
};

const TERMINAL = ['complete', 'failed'];

/** Jobs being watched survive a refresh — a dub takes far longer than a page. */
const TRACKING_KEY = 'audioDubTracking';

const readTracked = () => {
    try {
        const saved = JSON.parse(localStorage.getItem(TRACKING_KEY));
        return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [];
    } catch {
        return [];
    }
};

const writeTracked = (ids) => {
    try {
        localStorage.setItem(TRACKING_KEY, JSON.stringify(ids));
    } catch { /* a full or blocked store is not worth failing the page over */ }
};

const formatSize = (bytes) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const AudioDubPage = ({ onLogout }) => {
    const { colors } = useTheme();
    const { showToast } = useToast();
    const isMobile = useIsMobile();
    const fileInputRef = useRef(null);

    const [file, setFile] = useState(null);
    const [dragging, setDragging] = useState(false);
    const [languages, setLanguages] = useState([]);
    const [selected, setSelected] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const [tracked, setTracked] = useState(readTracked);
    const [statuses, setStatuses] = useState({});
    // The same map as `statuses`, readable without waiting for a re-render —
    // the poll loop decides whether to schedule another tick from it.
    const statusesRef = useRef({});

    const mergeStatuses = useCallback((incoming) => {
        statusesRef.current = { ...statusesRef.current, ...incoming };
        setStatuses(statusesRef.current);
    }, []);

    useEffect(() => {
        languageService
            .listLanguages()
            .then((data) => setLanguages(data.filter((l) => l.active)))
            .catch(() => showToast('Failed to load languages', 'error'))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => writeTracked(tracked), [tracked]);

    /**
     * One poll of every tracked job. Returns whether everything has settled,
     * which is what stops the loop — reading that off `statuses` instead would
     * read the value captured when the loop started, and never stop.
     */
    const poll = useCallback(async (ids) => {
        const results = await Promise.all(
            ids.map((id) =>
                dubService
                    .getStatus(id)
                    .then((status) => [id, status])
                    .catch(() => [id, null])
            )
        );

        const fetched = {};
        const gone = [];
        results.forEach(([id, status]) => {
            if (status) fetched[id] = status;
            // A job we have never seen and cannot fetch has been deleted. One
            // we have seen is more likely a blip, and keeps its last state.
            else if (!statusesRef.current[id]) gone.push(id);
        });

        mergeStatuses(fetched);
        if (gone.length) setTracked((prev) => prev.filter((id) => !gone.includes(id)));

        return ids.every(
            (id) => gone.includes(id) || TERMINAL.includes(fetched[id]?.status)
        );
    }, [mergeStatuses]);

    useEffect(() => {
        if (!tracked.length) return undefined;

        let timer;
        let cancelled = false;

        const tick = async () => {
            const settled = await poll(tracked);
            // Stop once nothing can change again, rather than asking the API
            // the same question forever.
            if (cancelled || settled) return;
            timer = setTimeout(tick, 2500);
        };

        tick();
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [tracked, poll]);

    const chooseFile = (f) => {
        if (!f) return;
        const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
        if (!ACCEPTED.includes(ext)) {
            showToast(`Audio dubbing takes ${ACCEPTED.join(', ')} files`, 'error');
            return;
        }
        setFile(f);
    };

    const toggleLanguage = (code) => {
        setSelected((prev) =>
            prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
        );
    };

    const handleSubmit = async () => {
        if (!file) { showToast('Choose an audio file first', 'error'); return; }
        if (!selected.length) { showToast('Choose at least one target language', 'error'); return; }

        setSubmitting(true);
        try {
            const dubs = await dubService.uploadAudio({
                file,
                title: file.name.replace(/\.[^.]+$/, ''),
                languages: selected,
            });
            const ids = dubs.map((d) => d.job._id);
            // Newest first: the batch just queued is what the user is watching.
            setTracked((prev) => [...ids, ...prev.filter((id) => !ids.includes(id))]);
            // Seeded from the create response so the new rows render at once,
            // then overwritten by the first poll.
            mergeStatuses(Object.fromEntries(dubs.map((d) => [d.job._id, {
                jobId: d.job._id,
                title: d.job.title,
                language: d.job.language,
                status: d.job.status,
                stagesDone: 0,
                stageCount: 5,
                progress: 0,
                queuePosition: d.queuePosition,
            }])));
            showToast(
                dubs.length === 1 ? 'Dub queued' : `${dubs.length} dubs queued`,
                'success'
            );
            setSelected([]);
            setFile(null);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const clearFinished = () => {
        setTracked((prev) => prev.filter((id) => !TERMINAL.includes(statuses[id]?.status)));
    };

    const nameOf = (code) =>
        languages.find((l) => l.code === code)?.name || code;

    const card = {
        background: colors.surface,
        border: `1px solid ${colors.divider}`,
        borderRadius: 8,
        padding: 28,
        marginBottom: 20,
    };
    const cardTitle = {
        fontFamily: "'Space Grotesk', sans-serif",
        fontWeight: 500, fontSize: 15, margin: '0 0 4px', color: colors.text,
    };
    const cardSub = {
        color: colors.textDim, fontSize: 12.5, marginBottom: 20,
        fontFamily: "'Space Grotesk', sans-serif",
    };
    const mono = { fontFamily: "'JetBrains Mono', monospace" };

    return (
        <AppShell onLogout={onLogout}>
            <div style={{ maxWidth: 760, width: '100%', padding: isMobile ? '20px 16px 40px' : '40px 48px 64px' }}>
                <PageHeader
                    eyebrow="Audio dubbing"
                    title="Dub an audio track"
                    description="Upload an MP3, pick the languages you want it in, and each one is queued as its own job. You get an MP3 back with the original music and effects still under the new voice."
                />

                {/* Source */}
                <div style={card}>
                    <h3 style={cardTitle}>Source audio</h3>
                    <div style={cardSub}>MP3, WAV, or M4A — up to 2 GB.</div>

                    {!file ? (
                        <div
                            onClick={() => fileInputRef.current?.click()}
                            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                            onDragLeave={() => setDragging(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setDragging(false);
                                chooseFile(e.dataTransfer.files[0]);
                            }}
                            role="button"
                            tabIndex={0}
                            aria-label="Choose an audio file, or drop one here"
                            onKeyDown={(e) => {
                                // A div is not focusable or activatable on its
                                // own, so without this the uploader cannot be
                                // reached by keyboard at all.
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    fileInputRef.current?.click();
                                }
                            }}
                            onFocus={(e) => {
                                e.currentTarget.style.outline = `2px solid ${colors.accent}`;
                                e.currentTarget.style.outlineOffset = '3px';
                            }}
                            onBlur={(e) => { e.currentTarget.style.outline = 'none'; }}
                            style={{
                                border: `1.5px dashed ${dragging ? colors.accent : colors.borderStrong}`,
                                borderRadius: 8, padding: '48px 20px', textAlign: 'center',
                                cursor: 'pointer', transition: 'border-color 0.2s, background 0.2s',
                                background: dragging ? colors.accentDim : 'transparent',
                            }}
                        >
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="audio/mpeg,audio/wav,audio/mp4,.mp3,.wav,.m4a"
                                style={{ display: 'none' }}
                                onChange={(e) => chooseFile(e.target.files[0])}
                            />
                            <div style={{ fontSize: 26, color: colors.accent, marginBottom: 12 }}>♪</div>
                            <div style={{ fontSize: 13.5, marginBottom: 6, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                                Drag and drop an audio file, or click to browse
                            </div>
                            <div style={{ fontSize: 11.5, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>
                                {ACCEPTED.join(', ')}
                            </div>
                        </div>
                    ) : (
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: 14,
                            border: `1px solid ${colors.divider}`, borderRadius: 8, padding: '14px 18px',
                        }}>
                            <div style={{
                                width: 40, height: 34, borderRadius: 4, background: colors.field,
                                border: `1px solid ${colors.divider}`, display: 'flex',
                                alignItems: 'center', justifyContent: 'center', color: colors.accent,
                                fontSize: 14, flexShrink: 0,
                            }}>♪</div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif", overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {file.name}
                                </div>
                                <div style={{ fontSize: 11, color: colors.textDim, marginTop: 3, ...mono }}>
                                    {formatSize(file.size)}
                                </div>
                            </div>
                            <div onClick={() => setFile(null)} style={{ color: colors.textDim, cursor: 'pointer', fontSize: 16, padding: 4 }}>✕</div>
                        </div>
                    )}
                </div>

                {/* Languages */}
                <div style={card}>
                    <h3 style={cardTitle}>Target languages</h3>
                    <div style={cardSub}>
                        Pick as many as you like. Each is a separate job and costs one credit.
                    </div>

                    {loading ? (
                        <div style={{ color: colors.textDim, fontSize: 13, padding: '20px 0', fontFamily: "'Space Grotesk', sans-serif" }}>
                            Loading languages…
                        </div>
                    ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 10 }}>
                            {languages.map((lang) => {
                                const sel = selected.includes(lang.code);
                                return (
                                    <div
                                        key={lang.code}
                                        onClick={() => toggleLanguage(lang.code)}
                                        style={{
                                            border: `1px solid ${sel ? colors.accent : colors.divider}`,
                                            borderRadius: 6, padding: '10px 8px', textAlign: 'center',
                                            fontSize: 12, cursor: 'pointer',
                                            color: sel ? colors.accent : colors.textDim,
                                            background: sel ? colors.accentDim : 'transparent',
                                            transition: 'border-color 0.15s, color 0.15s, background 0.15s',
                                            fontFamily: "'Space Grotesk', sans-serif",
                                        }}
                                    >
                                        {lang.name}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 40, flexWrap: 'wrap' }}>
                    <span style={{ color: colors.textDim, fontSize: 12, ...mono }}>
                        {selected.length
                            ? `${selected.length} language${selected.length > 1 ? 's' : ''} · ${selected.length} credit${selected.length > 1 ? 's' : ''}`
                            : 'No languages selected'}
                    </span>
                    <button
                        onClick={handleSubmit}
                        disabled={submitting || !file || !selected.length}
                        style={{
                            background: colors.accent, color: '#06070A', border: 'none',
                            padding: '12px 24px', borderRadius: 6, fontSize: 12.5,
                            letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 500,
                            cursor: submitting || !file || !selected.length ? 'not-allowed' : 'pointer',
                            opacity: submitting || !file || !selected.length ? 0.5 : 1,
                            ...mono,
                        }}
                    >
                        {submitting ? 'Queuing…' : 'Queue dub →'}
                    </button>
                </div>

                {/* Progress */}
                {tracked.length > 0 && (
                    <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
                            <h2 style={{ ...cardTitle, fontSize: 16, margin: 0 }}>In progress</h2>
                            <span
                                onClick={clearFinished}
                                style={{ color: colors.textDim, fontSize: 11.5, cursor: 'pointer', ...mono }}
                            >
                                Clear finished
                            </span>
                        </div>

                        {tracked.map((id) => {
                            const s = statuses[id];
                            if (!s) return null;
                            const state = jobStates[s.status] || jobStates.queued;
                            const pct = Math.round((s.progress || 0) * 100);
                            const done = s.status === 'complete';

                            return (
                                <div key={id} style={{ ...card, padding: 20 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: 13.5, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                                                {s.title} <span style={{ color: colors.accent }}>→ {nameOf(s.language)}</span>
                                            </div>
                                            <div style={{ fontSize: 11, color: colors.textDim, marginTop: 4, ...mono }}>
                                                {s.status === 'queued' && (s.queuePosition > 0
                                                    ? `Queued · ${s.queuePosition} ahead`
                                                    : 'Queued · next up')}
                                                {s.status === 'running' && `${STAGE_LABELS[s.stage] || 'Working'} · stage ${s.stagesDone + 1} of ${s.stageCount}`}
                                                {done && `Finished all ${s.stageCount} stages`}
                                                {s.status === 'failed' && (s.error || 'Failed')}
                                            </div>
                                        </div>
                                        <span style={{
                                            color: state.fg, background: state.bg, borderRadius: 4,
                                            padding: '3px 8px', fontSize: 10.5, letterSpacing: '0.06em',
                                            textTransform: 'uppercase', flexShrink: 0, ...mono,
                                        }}>
                                            {state.label}
                                        </span>
                                    </div>

                                    <div style={{ height: 4, borderRadius: 4, background: colors.field, overflow: 'hidden' }}>
                                        <div style={{
                                            height: '100%', width: `${pct}%`,
                                            background: s.status === 'failed' ? colors.error : colors.accent,
                                            transition: 'width 0.4s ease',
                                        }} />
                                    </div>

                                    {done && (
                                        <div style={{ marginTop: 16 }}>
                                            <audio
                                                controls
                                                preload="none"
                                                src={dubService.playbackUrl(id)}
                                                style={{ width: '100%' }}
                                            />
                                            <a
                                                href={dubService.downloadUrl(id)}
                                                style={{
                                                    display: 'inline-block', marginTop: 12,
                                                    border: `1px solid ${colors.borderStrong}`, borderRadius: 6,
                                                    padding: '9px 16px', color: colors.text, textDecoration: 'none',
                                                    fontSize: 12, ...mono,
                                                }}
                                            >
                                                ↓ Download MP3
                                            </a>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </>
                )}
            </div>
        </AppShell>
    );
};

export default AudioDubPage;
