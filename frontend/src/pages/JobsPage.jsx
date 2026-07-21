import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import { AppShell } from '../components/layout/AppShell';
import { jobService } from '../services/jobService';
import { useIsMobile } from '../hooks/useMediaQuery';

const STAGE_LABELS = ['Separation', 'Transcription', 'Translation', 'Voice match', 'Synthesis', 'Lip-sync', 'Mux'];

const PAGE_SIZE = 12;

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

const JobsPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [sortKey, setSortKey] = useState('newest');
  const [page, setPage] = useState(1);
  const [openMenu, setOpenMenu] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);
  const menuRef = useRef(null);
  const { showToast } = useToast();

  useEffect(() => {
    const handleClick = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setOpenMenu(null); };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const fetchJobs = useCallback(() => {
    jobService.listJobs()
      .then((data) => setJobs(data))
      .catch(() => setJobs([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchJobs(); }, [fetchJobs]);

  const handleDelete = async (id) => {
    setOpenMenu(null);
    setConfirmDelete(id);
  };

  const confirmDeleteJob = async () => {
    const id = confirmDelete;
    setConfirmDelete(null);
    try {
      await jobService.deleteJob(id);
      setJobs((prev) => prev.filter((ep) => (ep.id || ep._id) !== id));
      showToast('Job deleted successfully.', 'success');
    } catch {
      showToast('Failed to delete job.', 'error');
    }
  };

  const handleRenameStart = (ep) => {
    setRenaming(ep.id || ep._id);
    setRenameValue(ep.title || '');
    setOpenMenu(null);
  };

  const handleRerun = async (id) => {
    setOpenMenu(null);
    try {
      await jobService.rerunJob(id);
      setJobs((prev) => prev.map((ep) => ((ep.id || ep._id) === id ? { ...ep, status: 'processing', frameAnalysis: null, audioSeparation: null, speechAnalysis: null, errorMessage: null } : ep)));
      showToast('Job restarted.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to restart job.', 'error');
    }
  };

  const handleRenameSave = async (id) => {
    if (!renameValue.trim()) return;
    try {
      await jobService.updateJob(id, { title: renameValue.trim() });
      setJobs((prev) => prev.map((ep) => (ep.id || ep._id) === id ? { ...ep, title: renameValue.trim() } : ep));
    } catch {}
    setRenaming(null);
  };

  const filteredAndSorted = useMemo(() => {
    let result = jobs.filter((ep) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch = !searchQuery ||
        (ep.title || '').toLowerCase().includes(q) ||
        (ep.showName || '').toLowerCase().includes(q);
      const matchesFilter = activeFilter === 'all' || ep.status === activeFilter;
      return matchesSearch && matchesFilter;
    });

    result.sort((a, b) => {
      if (sortKey === 'newest') return (new Date(b.createdAt || 0)) - (new Date(a.createdAt || 0));
      if (sortKey === 'oldest') return (new Date(a.createdAt || 0)) - (new Date(b.createdAt || 0));
      if (sortKey === 'duration') return (b.durationSeconds || b.duration || 0) - (a.durationSeconds || a.duration || 0);
      return 0;
    });

    return result;
  }, [jobs, searchQuery, activeFilter, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filteredAndSorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const startIdx = filteredAndSorted.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(safePage * PAGE_SIZE, filteredAndSorted.length);

  useEffect(() => { setPage(1); }, [searchQuery, activeFilter, sortKey]);

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '0 12px' : '0' }}>
        {/* Topline */}
        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'flex-start', marginBottom: isMobile ? 16 : 24, flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>
              Jobs
            </h1>
            <p style={{ color: colors.textDim, fontSize: isMobile ? 12 : 13, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>
              Every dub, across every language.
            </p>
          </div>
          <button
            onClick={() => navigate('/upload')}
            style={{
              background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6,
              padding: isMobile ? '10px 16px' : '11px 18px', fontFamily: "'JetBrains Mono', monospace",
              fontSize: isMobile ? 11.5 : 12.5, letterSpacing: '0.04em', textTransform: 'uppercase',
              cursor: 'pointer', fontWeight: 500,
            }}
          >
            + New dub
          </button>
        </div>

        {/* Toolbar */}
        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 6, padding: isMobile ? '8px 10px' : '9px 12px', width: isMobile ? '100%' : 280 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colors.textDim} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search jobs..."
              style={{ background: 'transparent', border: 'none', outline: 'none', color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: isMobile ? 12 : 12.5, flex: 1 }}
            />
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                { key: 'all', label: 'All' },
                { key: 'processing', label: 'Processing' },
                { key: 'completed', label: 'Completed' },
                { key: 'queued', label: 'Queued' },
                { key: 'failed', label: 'Failed' },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setActiveFilter(f.key)}
                  style={{
                    fontSize: isMobile ? 10.5 : 11, padding: isMobile ? '5px 10px' : '6px 12px', borderRadius: 20,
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
            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value)}
              style={{
                background: colors.surface, border: `1px solid ${colors.divider}`,
                color: colors.textDim, padding: isMobile ? '7px 10px' : '8px 12px', borderRadius: 6,
                fontFamily: "'JetBrains Mono', monospace", fontSize: isMobile ? 11 : 12,
                cursor: 'pointer', outline: 'none',
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="duration">Duration</option>
            </select>
          </div>
        </div>

        {/* Table panel */}
        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: isMobile ? '40px 16px' : '60px 22px', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: isMobile ? 11 : 12, letterSpacing: '0.06em' }}>
              Loading jobs...
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div style={{ textAlign: 'center', padding: isMobile ? '40px 16px' : '60px 22px' }}>
              <div style={{ color: colors.text, fontFamily: "'Space Grotesk', sans-serif", fontSize: isMobile ? 13 : 14, fontWeight: 500, marginBottom: 6 }}>
                {searchQuery || activeFilter !== 'all' ? 'No matching jobs' : 'No jobs yet'}
              </div>
              <div style={{ color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif", fontSize: isMobile ? 12 : 12.5 }}>
                {searchQuery || activeFilter !== 'all' ? 'Try adjusting your search or filter.' : 'Upload your first video to get started.'}
              </div>
            </div>
          ) : (
            <>
              <div style={isMobile ? { overflowX: 'auto', WebkitOverflowScrolling: 'touch' } : undefined}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: isMobile ? 640 : undefined }}>
                <thead>
                  <tr>
                    {['Video', 'Target language', 'Pipeline stage', 'Status', 'Queued', ''].map((h) => (
                      <th key={h} style={{ textAlign: 'left', fontSize: isMobile ? 10 : 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, padding: isMobile ? '10px 14px' : '12px 22px', borderBottom: `1px solid ${colors.divider}`, fontWeight: 500, fontFamily: "'JetBrains Mono', monospace", whiteSpace: 'nowrap' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paged.map((ep, idx) => {
                    const epId = ep.id || ep._id;
                    const title = ep.title || 'Untitled';
                    const dur = ep.durationSeconds || ep.duration || 0;
                    const status = ep.status || 'queued';
                    const stage = ep.pipelineStage || ep.stage || ep.currentStage || ((status === 'complete' || status === 'completed') ? 7 : status === 'queued' ? 0 : 3);
                    const lang = ep.language || ep.targetLanguage || ep.lang || '—';
                    const isLast = idx === paged.length - 1;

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
                            <div style={{ width: isMobile ? 38 : 44, height: isMobile ? 26 : 30, borderRadius: 4, background: colors.elevated, border: `1px solid ${colors.divider}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.textDim, fontSize: isMobile ? 9 : 10, flexShrink: 0 }}>
                              ▶
                            </div>
                            <div>
                              {renaming === epId ? (
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                  <input
                                    autoFocus
                                    value={renameValue}
                                    onChange={(e) => setRenameValue(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') handleRenameSave(epId); if (e.key === 'Escape') setRenaming(null); }}
                                    style={{ background: colors.elevated, border: `1px solid ${colors.accent}`, borderRadius: 4, padding: '3px 8px', color: colors.text, fontSize: isMobile ? 12 : 13, fontFamily: "'Space Grotesk', sans-serif", outline: 'none', width: 160 }}
                                  />
                                  <button onClick={() => handleRenameSave(epId)} style={{ background: colors.accent, color: '#06070A', border: 'none', borderRadius: 4, padding: '3px 8px', fontSize: 11, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Save</button>
                                </div>
                              ) : (
                                <div style={{ color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>{title}</div>
                              )}
                              {dur > 0 && <div style={{ color: colors.textDim, fontSize: isMobile ? 10 : 11, marginTop: 2, fontFamily: "'JetBrains Mono', monospace" }}>{formatDuration(dur)}</div>}
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: isMobile ? 12 : 13, verticalAlign: 'middle' }}>
                          <span style={{ fontSize: isMobile ? 10 : 11, padding: '4px 9px', borderRadius: 5, background: colors.elevated, border: `1px solid ${colors.divider}`, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                            {lang}
                          </span>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: isMobile ? 12 : 13, verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', gap: isMobile ? 3 : 4, alignItems: 'center' }}>
                            {STAGE_LABELS.map((_, i) => {
                              const segIdx = i + 1;
                              let bg = colors.borderStrong;
                              if (status === 'failed' && segIdx === stage) bg = colors.error;
                              else if (segIdx < stage || status === 'complete' || status === 'completed') bg = colors.accent;
                              else if (segIdx === stage) bg = colors.warm;
                              return <span key={i} style={{ width: isMobile ? 10 : 14, height: isMobile ? 4 : 5, borderRadius: 2, background: bg, display: 'inline-block' }} />;
                            })}
                            <span style={{ fontSize: isMobile ? 9.5 : 10.5, color: colors.textDim, marginLeft: isMobile ? 5 : 8, whiteSpace: 'nowrap', fontFamily: "'JetBrains Mono', monospace" }}>
                              {(status === 'complete' || status === 'completed') ? 'Delivered' : status === 'queued' ? 'Queued' : STAGE_LABELS[stage - 1] || '—'}
                            </span>
                          </div>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: isMobile ? 12 : 13, verticalAlign: 'middle' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: isMobile ? 10 : 11, padding: isMobile ? '4px 8px' : '5px 10px', borderRadius: 20, background: statusBg, color: statusColor, border: statusBorder, fontFamily: "'JetBrains Mono', monospace" }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
                            {status.charAt(0).toUpperCase() + status.slice(1)}
                          </span>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: isMobile ? 11 : 12, verticalAlign: 'middle', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                          {formatTimeAgo(ep.createdAt)}
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: 12, verticalAlign: 'middle', position: 'relative' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => setOpenMenu(openMenu === epId ? null : epId)}
                            style={{ background: 'none', border: 'none', color: colors.textDim, cursor: 'pointer', padding: '4px 8px', borderRadius: 4, fontSize: 16, lineHeight: 1 }}
                          >⋯</button>
                          {openMenu === epId && (
                            <div ref={menuRef} style={{
                              position: 'absolute', right: 16, top: '100%', zIndex: 20,
                              background: colors.surface, border: `1px solid ${colors.divider}`,
                              borderRadius: 6, minWidth: 140, boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
                              padding: '4px 0',
                            }}>
                              <button onClick={() => handleRenameStart({ id: epId, title })} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 14px', background: 'none', border: 'none', color: colors.text, fontSize: 12.5, cursor: 'pointer', fontFamily: "'Space Grotesk', sans-serif" }}
                                onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
                                onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                              >Rename</button>
                              {(status === 'complete' || status === 'completed' || status === 'failed') && (
                                <button onClick={() => handleRerun(epId)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 14px', background: 'none', border: 'none', color: colors.accent, fontSize: 12.5, cursor: 'pointer', fontFamily: "'Space Grotesk', sans-serif" }}
                                  onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
                                  onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                                >Restart</button>
                              )}
                              <button onClick={() => handleDelete(epId)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 14px', background: 'none', border: 'none', color: colors.error, fontSize: 12.5, cursor: 'pointer', fontFamily: "'Space Grotesk', sans-serif" }}
                                onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
                                onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                              >Delete</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>

              {/* Pagination */}
              <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', padding: isMobile ? '12px 14px' : '16px 22px', borderTop: `1px solid ${colors.divider}`, fontSize: isMobile ? 11 : 12, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", gap: isMobile ? 10 : 0 }}>
                <span>Showing {startIdx}–{endIdx} of {filteredAndSorted.length} jobs</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      style={{
                        width: isMobile ? 26 : 28, height: isMobile ? 26 : 28, borderRadius: 5,
                        border: `1px solid ${p === safePage ? colors.accent : colors.divider}`,
                        background: p === safePage ? colors.accentDim : 'transparent',
                        color: p === safePage ? colors.accent : colors.textDim,
                        cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace",
                        fontSize: isMobile ? 11 : 12,
                      }}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete job"
        message="Are you sure you want to delete this job? This action cannot be undone."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteJob}
        onCancel={() => setConfirmDelete(null)}
      />
    </AppShell>
  );
};

export default JobsPage;
