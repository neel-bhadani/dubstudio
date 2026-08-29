import './kit.css';
import { jobStates } from '../../styles/theme';

/* Thin components over kit.css. They exist so a status chip or a page header
 * is spelled the same way on every screen. */

export function PageHead({ title, sub, children }) {
  return (
    <header className="page-head">
      <div className="page-head__text">
        <h1>{title}</h1>
        {sub && <p className="page-head__sub">{sub}</p>}
      </div>
      {children && <div className="page-head__actions">{children}</div>}
    </header>
  );
}

export function Button({ variant = 'secondary', size, as: As = 'button', className = '', ...rest }) {
  const cls = [
    'btn',
    `btn--${variant}`,
    size === 'lg' ? 'btn--lg' : '',
    className,
  ].filter(Boolean).join(' ');
  return <As className={cls} {...rest} />;
}

export function Card({ interactive, flush, className = '', ...rest }) {
  const cls = [
    'card',
    interactive ? 'card--interactive' : '',
    flush ? 'card--flush' : '',
    className,
  ].filter(Boolean).join(' ');
  return <div className={cls} {...rest} />;
}

/** Renders a job's state. Unknown values fall back to `queued` rather than
 *  rendering an unstyled chip. */
export function StatusChip({ status }) {
  const state = jobStates[status] ? status : 'queued';
  return <span className={`chip chip--${state}`}>{jobStates[state].label}</span>;
}

export function Stat({ label, value, delta }) {
  return (
    <div className="stat">
      <span className="label">{label}</span>
      <span className="stat__value">{value}</span>
      {delta && <span className="stat__delta">{delta}</span>}
    </div>
  );
}

export function Progress({ value = 0, label }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || 'Progress'}
    >
      <div className="track">
        <div className="track__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Field({ label, hint, error, htmlFor, children }) {
  return (
    <div className="field">
      {label && <label className="label" htmlFor={htmlFor}>{label}</label>}
      {children}
      {error ? <span className="error-text">{error}</span>
        : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Empty({ title, body, children }) {
  return (
    <div className="empty">
      <p className="empty__title">{title}</p>
      {body && <p className="empty__body">{body}</p>}
      {children}
    </div>
  );
}

export function Skeleton({ height = 16, width = '100%', style }) {
  return <div className="skeleton" style={{ height, width, ...style }} />;
}
