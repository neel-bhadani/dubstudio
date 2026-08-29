import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { AppShell } from '../components/layout/AppShell';
import { jobService } from '../services/jobService';
import { useIsMobile } from '../hooks/useMediaQuery';

const formatDuration = (s) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};

const STAGE_LABELS = ['Separation', 'Transcription', 'Translation', 'Voice match', 'Synthesis', 'Lip-sync', 'Mux'];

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

const DashboardPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');

  const fetchJobs = useCallback(() => {
    jobService.listJobs()
      .then((data) => setJobs(data))
      .catch(() => setJobs([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchJobs(); }, [fetchJobs]);

  const completedCount = jobs.filter((ep) => ep.status === 'complete' || ep.status === 'completed').length;
  const processingCount = jobs.filter((ep) => ep.status === 'processing').length;
  const failedCount = jobs.filter((ep) => ep.status === 'failed').length;
  const successRate = jobs.length > 0 ? Math.round((completedCount / jobs.length) * 100) : 0;

  const filteredJobs = jobs.filter((job) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch = !searchQuery ||
      (job.title || '').toLowerCase().includes(q) ||
      (job.showName || '').toLowerCase().includes(q);
    const matchesFilter = activeFilter === 'all' || job.status === activeFilter;
    return matchesSearch && matchesFilter;
  });

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        {/* Topline */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'flex-start', flexDirection: isMobile ? 'column' : 'row', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>
              Dashboard
            </h1>
            <p style={{ color: colors.textDim, fontSize: isMobile ? 12 : 13, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>
              Pipeline activity across all dubbing jobs.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexDirection: isMobile ? 'column' : 'row' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 6, padding: '9px 12px', width: isMobile ? '100%' : 260 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colors.textDim} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search jobs..."
                style={{ background: 'transparent', border: 'none', outline: 'none', color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, flex: 1 }}
              />
            </div>
            <button
              onClick={() => navigate('/upload')}
              style={{
                background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6,
                padding: isMobile ? '11px 0' : '11px 18px', width: isMobile ? '100%' : 'auto',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12.5, letterSpacing: '0.04em', textTransform: 'uppercase',
                cursor: 'pointer', fontWeight: 500,
              }}
            >
              + New dub
            </button>
          </div>
        </div>

        {/* Stat cards */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)', gap: 16, marginBottom: 32 }}>
          {[
            { label: 'Total jobs', value: jobs.length, delta: `${jobs.length} total`, deltaColor: colors.textDim },
            { label: 'Processing', value: processingCount, delta: processingCount > 0 ? `Across ${new Set(jobs.filter((ep) => ep.status === 'processing').map((ep) => ep.language || ep.targetLanguage).filter(Boolean)).size || 1} languages` : 'No active jobs', deltaColor: colors.textDim },
            { label: 'Completed', value: completedCount, delta: `${successRate}% success rate`, deltaColor: colors.accent },
            { label: 'Failed', value: failedCount, delta: failedCount > 0 ? 'Needs review' : 'None', deltaColor: failedCount > 0 ? colors.error : colors.textDim },
          ].map((stat) => (
            <div key={stat.label} style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? '14px 16px' : '18px 20px' }}>
              <div style={{ fontSize: isMobile ? 10 : 11, color: colors.textDim, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10, fontFamily: "'JetBrains Mono', monospace" }}>
                {stat.label}
              </div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 24 : 28, color: colors.text }}>
                {stat.value}
              </div>
              <div style={{ fontSize: isMobile ? 11 : 11.5, marginTop: 6, color: stat.deltaColor, fontFamily: "'Space Grotesk', sans-serif" }}>
                {stat.delta}
              </div>
            </div>
          ))}
        </div>

        {/* Jobs table panel */}
        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: isMobile ? '14px 16px' : '18px 22px', borderBottom: `1px solid ${colors.divider}`, flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 12 : 0 }}>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 14 : 15, margin: 0, color: colors.text }}>Recent jobs</h2>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                { key: 'all', label: 'All' },
                { key: 'processing', label: 'Processing' },
                { key: 'completed', label: 'Completed' },
                { key: 'failed', label: 'Failed' },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setActiveFilter(f.key)}
                  style={{
                    fontSize: isMobile ? 10 : 11, padding: '6px 12px', borderRadius: 20,
                    border: `1px solid ${activeFilter === f.key ? colors.accent : colors.divider}`,
                    background: activeFilter === f.key ? colors.accentDim : 'transparent',
                    color: activeFilter === f.key ? colors.accent : colors.textDim,
                    cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace",
                    transition: 'all 0.15s',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px 22px', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: '0.06em' }}>
              Loading jobs...
            </div>
          ) : filteredJobs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 22px' }}>
              <div style={{ color: colors.text, fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 500, marginBottom: 6 }}>
                {searchQuery || activeFilter !== 'all' ? 'No matching jobs' : 'No jobs yet'}
              </div>
              <div style={{ color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif", fontSize: 12.5 }}>
                {searchQuery || activeFilter !== 'all' ? 'Try adjusting your search or filter.' : 'Upload your first video to get started.'}
              </div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: isMobile ? 600 : undefined }}>
                <thead>
                  <tr>
                    {['Video', 'Target language', 'Pipeline stage', 'Status', 'Queued'].map((h) => (
                      <th key={h} style={{ textAlign: 'left', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, padding: isMobile ? '10px 14px' : '12px 22px', borderBottom: `1px solid ${colors.divider}`, fontWeight: 500, fontFamily: "'JetBrains Mono', monospace", whiteSpace: 'nowrap' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredJobs.map((ep, idx) => {
                    const epId = ep.id || ep._id;
                    const title = ep.title || 'Untitled';
                    const dur = ep.durationSeconds || ep.duration || 0;
                    const status = ep.status || 'queued';
                    const stage = ep.pipelineStage || ep.stage || ep.currentStage || ((status === 'complete' || status === 'completed') ? 7 : status === 'queued' ? 0 : 3);
                    const lang = ep.language || ep.targetLanguage || ep.lang || '—';
                    const isLast = idx === filteredJobs.length - 1;

                    const statusBg = (status === 'complete' || status === 'completed') ? colors.accentDim
                      : status === 'processing' ? colors.warmDim
                      : status === 'failed' ? 'rgba(255,77,77,0.12)'
                      : colors.surface;
                    const statusColor = (status === 'complete' || status === 'completed') ? colors.accent
                      : status === 'processing' ? colors.warm
                      : status === 'failed' ? colors.error
                      : colors.textDim;
                    const statusBorder = status === 'queued' ? `1px solid ${colors.divider}` : 'none';

                    return (
                      <tr
                        key={epId}
                        onClick={() => navigate(`/job/${epId}`)}
                        style={{ cursor: 'pointer', transition: 'background 0.15s' }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                      >
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: isMobile ? 12 : 13, verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 12 }}>
                            <div style={{ width: 44, height: 30, borderRadius: 4, background: colors.elevated, border: `1px solid ${colors.divider}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.textDim, fontSize: 10, flexShrink: 0 }}>
                              ▶
                            </div>
                            <div>
                              <div style={{ color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>{title}</div>
                              {dur > 0 && <div style={{ color: colors.textDim, fontSize: 11, marginTop: 2, fontFamily: "'JetBrains Mono', monospace" }}>{formatDuration(dur)}</div>}
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: isMobile ? 12 : 13, verticalAlign: 'middle' }}>
                          <span style={{ fontSize: 11, padding: '4px 9px', borderRadius: 5, background: colors.elevated, border: `1px solid ${colors.divider}`, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                            {lang}
                          </span>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: isMobile ? 12 : 13, verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            {STAGE_LABELS.map((_, i) => {
                              const segIdx = i + 1;
                              let bg = colors.borderStrong;
                              if (status === 'failed' && segIdx === stage) bg = colors.error;
                              else if (segIdx < stage || status === 'complete' || status === 'completed') bg = colors.accent;
                              else if (segIdx === stage) bg = colors.warm;
                              return <span key={i} style={{ width: 14, height: 5, borderRadius: 2, background: bg, display: 'inline-block' }} />;
                            })}
                            <span style={{ fontSize: 10.5, color: colors.textDim, marginLeft: 8, whiteSpace: 'nowrap', fontFamily: "'JetBrains Mono', monospace" }}>
                              {(status === 'complete' || status === 'completed') ? 'Delivered' : status === 'queued' ? 'Queued' : STAGE_LABELS[stage - 1] || '—'}
                            </span>
                          </div>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: isMobile ? 12 : 13, verticalAlign: 'middle' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, padding: '5px 10px', borderRadius: 20, background: statusBg, color: statusColor, border: statusBorder, fontFamily: "'JetBrains Mono', monospace" }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
                            {status.charAt(0).toUpperCase() + status.slice(1)}
                          </span>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: isMobile ? 11 : 12, verticalAlign: 'middle', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                          {formatTimeAgo(ep.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
};

export default DashboardPage;
