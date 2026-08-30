import { StatusDot } from './primitives';

/**
 * The global footer.
 *
 * The model credits name what the pipeline actually loads. An open-source
 * credit block is the most checkable claim on a page — anyone can read the
 * requirements file — so it lists Piper rather than a model the product does
 * not run.
 */
const MODELS = [
  { name: 'Whisper', role: 'Transcription', detail: 'faster-whisper · small, int8' },
  { name: 'Demucs', role: 'Source separation', detail: 'htdemucs' },
  { name: 'NLLB-200', role: 'Translation', detail: 'distilled 600M' },
  { name: 'Piper', role: 'Speech synthesis', detail: 'medium checkpoints' },
];

const LINKS = [
  {
    heading: 'Platform',
    items: [
      { label: 'Audio Dubbing', to: '/audio-dub' },
      { label: 'Video Dubbing', to: '/video-dub' },
      { label: 'API Docs', to: '/api-docs' },
    ],
  },
  {
    heading: 'Resources',
    items: [
      { label: 'Supported languages', to: '/languages' },
      { label: 'Pipeline stages', to: '/audio-dub' },
      { label: 'Status', to: '/audio-dub' },
    ],
  },
];

const SOCIALS = [
  { label: 'GitHub', d: 'M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03a9.5 9.5 0 0 1 5 0c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z' },
  { label: 'X', d: 'M18.9 2H22l-7.1 8.1L23.2 22h-6.5l-5.1-6.6L5.7 22H2.6l7.6-8.7L1.6 2h6.6l4.6 6.1L18.9 2zm-1.1 18h1.7L7.3 3.8H5.5L17.8 20z' },
  { label: 'Discord', d: 'M20.3 4.9A19 19 0 0 0 15.7 3.5l-.2.4a17 17 0 0 1 3.9 1.4 15.6 15.6 0 0 0-11-1.3l-.5.1-.2-.4A19 19 0 0 0 3.7 4.9C1 8.9.3 12.8.7 16.6a19 19 0 0 0 5.7 2.9l.5-.8a12 12 0 0 1-1.9-.9l.4-.3a13 13 0 0 0 11.2 0l.4.3a12 12 0 0 1-1.9.9l.5.8a19 19 0 0 0 5.7-2.9c.5-4.4-.6-8.3-3-11.7zM8.6 14.5c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3zm6.8 0c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3z' },
];

export function Footer({ engineOnline = null }) {
  const status =
    engineOnline === null
      ? { tone: 'idle', label: 'Checking engine', live: false }
      : engineOnline
        ? { tone: 'success', label: 'All systems operational', live: true }
        : { tone: 'error', label: 'No engine online', live: false };

  return (
    <footer className="mt-24 border-t border-hairline bg-glass/30 backdrop-blur-xl">
      <div className="mx-auto max-w-[1200px] px-6 py-14">
        <div className="grid gap-10 md:grid-cols-12">
          {/* Brand + platform status */}
          <div className="md:col-span-4">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-gradient text-[15px] font-extrabold text-white">
                N
              </span>
              <span className="text-[15px] font-bold tracking-tight text-ink">
                Nexon<span className="text-brand-violet">Dub</span>
              </span>
            </div>
            <p className="mt-4 max-w-[34ch] text-[13.5px] leading-relaxed text-ink-muted">
              One track in, every language out. Separation, transcription,
              translation and synthesis, run end to end on open models.
            </p>
            <div className="mt-5 inline-flex items-center gap-2.5 rounded-full border border-hairline bg-obsidian/60 px-3.5 py-2">
              <StatusDot tone={status.tone} live={status.live} />
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted">
                {status.label}
              </span>
            </div>
          </div>

          {/* Model credits */}
          <div className="md:col-span-4">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
              Built on open models
            </h3>
            <ul className="mt-4 space-y-3">
              {MODELS.map((m) => (
                <li key={m.name} className="flex items-baseline justify-between gap-4">
                  <span className="text-[13.5px] text-ink">{m.name}</span>
                  <span className="text-right font-mono text-[11px] leading-relaxed text-ink-muted">
                    {m.role}
                    <span className="block text-ink-muted/60">{m.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Links */}
          {LINKS.map((group) => (
            <div key={group.heading} className="md:col-span-2">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                {group.heading}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {group.items.map((item) => (
                  <li key={item.label}>
                    <a
                      href={item.to}
                      className="text-[13.5px] text-ink-muted transition duration-200 hover:text-ink"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Baseline */}
        <div className="mt-12 flex flex-col-reverse items-start justify-between gap-6 border-t border-hairline pt-7 sm:flex-row sm:items-center">
          <p className="font-mono text-[11px] text-ink-muted">
            © {new Date().getFullYear()} NexonDub
          </p>
          <div className="flex items-center gap-2">
            {SOCIALS.map((s) => (
              <a
                key={s.label}
                href="#"
                aria-label={s.label}
                className="grid h-9 w-9 place-items-center rounded-lg border border-hairline bg-glass/50 text-ink-muted transition duration-200 hover:border-brand-violet/40 hover:text-ink hover:shadow-glow-soft"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                  <path d={s.d} />
                </svg>
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
