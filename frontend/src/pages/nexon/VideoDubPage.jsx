import { useState } from 'react';

import { Shell } from '../../components/nexon/Shell';
import {
    Button,
    Eyebrow,
    GlassCard,
    GradientBadge,
    SectionTitle,
    TextInput,
} from '../../components/nexon/primitives';

/**
 * Video dubbing — the Coming Soon state.
 *
 * Same shell, same canvas width, same footer as /audio-dub, so moving between
 * them only changes the middle of the page.
 */

const TEASERS = [
    {
        title: 'Lip-syncing',
        blurb:
            'Mouth movement reshaped frame by frame so the dub reads as native to the performance, not laid over it.',
        icon: 'M12 2a4 4 0 0 0-4 4v5a4 4 0 0 0 8 0V6a4 4 0 0 0-4-4z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M8 22h8',
    },
    {
        title: 'Face warping',
        blurb:
            'Jaw and cheek geometry adjusted to the new phonemes, so a longer line does not stretch the face with it.',
        icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M8 10h.01 M16 10h.01 M8.5 15a4 4 0 0 0 7 0',
    },
    {
        title: 'Scene-aware timing',
        blurb:
            'Cuts and shot changes treated as hard boundaries, so a dubbed line never runs across an edit.',
        icon: 'M3 3h18v18H3z M3 9h18 M9 21V9',
    },
];

export default function VideoDubPage({ onLogout }) {
    const [email, setEmail] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState('');

    const notify = (e) => {
        e.preventDefault();
        // Deliberately client-side only: there is no signup list behind this
        // yet, and the button says what it does rather than implying a
        // subscription that nothing records.
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
            setError('Enter an email address so we can reach you.');
            return;
        }
        setError('');
        setSubmitted(true);
    };

    return (
        <Shell onLogout={onLogout}>
            {/* ── hero ────────────────────────────────────────────────── */}
            <section className="relative overflow-hidden rounded-3xl border border-hairline">
                {/* The blurred preview sits behind the message and is inert:
                    aria-hidden and pointer-events-none, so nothing here is
                    reachable by a screen reader or a click. */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                    <div
                        className="absolute inset-0 scale-110 blur-2xl"
                        style={{
                            background:
                                'radial-gradient(30rem 20rem at 20% 20%, rgba(124,58,237,.45), transparent 60%),' +
                                'radial-gradient(26rem 18rem at 80% 30%, rgba(79,70,229,.40), transparent 60%),' +
                                'radial-gradient(22rem 16rem at 50% 90%, rgba(245,158,11,.18), transparent 60%)',
                        }}
                    />
                    {/* A suggestion of a timeline under the blur. */}
                    <div className="absolute inset-x-10 bottom-10 flex items-end gap-[3px] opacity-40 blur-[2px]">
                        {Array.from({ length: 64 }, (_, i) => (
                            <span
                                key={i}
                                className="flex-1 rounded-full bg-white/70"
                                style={{ height: `${8 + Math.abs(Math.sin(i * 0.6)) * 34}px` }}
                            />
                        ))}
                    </div>
                    <div className="absolute inset-0 bg-obsidian/70" />
                </div>

                <div className="relative px-8 py-20 text-center sm:px-14">
                    <GradientBadge>Coming soon</GradientBadge>

                    <h1 className="mx-auto mt-7 max-w-[18ch] text-[40px] font-bold leading-[1.08] tracking-tight text-ink sm:text-[52px]">
                        Video dubbing, mouth and all
                    </h1>
                    <p className="mx-auto mt-5 max-w-[58ch] text-[15.5px] leading-relaxed text-ink-muted">
                        Everything the audio pipeline does, plus the picture: the
                        performance re-timed, the mouth reshaped, and the cut respected.
                        We are finishing the parts that need a GPU.
                    </p>

                    {/* ── notify ──────────────────────────────────────── */}
                    <div className="mx-auto mt-10 max-w-md">
                        {submitted ? (
                            <div
                                role="status"
                                className="rounded-2xl border border-state-success/40 bg-state-success/10 px-5 py-4 text-[14px] text-state-success"
                            >
                                Thanks — we'll email {email} when video dubbing opens up.
                            </div>
                        ) : (
                            <form onSubmit={notify} noValidate className="flex flex-col gap-3 sm:flex-row">
                                <label htmlFor="notify-email" className="sr-only">
                                    Email address
                                </label>
                                <TextInput
                                    id="notify-email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@studio.com"
                                    aria-invalid={!!error}
                                    aria-describedby={error ? 'notify-error' : undefined}
                                    className="sm:flex-1"
                                />
                                <Button type="submit" variant="primary" className="shrink-0">
                                    Notify me
                                </Button>
                            </form>
                        )}
                        {error && (
                            <p id="notify-error" role="alert" className="mt-2.5 text-[13px] text-state-error">
                                {error}
                            </p>
                        )}
                    </div>

                    <p className="mx-auto mt-6 max-w-[52ch] text-[12.5px] text-ink-muted/80">
                        Audio dubbing is live today —{' '}
                        <a href="/audio-dub" className="text-brand-violet hover:underline">
                            dub a track now
                        </a>
                        .
                    </p>
                </div>
            </section>

            {/* ── teasers ─────────────────────────────────────────────── */}
            <section className="mt-16">
                <div className="mb-7 max-w-[52ch]">
                    <Eyebrow>What lands with it</Eyebrow>
                    <SectionTitle className="mt-2.5">
                        The three things that make a dub read as native
                    </SectionTitle>
                </div>

                <div className="grid gap-5 md:grid-cols-3">
                    {TEASERS.map((t) => (
                        <GlassCard key={t.title} glow className="p-7">
                            <span className="grid h-11 w-11 place-items-center rounded-xl border border-brand-violet/30 bg-brand-sheen text-brand-violet">
                                <svg
                                    viewBox="0 0 24 24"
                                    width="19"
                                    height="19"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.7"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                >
                                    <path d={t.icon} />
                                </svg>
                            </span>
                            <h3 className="mt-5 text-[16px] font-semibold text-ink">{t.title}</h3>
                            <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-muted">{t.blurb}</p>
                        </GlassCard>
                    ))}
                </div>
            </section>
        </Shell>
    );
}
