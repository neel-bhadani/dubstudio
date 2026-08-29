import { useCallback, useEffect, useState } from 'react';
import { jobService } from '../../services/jobService';
import './StageInspector.css';

/**
 * The five pipeline stages, with what each one actually produced.
 *
 * The point is that a stage is not a progress bar segment — it is a step that
 * left a file behind. Opening a stage plays or prints that file, so "what did
 * translation do to line three" is answerable from the UI instead of only from
 * the job directory.
 *
 * This replaces a display driven by a seven-entry STAGE_LABELS list that still
 * named voice matching and lip-sync, and compared a numeric index against
 * `job.stage`, which the API sends as a name. Every comparison was false, so
 * no stage ever rendered as done.
 */

const STAGES = [
  {
    key: 'separate',
    name: 'Separate',
    tool: 'Demucs · htdemucs',
    blurb: 'Splits the vocal away from the music and effects, so only speech is replaced.',
    artifacts: [
      { name: 'vocals', label: 'Isolated vocal', kind: 'audio' },
      { name: 'background', label: 'Music & effects', kind: 'audio' },
    ],
  },
  {
    key: 'transcribe',
    name: 'Transcribe',
    tool: 'faster-whisper · small, int8',
    blurb: 'Timestamped text, attributed to a speaker where diarization runs.',
    artifacts: [{ name: 'transcript', label: 'Transcript', kind: 'transcript' }],
  },
  {
    key: 'translate',
    name: 'Translate',
    tool: 'NLLB-200 · distilled 600M',
    blurb: 'Each line translated and given the time budget it has to land in.',
    artifacts: [{ name: 'translation', label: 'Line by line', kind: 'translation' }],
  },
  {
    key: 'synthesize',
    name: 'Synthesize',
    tool: 'Piper',
    blurb: 'Spoken in the target language, then stretched to fit the original timing.',
    artifacts: [{ name: 'dubbed-vocals', label: 'Dubbed vocal', kind: 'audio' }],
  },
  {
    key: 'composite',
    name: 'Composite',
    tool: 'FFmpeg',
    blurb: 'Dub laid back under the untouched bed, then remuxed with the original video.',
    artifacts: [
      { name: 'mixed', label: 'Mixed audio', kind: 'audio' },
      { name: 'output', label: 'Finished dub', kind: 'video' },
    ],
  },
];

const TERMINAL = new Set(['complete', 'failed', 'cancelled']);

/** A stage's state, read from the checkpoint the worker writes rather than
 *  inferred from an index — which is what makes resume legible here. */
function statusOf(job, key) {
  const checkpoint = job?.stages?.[key];
  if (checkpoint?.status === 'complete') return 'complete';
  if (checkpoint?.status === 'failed') return 'failed';
  if (job?.stage === key && job?.status === 'failed') return 'failed';
  if (job?.stage === key && !TERMINAL.has(job?.status)) return 'running';
  return 'pending';
}

const LABEL = {
  complete: 'Complete',
  failed: 'Failed',
  running: 'Running',
  pending: 'Pending',
};

function secs(n) {
  if (!n && n !== 0) return null;
  if (n < 60) return `${n.toFixed(1)}s`;
  const m = Math.floor(n / 60);
  return `${m}m ${Math.round(n % 60)}s`;
}

function clock(t) {
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

/** Transcript and translation are both segment lists, so one table renders
 *  either — the translation simply carries a second line per row. */
function SegmentTable({ data, bilingual }) {
  const segments = data?.segments || [];
  if (!segments.length) return <p className="si__empty">No segments in this file.</p>;

  return (
    <div className="si__table-scroll">
      <table className="si__table">
        <thead>
          <tr>
            <th>Time</th>
            {segments.some((s) => s.speaker) && <th>Speaker</th>}
            <th>{bilingual ? 'Original → translated' : 'Text'}</th>
            {bilingual && <th className="si__num">Slot</th>}
          </tr>
        </thead>
        <tbody>
          {segments.map((s) => (
            <tr key={s.id ?? `${s.start}-${s.end}`}>
              <td className="si__num si__dim">{clock(s.start)}</td>
              {segments.some((x) => x.speaker) && <td className="si__dim">{s.speaker || '—'}</td>}
              <td>
                <span className="si__source">{s.text}</span>
                {bilingual && s.translated && (
                  <span className="si__target">{s.translated}</span>
                )}
              </td>
              {bilingual && (
                <td className="si__num si__dim">
                  {/* The budget the line had to fit; stage 4 stretches toward it. */}
                  {s.slot ? `${s.slot.toFixed(2)}s` : '—'}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Artifact({ jobId, artifact }) {
  const { name, label, kind } = artifact;
  const [json, setJson] = useState(undefined);
  const [error, setError] = useState(null);

  const isJson = kind === 'transcript' || kind === 'translation';

  useEffect(() => {
    if (!isJson) return undefined;
    let live = true;
    jobService
      .getArtifact(jobId, name)
      .then((d) => live && setJson(d))
      .catch(() => live && setError('Could not load this file.'));
    return () => {
      live = false;
    };
  }, [jobId, name, isJson]);

  const url = jobService.artifactUrl(jobId, name);

  return (
    <div className="si__artifact">
      <div className="si__artifact-head">
        <span className="si__artifact-label">{label}</span>
        <a className="si__download" href={url} download>
          Download
        </a>
      </div>

      {kind === 'audio' && <audio className="si__media" src={url} controls preload="none" />}

      {kind === 'video' && (
        <video className="si__media si__video" src={url} controls preload="metadata" />
      )}

      {isJson && error && <p className="si__empty">{error}</p>}
      {isJson && json === undefined && !error && <p className="si__empty">Loading…</p>}
      {isJson && json === null && <p className="si__empty">Not produced yet.</p>}
      {isJson && json && <SegmentTable data={json} bilingual={kind === 'translation'} />}
    </div>
  );
}

function Stage({ job, stage, open, onToggle }) {
  const status = statusOf(job, stage.key);
  const checkpoint = job?.stages?.[stage.key];
  const duration = secs(checkpoint?.seconds);
  // Nothing to open until the stage has actually written something.
  const inspectable = status === 'complete';

  return (
    <li className={`si__stage si__stage--${status}`}>
      <button
        type="button"
        className="si__head"
        onClick={() => inspectable && onToggle(stage.key)}
        aria-expanded={open}
        disabled={!inspectable}
      >
        <span className="si__marker" aria-hidden="true" />
        <span className="si__headings">
          <span className="si__name">
            {stage.name}
            <span className="si__tool">{stage.tool}</span>
          </span>
          <span className="si__blurb">{stage.blurb}</span>
          {status === 'failed' && job?.errorMessage && (
            <span className="si__error">{job.errorMessage}</span>
          )}
        </span>
        <span className="si__meta">
          <span className={`si__chip si__chip--${status}`}>{LABEL[status]}</span>
          {duration && <span className="si__secs">{duration}</span>}
          {inspectable && (
            <span className="si__caret" aria-hidden="true">
              {open ? '−' : '+'}
            </span>
          )}
        </span>
      </button>

      {open && inspectable && (
        <div className="si__body">
          {stage.artifacts.map((a) => (
            <Artifact key={a.name} jobId={job._id} artifact={a} />
          ))}
        </div>
      )}
    </li>
  );
}

export default function StageInspector({ job }) {
  // Open the stage that is running, so a live job shows its current work
  // without a click. Once the job finishes, nothing is forced open.
  const [open, setOpen] = useState(null);

  const toggle = useCallback((key) => {
    setOpen((cur) => (cur === key ? null : key));
  }, []);

  const done = STAGES.filter((s) => statusOf(job, s.key) === 'complete').length;
  const pct = Math.round((job?.progress ?? done / STAGES.length) * 100);

  return (
    <section className="si">
      <header className="si__top">
        <h3 className="si__title">Pipeline</h3>
        <span className="si__count">
          {done} of {STAGES.length} stages · {pct}%
        </span>
      </header>

      <div
        className="si__bar"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span style={{ width: `${pct}%` }} />
      </div>

      <ol className="si__stages">
        {STAGES.map((stage) => (
          <Stage
            key={stage.key}
            job={job}
            stage={stage}
            open={open === stage.key}
            onToggle={toggle}
          />
        ))}
      </ol>
    </section>
  );
}
