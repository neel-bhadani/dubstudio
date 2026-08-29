import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import { AppShell } from '../components/layout/AppShell';
import StageInspector from '../components/pipeline/StageInspector';
import { useIsMobile } from '../hooks/useMediaQuery';
import { jobService } from '../services/jobService';
import { API_BASE } from '../constants/api';


const formatDuration = (s) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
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

const JobDetailPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const isMobile = useIsMobile();
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    setLoading(true);
    jobService.getJob(id)
      .then((ep) => setJob(ep))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!job || (job.status !== 'processing')) return;
    const interval = setInterval(() => {
      jobService.getJob(id).then((ep) => setJob(ep));
    }, 5000);
    return () => clearInterval(interval);
  }, [id, job?.status]);

  const handleCancel = async () => {
    setConfirmCancel(false);
    setActionLoading('cancel');
    try {
      await jobService.updateJob(id, { status: 'cancelled' });
      setJob((prev) => ({ ...prev, status: 'cancelled' }));
      showToast('Job cancelled.', 'success');
    } catch {
      showToast('Failed to cancel job.', 'error');
    }
    setActionLoading('');
  };

  const handleDelete = async () => {
    setConfirmDelete(false);
    setActionLoading('delete');
    try {
      await jobService.deleteJob(id);
      showToast('Job deleted successfully.', 'success');
      navigate('/jobs');
    } catch {
      showToast('Failed to delete job.', 'error');
      setActionLoading('');
    }
  };

  const handleRerun = async () => {
    setActionLoading('rerun');
    try {
      const updated = await jobService.rerunJob(id);
      setJob(updated);
      showToast('Job restarted successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to restart job.', 'error');
    }
    setActionLoading('');
  };

  if (loading) {
    return (
      <AppShell onLogout={onLogout}>
        <div style={{ maxWidth: 1080, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', padding: isMobile ? '50px 16px' : '80px 0', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: '0.06em' }}>
            Loading job...
          </div>
        </div>
      </AppShell>
    );
  }

  if (error || !job) {
    return (
      <AppShell onLogout={onLogout}>
        <div style={{ maxWidth: 1080, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', padding: isMobile ? '50px 16px' : '80px 0' }}>
            <div style={{ color: colors.text, fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 500, marginBottom: 6 }}>
              Job not found
            </div>
            <div style={{ color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif", fontSize: 12.5, marginBottom: 20 }}>
              {error || 'This job may have been deleted.'}
            </div>
            <button
              onClick={() => navigate('/jobs')}
              style={{
                padding: '10px 18px', borderRadius: 6, border: `1px solid ${colors.divider}`,
                background: 'transparent', color: colors.textDim, cursor: 'pointer',
                fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
              }}
            >
              Back to Jobs
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const title = job.title || 'Untitled';
  const dur = job.durationSeconds || job.duration || 0;
  const status = job.status || 'queued';
  const lang = job.language || job.targetLanguage || job.lang || '—';
  const sourceLang = job.sourceLanguage || 'English';
  const voice = job.voice || job.voiceProfile || 'Auto-match';
  const lipSync = job.lipSync !== undefined ? (job.lipSync ? 'Enabled' : 'Disabled') : 'Enabled';
  const bgScore = job.backgroundScore || 'Preserved';
  const createdAt = job.createdAt;
  const isProcessing = status === 'processing';
  const isCompleted = status === 'complete' || status === 'completed';
  const isFailed = status === 'failed';

  const logs = buildTimeline(job);

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 1080, margin: '0 auto', padding: isMobile ? '0 16px' : '0' }}>
        {/* Breadcrumbs */}
        <div style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5 }}>
          <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', color: colors.textDim, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', gap: 4, fontFamily: 'inherit', fontSize: 'inherit' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
            Back
          </button>
          <span style={{ color: colors.textFaint }}>/</span>
          <span style={{ color: colors.text }}>{title}</span>
        </div>

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 18 : 22, margin: '0 0 6px', color: colors.text }}>
              {title}
            </h1>
            <div style={{ color: colors.textDim, fontSize: 12.5, display: 'flex', gap: 14, flexWrap: 'wrap', fontFamily: "'Space Grotesk', sans-serif" }}>
              <span>Target: {lang}</span>
              {dur > 0 && <span>Duration: {formatDuration(dur)}</span>}
              <span>Queued {formatTimeAgo(createdAt)}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
            {isProcessing && (
              <button
                onClick={() => setConfirmCancel(true)}
                disabled={actionLoading === 'cancel'}
                style={{
                  background: 'transparent', border: `1px solid ${colors.divider}`,
                  color: colors.textDim, padding: '10px 16px', borderRadius: 6,
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 12, cursor: 'pointer',
                  opacity: actionLoading === 'cancel' ? 0.5 : 1,
                }}
              >
                {actionLoading === 'cancel' ? 'Cancelling...' : 'Cancel job'}
              </button>
            )}
            <button
              onClick={() => setConfirmDelete(true)}
              disabled={!!actionLoading}
              style={{
                background: 'transparent', border: `1px solid ${colors.error}`,
                color: colors.error, padding: '10px 16px', borderRadius: 6,
                fontFamily: "'JetBrains Mono', monospace", fontSize: 12, cursor: 'pointer',
                opacity: actionLoading ? 0.5 : 1,
              }}
            >
              {actionLoading === 'delete' ? 'Deleting...' : 'Delete'}
            </button>
            {(isCompleted || isFailed) && (
              <button
                onClick={handleRerun}
                disabled={!!actionLoading}
                style={{
                  background: 'transparent', border: `1px solid ${colors.accent}`,
                  color: colors.accent, padding: '10px 16px', borderRadius: 6,
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 12, cursor: 'pointer',
                  opacity: actionLoading ? 0.5 : 1,
                }}
              >
                {actionLoading === 'rerun' ? 'Restarting...' : 'Restart'}
              </button>
            )}
            {isCompleted && (
              <button
                onClick={() => navigate(`/watch/${id}`)}
                style={{
                  background: colors.warm, color: '#06070A', border: 'none',
                  padding: '10px 18px', borderRadius: 6,
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                  letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Watch ▶
              </button>
            )}
            <button
              disabled={isProcessing || isFailed}
              onClick={() => {
                const token = localStorage.getItem('token');
                const url = `${API_BASE}/jobs/${id}/file?token=${encodeURIComponent(token || '')}`;
                const a = document.createElement('a');
                a.href = url;
                a.download = `${title || 'dub'}.mp4`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
              }}
              style={{
                background: isCompleted ? colors.accent : colors.accent,
                color: '#06070A', border: 'none', padding: '10px 18px', borderRadius: 6,
                fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 500,
                cursor: isProcessing || isFailed ? 'not-allowed' : 'pointer',
                opacity: isProcessing || isFailed ? 0.5 : 1,
              }}
            >
              {isProcessing ? 'Download (processing)' : isFailed ? 'Download (failed)' : 'Download'}
            </button>
          </div>
        </div>

        {/* Two-column layout */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.3fr 1fr', gap: isMobile ? 16 : 20 }}>
          {/* Left column */}
          <div>
            {/* Preview card */}
            <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 16 : 24, marginBottom: 20 }}>
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 13 : 14.5, margin: '0 0 16px', color: colors.text }}>Preview</h3>
              <div
                onClick={() => isCompleted && navigate(`/watch/${id}`)}
                style={{ aspectRatio: '16/9', background: colors.elevated, border: `1px solid ${colors.divider}`, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: isCompleted ? colors.accent : colors.textDim, fontSize: 24, marginBottom: 14, cursor: isCompleted ? 'pointer' : 'default', transition: 'background 0.2s' }}
              >
                {isCompleted ? '▶ Watch' : '▶'}
              </div>
              {[
                ['Source language', sourceLang],
                ['Target language', lang],
                ['Voice', voice],
                ['Lip-sync', lipSync],
                ['Background score & fx', bgScore],
              ].map(([label, value], i, arr) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '9px 0', borderBottom: i < arr.length - 1 ? `1px solid ${colors.divider}` : 'none', color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>
                  <span>{label}</span>
                  <b style={{ color: colors.text, fontWeight: 500 }}>{value}</b>
                </div>
              ))}
            </div>

            {/* Frame & Audio Analysis card */}
            <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 16 : 24, marginBottom: 20 }}>
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 13 : 14.5, margin: '0 0 16px', color: colors.text }}>Frame & Audio Analysis</h3>
              {(() => {
                const frame = job.frameAnalysis;
                const audio = job.audioSeparation;
                const speech = job.speechAnalysis;
                const isPending = !frame && !audio && !speech && isProcessing;

                if (isPending) {
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
                      <span style={{ width: 14, height: 14, border: `2px solid ${colors.borderStrong}`, borderTopColor: colors.warm, borderRadius: '50%', animation: 'spin 1s linear infinite', display: 'inline-block' }} />
                      Analyzing…
                    </div>
                  );
                }

                const rows = [];

                if (frame) {
                  if (frame.error) {
                    rows.push(
                      <div key="frame-err" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.error }}>
                        <span style={{ fontSize: 10 }}>●</span> Frame analysis unavailable
                      </div>
                    );
                  } else {
                    const labelCounts = {};
                    if (frame.frames) {
                      frame.frames.forEach((f) => {
                        if (f.objects) {
                          f.objects.forEach((obj) => {
                            const label = obj.label || obj.class || 'object';
                            labelCounts[label] = (labelCounts[label] || 0) + 1;
                          });
                        }
                      });
                    }
                    const labelSummary = Object.entries(labelCounts)
                      .sort((a, b) => b[1] - a[1])
                      .map(([label, count]) => `${label} ×${count}`)
                      .join(', ') || 'No objects detected';

                    const motions = [];
                    if (frame.frames) {
                      frame.frames.forEach((f) => {
                        if (f.camera_motion) motions.push(f.camera_motion);
                      });
                    }
                    const motionCounts = {};
                    motions.forEach((m) => { motionCounts[m] = (motionCounts[m] || 0) + 1; });
                    const dominantMotion = Object.entries(motionCounts).sort((a, b) => b[1] - a[1])[0];

                    rows.push(
                      <div key="frame-ok" style={{ padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                        <div><b style={{ color: colors.text, fontWeight: 500 }}>Objects:</b> {labelSummary}</div>
                        {dominantMotion && <div style={{ marginTop: 4 }}><b style={{ color: colors.text, fontWeight: 500 }}>Camera:</b> {dominantMotion[0]}</div>}
                      </div>
                    );
                  }
                } else if (isProcessing) {
                  rows.push(
                    <div key="frame-wait" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                      <span style={{ width: 14, height: 14, border: `2px solid ${colors.borderStrong}`, borderTopColor: colors.warm, borderRadius: '50%', animation: 'spin 1s linear infinite', display: 'inline-block' }} />
                      Frame analysis pending…
                    </div>
                  );
                }

                if (audio) {
                  if (audio.error) {
                    rows.push(
                      <div key="audio-err" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.error }}>
                        <span style={{ fontSize: 10 }}>●</span> Audio separation unavailable
                      </div>
                    );
                  } else {
                    rows.push(
                      <div key="audio-ok" style={{ padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                        <div>Vocals isolated ✓</div>
                        <div>Background isolated ✓</div>
                      </div>
                    );
                  }
                } else if (isProcessing) {
                  rows.push(
                    <div key="audio-wait" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                      <span style={{ width: 14, height: 14, border: `2px solid ${colors.borderStrong}`, borderTopColor: colors.warm, borderRadius: '50%', animation: 'spin 1s linear infinite', display: 'inline-block' }} />
                      Audio separation pending…
                    </div>
                  );
                }

                if (speech) {
                  if (speech.error) {
                    rows.push(
                      <div key="speech-err" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.error }}>
                        <span style={{ fontSize: 10 }}>●</span> Speech analysis unavailable
                      </div>
                    );
                  } else if (speech.segments && speech.segments.length === 0) {
                    rows.push(
                      <div key="speech-empty" style={{ padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                        No speech detected in this video
                      </div>
                    );
                  } else if (speech.segments && speech.segments.length > 0) {
                    const speakerColors = {};
                    const palette = [colors.warm, colors.accent, '#7DDDBE', '#E8A44A', '#B085F5'];
                    let colorIdx = 0;
                    const getSpeakerColor = (speaker) => {
                      if (!speakerColors[speaker]) {
                        speakerColors[speaker] = palette[colorIdx % palette.length];
                        colorIdx++;
                      }
                      return speakerColors[speaker];
                    };

                    rows.push(
                      <div key="speech-ok" style={{ padding: '7px 0' }}>
                        <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim, marginBottom: 6 }}>
                          {speech.segments.length} segment{speech.segments.length !== 1 ? 's' : ''} · {Object.keys(speakerColors).length || [...new Set(speech.segments.map(s => s.speaker))].length} speaker{([...new Set(speech.segments.map(s => s.speaker))].length) !== 1 ? 's' : ''}
                        </div>
                        {speech.segments.map((seg, i) => (
                          <div key={i} style={{ display: 'flex', gap: 8, padding: '5px 0', borderBottom: i < speech.segments.length - 1 ? `1px solid ${colors.divider}` : 'none', fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, alignItems: 'flex-start' }}>
                            <span style={{ color: getSpeakerColor(seg.speaker || 'Speaker'), fontWeight: 500, whiteSpace: 'nowrap', minWidth: 70 }}>
                              {seg.speaker || 'Speaker'}
                            </span>
                            <span style={{ color: colors.textFaint, whiteSpace: 'nowrap', minWidth: 90 }}>
                              {seg.start != null ? formatDuration(seg.start) : '—'}–{seg.end != null ? formatDuration(seg.end) : '—'}
                            </span>
                            <span style={{ color: colors.textDim, wordBreak: 'break-word' }}>
                              {seg.text || seg.transcript || ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  }
                } else if (isProcessing) {
                  rows.push(
                    <div key="speech-wait" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                      <span style={{ width: 14, height: 14, border: `2px solid ${colors.borderStrong}`, borderTopColor: colors.warm, borderRadius: '50%', animation: 'spin 1s linear infinite', display: 'inline-block' }} />
                      Speech analysis pending…
                    </div>
                  );
                }

                return rows.length > 0 ? rows : (
                  <div style={{ padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                    No analysis data
                  </div>
                );
              })()}
            </div>

            {/* Character Analysis card */}
            <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 16 : 24, marginBottom: 20 }}>
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 13 : 14.5, margin: '0 0 16px', color: colors.text }}>Character Analysis</h3>
              {(() => {
                const chars = job.characterAnalysis;
                const isPending = !chars && isProcessing;

                if (isPending) {
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
                      <span style={{ width: 14, height: 14, border: `2px solid ${colors.borderStrong}`, borderTopColor: colors.warm, borderRadius: '50%', animation: 'spin 1s linear infinite', display: 'inline-block' }} />
                      Detecting characters…
                    </div>
                  );
                }

                if (!chars) {
                  return (
                    <div style={{ padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                      No character data
                    </div>
                  );
                }

                if (chars.error) {
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.error }}>
                      <span style={{ fontSize: 10 }}>●</span> Character detection unavailable
                    </div>
                  );
                }

                const detected = chars.characters_detected || chars.characters_detected === 0 ? chars.characters_detected : (chars.characters ? chars.characters.length : 0);
                const characters = chars.characters || [];

                return (
                  <div style={{ padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                    <div style={{ marginBottom: 6 }}><b style={{ color: colors.text, fontWeight: 500 }}>Characters detected:</b> {detected}</div>
                    {characters.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {characters.map((ch, i) => (
                          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 4, border: `1px solid ${colors.divider}`, background: colors.elevated, fontSize: 11, color: colors.textDim }}>
                            <span style={{ color: colors.warm, fontWeight: 500 }}>{ch.character_id || ch.id || `#${i + 1}`}</span>
                            {ch.first_seen != null && ch.last_seen != null && (
                              <span style={{ color: colors.textFaint }}>{formatDuration(ch.first_seen)}–{formatDuration(ch.last_seen)}</span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Voice Cloning card */}
            <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 16 : 24, marginBottom: 20 }}>
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 13 : 14.5, margin: '0 0 16px', color: colors.text }}>Voice Cloning</h3>
              {(() => {
                const vc = job.voiceCloning;
                const isPending = !vc && isProcessing;

                if (isPending) {
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
                      <span style={{ width: 14, height: 14, border: `2px solid ${colors.borderStrong}`, borderTopColor: colors.warm, borderRadius: '50%', animation: 'spin 1s linear infinite', display: 'inline-block' }} />
                      Cloning voice…
                    </div>
                  );
                }

                if (!vc) {
                  return (
                    <div style={{ padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                      No voice cloning data
                    </div>
                  );
                }

                if (vc.error) {
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.error }}>
                      <span style={{ fontSize: 10 }}>●</span> Voice cloning failed
                    </div>
                  );
                }

                if (vc.skipped) {
                  const langCode = vc.reason ? vc.reason.split(':').pop() : 'this language';
                  return (
                    <div style={{ padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim, background: colors.elevated, borderRadius: 4, padding: '10px 12px', border: `1px solid ${colors.divider}` }}>
                      Voice cloning not available for {langCode} yet
                    </div>
                  );
                }

                if (vc.output_path) {
                  const apiUrl = import.meta.env.VITE_API_URL || '';
                  const voiceUrl = `${apiUrl}/api/jobs/${id}/voice`;
                  return (
                    <div style={{ padding: '7px 0' }}>
                      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim, marginBottom: 8 }}>
                        <b style={{ color: colors.text, fontWeight: 500 }}>Language:</b> {vc.language}
                      </div>
                      <audio controls style={{ width: '100%', height: 32 }}>
                        <source src={voiceUrl} type="audio/wav" />
                        Your browser does not support the audio element.
                      </audio>
                    </div>
                  );
                }

                return (
                  <div style={{ padding: '7px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim }}>
                    No voice cloning data
                  </div>
                );
              })()}
            </div>

            {/* Logs card */}
            <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 16 : 24 }}>
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 13 : 14.5, margin: '0 0 16px', color: colors.text }}>Logs</h3>
              <div style={{ background: '#000', border: `1px solid ${colors.divider}`, borderRadius: 6, padding: '14px 16px', fontSize: 11.5, color: '#7DDDBE', maxHeight: 220, overflowY: 'auto', lineHeight: 1.7, fontFamily: "'JetBrains Mono', monospace" }}>
                {logs.map((log, i) => (
                  <div key={i}>
                    <span style={{ color: colors.textDim, marginRight: 8 }}>{log.time}</span>
                    <span style={{ color: log.error ? colors.error : undefined }}>{log.message}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right column — the five stages, and what each one produced */}
          <StageInspector job={job} />
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete job"
        message="Are you sure you want to delete this job? This action cannot be undone."
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
      <ConfirmDialog
        open={confirmCancel}
        title="Cancel job"
        message="Are you sure you want to cancel this job?"
        confirmLabel="Cancel job"
        danger
        onConfirm={handleCancel}
        onCancel={() => setConfirmCancel(false)}
      />
    </AppShell>
  );
};

// The activity list, built from the checkpoints the worker actually wrote.
//
// This replaces a generator that invented its entries — fixed timings, "214
// lines, 2 speakers", "3 stems extracted", a clock started at now-minus-30
// minutes — for a seven-stage pipeline that no longer exists. Since the API
// never sends `job.logs`, every user saw fabricated activity presented as a
// real log. Everything below comes from the job document or is not shown.
const TIMELINE_STAGES = [
  ['separate', 'Separate'],
  ['transcribe', 'Transcribe'],
  ['translate', 'Translate'],
  ['synthesize', 'Synthesize'],
  ['composite', 'Composite'],
];

function buildTimeline(job) {
  const at = (d) => (d ? new Date(d).toTimeString().slice(0, 8) : '--:--:--');
  const entries = [];

  if (job.createdAt) entries.push({ time: at(job.createdAt), message: 'Queued' });

  for (const [key, label] of TIMELINE_STAGES) {
    const s = job.stages?.[key];
    if (!s) continue;
    if (s.status === 'complete') {
      const took = s.seconds != null ? ` — ${s.seconds.toFixed(1)}s` : '';
      entries.push({ time: at(s.completedAt), message: `${label} complete${took}` });
    } else if (s.status === 'failed') {
      entries.push({ time: at(s.completedAt), message: `${label} failed`, error: true });
    }
  }

  const running = job.status === 'running' || job.status === 'processing';
  if (running && job.stage) {
    const label = TIMELINE_STAGES.find(([k]) => k === job.stage)?.[1] || job.stage;
    entries.push({ time: at(job.updatedAt), message: `${label} running…` });
  }

  if (job.status === 'failed' && job.errorMessage) {
    entries.push({ time: at(job.updatedAt), message: job.errorMessage, error: true });
  }
  if (job.status === 'complete' && job.finishedAt) {
    entries.push({ time: at(job.finishedAt), message: 'Dub ready' });
  }

  if (!entries.length) entries.push({ time: at(job.createdAt), message: 'Waiting to start…' });
  return entries;
}

export default JobDetailPage;
