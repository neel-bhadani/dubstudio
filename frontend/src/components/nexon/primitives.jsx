/**
 * NexonDub primitives.
 *
 * Everything visual in this design system is assembled from these. The point
 * is that a card, a button or a status chip cannot drift page to page: there
 * is one definition of each, and the pages compose them.
 */

/* ── surface ──────────────────────────────────────────────────────────── */

/**
 * The glass panel: translucent #161F30 over the obsidian ground, a hairline
 * border, and a blur. `glow` lifts it on hover — reserved for surfaces that
 * are actually interactive, so the glow means something.
 */
export function GlassCard({ as: As = 'div', glow = false, className = '', children, ...rest }) {
  return (
    <As
      className={[
        'glass-surface rounded-2xl shadow-panel transition duration-200',
        glow ? 'hover:border-brand-violet/40 hover:shadow-glow' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </As>
  );
}

/* ── type ─────────────────────────────────────────────────────────────── */

/** Uppercase mono label. Used for anything measured rather than written. */
export function Eyebrow({ className = '', children }) {
  return (
    <span className={`font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted ${className}`}>
      {children}
    </span>
  );
}

export function SectionTitle({ className = '', children }) {
  return (
    <h2 className={`text-xl font-semibold tracking-tight text-ink ${className}`}>{children}</h2>
  );
}

/* ── buttons ──────────────────────────────────────────────────────────── */

const BUTTON_VARIANTS = {
  // The brand gradient is load-bearing: exactly one action per view gets it.
  primary:
    'bg-brand-gradient text-white shadow-glow-soft hover:brightness-110 disabled:brightness-75',
  secondary:
    'glass-surface text-ink hover:border-brand-violet/40 hover:shadow-glow',
  ghost: 'text-ink-muted hover:text-ink',
};

const BUTTON_SIZES = {
  sm: 'px-3.5 py-2 text-[12.5px]',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-6 py-3 text-[15px]',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  as: As = 'button',
  className = '',
  children,
  ...rest
}) {
  return (
    <As
      className={[
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium',
        'transition duration-200 disabled:cursor-not-allowed disabled:opacity-50',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </As>
  );
}

/* ── status ───────────────────────────────────────────────────────────── */

const STATUS_TONES = {
  processing: { dot: 'bg-state-processing', text: 'text-state-processing', ring: 'bg-state-processing/60' },
  success: { dot: 'bg-state-success', text: 'text-state-success', ring: 'bg-state-success/60' },
  error: { dot: 'bg-state-error', text: 'text-state-error', ring: 'bg-state-error/60' },
  idle: { dot: 'bg-ink-muted', text: 'text-ink-muted', ring: 'bg-ink-muted/50' },
};

/**
 * A dot that breathes, with an expanding halo behind it.
 *
 * `live` is what separates "this is being measured right now" from "this was
 * true when the page loaded" — a static dot on stale data is a small lie.
 */
export function StatusDot({ tone = 'success', live = true, className = '' }) {
  const t = STATUS_TONES[tone] || STATUS_TONES.idle;
  return (
    <span className={`relative inline-flex h-2 w-2 shrink-0 ${className}`}>
      {live && (
        <span className={`absolute inset-0 rounded-full ${t.ring} animate-halo`} aria-hidden="true" />
      )}
      <span className={`relative h-2 w-2 rounded-full ${t.dot} ${live ? 'animate-breathe' : ''}`} />
    </span>
  );
}

export function StatusPill({ tone = 'idle', live = false, className = '', children }) {
  const t = STATUS_TONES[tone] || STATUS_TONES.idle;
  return (
    <span
      className={[
        'inline-flex items-center gap-2 rounded-full border border-hairline bg-glass/60 px-3 py-1.5',
        'font-mono text-[11px] uppercase tracking-[0.1em] backdrop-blur-xl',
        t.text,
        className,
      ].join(' ')}
    >
      <StatusDot tone={tone} live={live} />
      {children}
    </span>
  );
}

/** The "Coming Soon" marker — gradient-filled, so it reads as a promise. */
export function GradientBadge({ className = '', children }) {
  return (
    <span
      className={[
        'inline-flex items-center gap-2 rounded-full bg-brand-gradient px-4 py-1.5',
        'font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-white',
        'shadow-glow-soft',
        className,
      ].join(' ')}
    >
      {children}
    </span>
  );
}

/* ── progress ─────────────────────────────────────────────────────────── */

/**
 * The waveform progress tracker.
 *
 * Bars fill left to right with progress and animate only while the job is
 * actually running, so a stalled job looks stalled instead of busy.
 */
export function Waveform({ progress = 0, active = false, tone = 'processing', bars = 48, className = '' }) {
  const t = STATUS_TONES[tone] || STATUS_TONES.processing;
  const filledUpTo = Math.round(progress * bars);

  return (
    <div className={`flex h-12 items-center gap-[3px] ${className}`} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const filled = i < filledUpTo;
        // A fixed, repeatable silhouette — random heights would reshuffle on
        // every render and read as noise rather than a waveform.
        const h = 24 + Math.round(Math.sin(i * 0.7) * 16 + Math.sin(i * 0.31) * 10);
        return (
          <span
            key={i}
            className={[
              'flex-1 rounded-full origin-center transition-colors duration-500',
              filled ? t.dot : 'bg-hairline',
              filled && active ? 'animate-bar' : '',
            ].join(' ')}
            style={{
              height: `${Math.max(12, Math.min(46, h))}%`,
              animationDelay: `${(i % 12) * 90}ms`,
            }}
          />
        );
      })}
    </div>
  );
}

/* ── form ─────────────────────────────────────────────────────────────── */

export function TextInput({ className = '', ...rest }) {
  return (
    <input
      className={[
        'w-full rounded-xl border border-hairline bg-obsidian/60 px-4 py-3 text-sm',
        'text-ink placeholder:text-ink-muted/70',
        'transition duration-200 focus:border-brand-violet/60 focus:shadow-glow-soft',
        className,
      ].join(' ')}
      {...rest}
    />
  );
}

/** A selectable card — the language picker and the voice picker share it. */
export function SelectCard({ selected = false, className = '', children, ...rest }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={[
        'rounded-xl border px-3 py-3 text-center text-[13px] transition duration-200',
        selected
          ? 'border-brand-violet/70 bg-brand-sheen text-ink shadow-glow-soft'
          : 'border-hairline bg-glass/40 text-ink-muted hover:border-brand-violet/40 hover:text-ink',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}
