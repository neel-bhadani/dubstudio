import { useCallback, useEffect, useRef, useState } from 'react';

import { Shell } from '../../components/nexon/Shell';
import {
    Button,
    Eyebrow,
    GlassCard,
    SectionTitle,
    SelectCard,
    StatusPill,
    Waveform,
} from '../../components/nexon/primitives';
import { PIPELINE_STAGES, STAGE_COUNT } from '../../constants/pipeline';
import { dubService } from '../../services/dubService';
import { languageService } from '../../services/languageService';

const ACCEPTED = ['.mp3', '.wav', '.m4a'];
const TERMINAL = ['complete', 'failed'];
const TRACKING_KEY = 'nexonDubTracking';

const STAGE_BLURB = {
    separate: 'Lifting the voice away from the music and effects',
    transcribe: 'Reading the speech, line by line, with timings',
    translate: 'Carrying each line across, within the time it has',
    synthesize: 'Speaking the translation in the target language',
    composite: 'Laying the new voice back under the original bed',
};

const TONE_FOR = { complete: 'success', failed: 'error', running: 'processing', queued: 'idle' };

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
    } catch {
        /* a blocked or full store is not worth failing the page over */
    }
};

const formatSize = (bytes) =>
    bytes < 1024 * 1024
        ? `${(bytes / 1024).toFixed(1)} KB`
        : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export default function AudioDubPage({ onLogout }) {
    const fileInputRef = useRef(null);

    const [file, setFile] = useState(null);
    const [dragging, setDragging] = useState(false);
    const [languages, setLanguages] = useState([]);
    const [selected, setSelected] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const [tracked, setTracked] = useState(readTracked);
    const [statuses, setStatuses] = useState({});
    // The same map, readable without waiting for a re-render — the poll loop
    // decides whether to schedule another tick from it.
    const statusesRef = useRef({});

    const mergeStatuses = useCallback((incoming) => {
        statusesRef.current = { ...statusesRef.current, ...incoming };
        setStatuses(statusesRef.current);
    }, []);

    useEffect(() => {
        languageService
            .listLanguages()
            .then((data) => setLanguages(data.filter((l) => l.active)))
            .catch(() => setError('Could not load the language catalogue.'))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => writeTracked(tracked), [tracked]);

    /**
     * One poll of every tracked job. Returns whether everything has settled,
     * which is what stops the loop — reading that off `statuses` instead would
     * read the value captured when the loop started, and never stop.
     */
    const poll = useCallback(
        async (ids) => {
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
                // Never seen and cannot be fetched: deleted. One we have seen
                // is more likely a blip, and keeps its last known state.
                else if (!statusesRef.current[id]) gone.push(id);
            });

            mergeStatuses(fetched);
            if (gone.length) setTracked((prev) => prev.filter((id) => !gone.includes(id)));

            return ids.every((id) => gone.includes(id) || TERMINAL.includes(fetched[id]?.status));
        },
        [mergeStatuses]
    );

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
            setError(`Audio dubbing takes ${ACCEPTED.join(', ')} files.`);
            return;
        }
        setError('');
        setFile(f);
    };

    const toggleLanguage = (code) =>
        setSelected((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));

    const submit = async () => {
        if (!file || !selected.length) return;
        setSubmitting(true);
        setError('');
        try {
            const dubs = await dubService.uploadAudio({
                file,
                title: file.name.replace(/\.[^.]+$/, ''),
                languages: selected,
            });
            const ids = dubs.map((d) => d.job._id);
            setTracked((prev) => [...ids, ...prev.filter((id) => !ids.includes(id))]);
            // Seeded from the create response so the rows render at once, then
            // overwritten by the first poll.
            mergeStatuses(
                Object.fromEntries(
                    dubs.map((d) => [
                        d.job._id,
                        {
                            jobId: d.job._id,
                            title: d.job.title,
                            language: d.job.language,
                            status: d.job.status,
                            stagesDone: 0,
                            stageCount: STAGE_COUNT,
                            progress: 0,
                            queuePosition: d.queuePosition,
                        },
                    ])
                )
            );
            setSelected([]);
            setFile(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const clearFinished = () =>
        setTracked((prev) => prev.filter((id) => !TERMINAL.includes(statuses[id]?.status)));

    const nameOf = (code) => languages.find((l) => l.code === code)?.name || code;
    const ready = !!file && selected.length > 0 && !submitting;

    return (
        <Shell onLogout={onLogout}>
            {/* ── heading ─────────────────────────────────────────────── */}
            <div className="mb-10 max-w-[62ch]">
                <Eyebrow>Audio dubbing</Eyebrow>
                <h1 className="mt-3 text-[34px] font-bold leading-[1.1] tracking-tight text-ink">
                    Dub a track into every language you need
                </h1>
                <p className="mt-4 text-[15px] leading-relaxed text-ink-muted">
                    Drop in an MP3. Each language you pick is queued as its own job and
                    comes back as an MP3, with the original music and effects still
                    playing under the new voice.
                </p>
            </div>

            {error && (
                <div
                    role="alert"
                    className="mb-6 rounded-xl border border-state-error/40 bg-state-error/10 px-4 py-3 text-[13.5px] text-state-error"
                >
                    {error}
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-12">
                {/* ── upload ──────────────────────────────────────────── */}
                <GlassCard className="p-7 lg:col-span-7">
                    <SectionTitle>Source audio</SectionTitle>
                    <p className="mt-1.5 text-[13.5px] text-ink-muted">
                        MP3, WAV or M4A — up to 2 GB.
                    </p>

                    {!file ? (
                        <div
                            role="button"
                            tabIndex={0}
                            aria-label="Choose an audio file, or drop one here"
                            onClick={() => fileInputRef.current?.click()}
                            onKeyDown={(e) => {
                                // A div is neither focusable nor activatable on its
                                // own; without this the uploader is unreachable by
                                // keyboard.
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    fileInputRef.current?.click();
                                }
                            }}
                            onDragOver={(e) => {
                                e.preventDefault();
                                setDragging(true);
                            }}
                            onDragLeave={() => setDragging(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setDragging(false);
                                chooseFile(e.dataTransfer.files[0]);
                            }}
                            className={[
                                'mt-6 grid place-items-center rounded-2xl border border-dashed px-6 py-14 text-center',
                                'transition duration-200',
                                dragging
                                    ? 'border-brand-violet bg-brand-sheen shadow-glow'
                                    : 'border-hairline bg-obsidian/40 hover:border-brand-violet/50',
                            ].join(' ')}
                        >
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="audio/mpeg,audio/wav,audio/mp4,.mp3,.wav,.m4a"
                                className="hidden"
                                onChange={(e) => chooseFile(e.target.files[0])}
                            />
                            <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-gradient text-lg text-white shadow-glow-soft">
                                ♪
                            </span>
                            <p className="mt-4 text-[14.5px] text-ink">
                                Drag and drop an audio file, or click to browse
                            </p>
                            <p className="mt-1.5 font-mono text-[11.5px] text-ink-muted">
                                {ACCEPTED.join('  ·  ')}
                            </p>
                        </div>
                    ) : (
                        <div className="mt-6 flex items-center gap-4 rounded-2xl border border-hairline bg-obsidian/40 px-5 py-4">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-gradient text-white">
                                ♪
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-[14px] text-ink">{file.name}</p>
                                <p className="mt-0.5 font-mono text-[11.5px] text-ink-muted">
                                    {formatSize(file.size)}
                                </p>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => setFile(null)}>
                                Remove
                            </Button>
                        </div>
                    )}
                </GlassCard>

                {/* ── languages ───────────────────────────────────────── */}
                <GlassCard className="p-7 lg:col-span-5">
                    <SectionTitle>Target languages</SectionTitle>
                    <p className="mt-1.5 text-[13.5px] text-ink-muted">
                        Pick as many as you like. Each is a separate job and one credit.
                    </p>

                    {loading ? (
                        <div className="mt-6 grid grid-cols-3 gap-2.5">
                            {Array.from({ length: 9 }, (_, i) => (
                                <div
                                    key={i}
                                    className="h-[42px] animate-pulse rounded-xl border border-hairline bg-glass/40"
                                />
                            ))}
                        </div>
                    ) : (
                        <div className="mt-6 grid grid-cols-3 gap-2.5">
                            {languages.map((lang) => (
                                <SelectCard
                                    key={lang.code}
                                    selected={selected.includes(lang.code)}
                                    onClick={() => toggleLanguage(lang.code)}
                                >
                                    {lang.name}
                                </SelectCard>
                            ))}
                        </div>
                    )}

                    <div className="mt-7 flex items-center justify-between gap-4 border-t border-hairline pt-5">
                        <span className="font-mono text-[11.5px] text-ink-muted">
                            {selected.length
                                ? `${selected.length} selected · ${selected.length} credit${selected.length > 1 ? 's' : ''}`
                                : 'None selected'}
                        </span>
                        <Button variant="primary" onClick={submit} disabled={!ready}>
                            {submitting ? 'Queuing…' : 'Start dubbing'}
                        </Button>
                    </div>
                </GlassCard>
            </div>

            {/* ── progress ────────────────────────────────────────────── */}
            {tracked.length > 0 && (
                <section className="mt-14">
                    <div className="mb-5 flex items-baseline justify-between gap-4">
                        <SectionTitle>In progress</SectionTitle>
                        <Button variant="ghost" size="sm" onClick={clearFinished}>
                            Clear finished
                        </Button>
                    </div>

                    <div className="grid gap-4">
                        {tracked.map((id) => {
                            const s = statuses[id];
                            if (!s) return null;

                            const tone = TONE_FOR[s.status] || 'idle';
                            const running = s.status === 'running';
                            const done = s.status === 'complete';
                            const stage = PIPELINE_STAGES.find((x) => x.key === s.stage);

                            return (
                                <GlassCard key={id} className="p-6">
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="min-w-0">
                                            <h3 className="text-[15px] font-medium text-ink">
                                                {s.title}
                                                <span className="text-brand-violet"> → {nameOf(s.language)}</span>
                                            </h3>
                                            <p className="mt-1.5 font-mono text-[11.5px] text-ink-muted">
                                                {s.status === 'queued' &&
                                                    (s.workerOnline === false
                                                        ? 'Queued · no engine online'
                                                        : s.queuePosition > 0
                                                            ? `Queued · ${s.queuePosition} ahead`
                                                            : 'Queued · next up')}
                                                {running &&
                                                    `Stage ${s.stagesDone + 1} of ${s.stageCount} · ${stage?.label || 'Working'}`}
                                                {done && `Finished all ${s.stageCount} stages`}
                                                {s.status === 'failed' && (s.error || 'Failed')}
                                            </p>
                                        </div>
                                        <StatusPill tone={tone} live={running}>
                                            {s.status}
                                        </StatusPill>
                                    </div>

                                    <Waveform
                                        className="mt-5"
                                        progress={s.progress || 0}
                                        active={running}
                                        tone={s.status === 'failed' ? 'error' : done ? 'success' : 'processing'}
                                    />

                                    {running && stage && (
                                        <p className="mt-3 text-[13px] text-ink-muted">{STAGE_BLURB[stage.key]}</p>
                                    )}

                                    {done && (
                                        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-hairline pt-5">
                                            <audio
                                                controls
                                                preload="none"
                                                src={dubService.playbackUrl(id)}
                                                className="h-10 min-w-0 flex-1"
                                            />
                                            <Button as="a" href={dubService.downloadUrl(id)} variant="secondary" size="sm">
                                                ↓ Download MP3
                                            </Button>
                                        </div>
                                    )}

                                    {done && s.quality && (
                                        <p className="mt-3 font-mono text-[11px] text-ink-muted">
                                            {s.quality.segmentsPlaced} lines placed
                                            {s.quality.overruns > 0
                                                ? ` · ${s.quality.overruns} ran past their slot`
                                                : ' · none ran past their slot'}
                                        </p>
                                    )}
                                </GlassCard>
                            );
                        })}
                    </div>
                </section>
            )}
        </Shell>
    );
}
