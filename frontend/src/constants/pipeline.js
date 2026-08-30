/**
 * The five stages the worker actually runs, in order.
 *
 * One source of truth, because the UI has already drifted from it once. Three
 * pages carried a seven-entry list naming voice matching and lip-sync — neither
 * of which exists — and compared a numeric index against `job.stage`, which the
 * API sends as a name. Every comparison was false, so the progress rail never
 * advanced and a running job's stage always rendered as "—".
 *
 * Keys match `models.Stages` in the Go API and `STAGES` in the worker.
 */
export const PIPELINE_STAGES = [
    { key: 'separate', label: 'Separation' },
    { key: 'transcribe', label: 'Transcription' },
    { key: 'translate', label: 'Translation' },
    { key: 'synthesize', label: 'Synthesis' },
    { key: 'composite', label: 'Mix & deliver' },
];

export const STAGE_COUNT = PIPELINE_STAGES.length;
export const STAGE_LABELS = PIPELINE_STAGES.map((s) => s.label);

/**
 * How many stages a job has finished.
 *
 * Counts checkpoints rather than trusting `progress`, which the worker writes
 * at the start of a stage as well as at the end.
 */
export function stagesDone(job) {
    const stages = job?.stages || {};
    return PIPELINE_STAGES.filter((s) => stages[s.key]?.status === 'complete').length;
}

/** Label for the stage a job is in, or null when it isn't in one. */
export function currentStageLabel(job) {
    return PIPELINE_STAGES.find((s) => s.key === job?.stage)?.label || null;
}

/** What the pipeline column should read for a job in any state. */
export function pipelineSummary(job, status) {
    if (status === 'complete' || status === 'completed') return 'Delivered';
    if (status === 'queued') return 'Queued';
    return currentStageLabel(job) || '—';
}

/**
 * Whether a job delivered audio or video.
 *
 * The composite stage records which branch it took; the delivered filename is
 * the fallback for jobs dubbed before it did. This is what keeps an MP3 out of
 * a page built around a picture.
 */
export function jobKind(job) {
    const recorded = job?.stages?.composite?.metrics?.kind;
    if (recorded === 'audio' || recorded === 'video') return recorded;
    const name = job?.outputPath || job?.originalFilename || '';
    return /\.(mp3|wav|m4a)$/i.test(name) ? 'audio' : 'video';
}
