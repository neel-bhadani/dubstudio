import { useState, useEffect, useCallback } from 'react';
import { useTheme } from '../../components/shared/ThemeContext';
import { useToast } from '../../components/shared/Toast';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminService } from '../../services/adminService';
import { useIsMobile } from '../../hooks/useMediaQuery';

const AdminJobsPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [jobs, setJobs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminService.listJobs({ page, limit: 20, search, status: statusFilter });
      setJobs(data.jobs);
      setTotal(data.total);
      setPages(data.pages);
    } catch {
      showToast('Failed to load jobs', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => { fetchJobs(); }, [fetchJobs]);

  const handleDelete = async (jobId, title) => {
    if (!confirm(`Delete job "${title}"? This cannot be undone.`)) return;
    try {
      await adminService.deleteJob(jobId);
      showToast('Job deleted', 'success');
      fetchJobs();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const statusColors = {
    complete: colors.accent,
    processing: colors.warm,
    failed: colors.error,
    uploading: colors.textDim,
    transcribing: colors.textDim,
    generating: colors.warm,
  };

  return (
    <AdminShell onLogout={onLogout}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'center', marginBottom: 24, flexDirection: isMobile ? 'column' : 'row', gap: 12 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>Jobs</h1>
            <p style={{ color: colors.textDim, fontSize: 12, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>{total} total jobs</p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 6, padding: '9px 12px', width: isMobile ? '100%' : 220 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colors.textDim} strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
              <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search jobs..." style={{ background: 'transparent', border: 'none', outline: 'none', color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, flex: 1 }} />
            </div>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} style={{ background: colors.surface, border: `1px solid ${colors.divider}`, color: colors.text, padding: '9px 12px', borderRadius: 6, fontFamily: "'JetBrains Mono', monospace", fontSize: 11, outline: 'none' }}>
              {['all', 'uploading', 'processing', 'transcribing', 'generating', 'complete', 'failed'].map((s) => (
                <option key={s} value={s}>{s === 'all' ? 'All Statuses' : s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>Loading...</div>
          ) : jobs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontSize: 13, fontFamily: "'Space Grotesk', sans-serif" }}>No jobs found</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
                <thead>
                  <tr>
                    {['Title', 'User', 'Language', 'Status', 'Created', 'Actions'].map((h) => (
                      <th key={h} style={{ textAlign: 'left', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, padding: '12px 18px', borderBottom: `1px solid ${colors.divider}`, fontWeight: 500, fontFamily: "'JetBrains Mono', monospace" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j, i) => (
                    <tr key={j._id} style={{ transition: 'background 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                      <td style={{ padding: '12px 18px', borderBottom: i < jobs.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                        {j.title || 'Untitled'}
                        {j.originalFilename && <div style={{ fontSize: 10.5, color: colors.textFaint, fontFamily: "'JetBrains Mono', monospace", marginTop: 2 }}>{j.originalFilename}</div>}
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < jobs.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 12, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                        {j.userId?.email || '—'}
                        {j.userId?.username && <div style={{ fontSize: 10.5, color: colors.textFaint }}>@{j.userId.username}</div>}
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < jobs.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 12, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>{j.language || '—'}</td>
                      <td style={{ padding: '12px 18px', borderBottom: i < jobs.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                        <span style={{
                          fontSize: 10.5, padding: '3px 9px', borderRadius: 10,
                          background: `${statusColors[j.status] || colors.textDim}15`,
                          color: statusColors[j.status] || colors.textDim,
                          fontFamily: "'JetBrains Mono', monospace",
                        }}>{j.status}</span>
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < jobs.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 11, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                        {j.createdAt ? new Date(j.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < jobs.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                        <button onClick={() => handleDelete(j._id, j.title)} style={{ fontSize: 10.5, padding: '5px 10px', borderRadius: 5, border: `1px solid ${colors.error}`, background: 'transparent', color: colors.error, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, padding: '14px 18px', borderTop: `1px solid ${colors.divider}` }}>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} style={{ fontSize: 11, padding: '6px 12px', borderRadius: 5, border: `1px solid ${colors.divider}`, background: colors.surface, color: page <= 1 ? colors.textFaint : colors.text, cursor: page <= 1 ? 'default' : 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Prev</button>
              <span style={{ fontSize: 11, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", alignSelf: 'center' }}>Page {page} of {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)} style={{ fontSize: 11, padding: '6px 12px', borderRadius: 5, border: `1px solid ${colors.divider}`, background: colors.surface, color: page >= pages ? colors.textFaint : colors.text, cursor: page >= pages ? 'default' : 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Next</button>
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
};

export default AdminJobsPage;
