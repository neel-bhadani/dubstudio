import { useState, useEffect } from 'react';
import { useTheme } from '../../components/shared/ThemeContext';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminService } from '../../services/adminService';
import { useIsMobile } from '../../hooks/useMediaQuery';

const formatTimeAgo = (dateStr) => {
  if (!dateStr) return '—';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
};

const AdminDashboardPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const isMobile = useIsMobile();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminService.getStats()
      .then(setStats)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <AdminShell onLogout={onLogout}>
        <div style={{ textAlign: 'center', padding: 60, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
          Loading dashboard...
        </div>
      </AdminShell>
    );
  }

  if (!stats) {
    return (
      <AdminShell onLogout={onLogout}>
        <div style={{ textAlign: 'center', padding: 60, color: colors.error, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
          Failed to load dashboard stats.
        </div>
      </AdminShell>
    );
  }

  const cards = [
    { label: 'Total Users', value: stats.totalUsers, accent: false },
    { label: 'Total Jobs', value: stats.totalJobs, accent: false },
    { label: 'Subscriptions', value: stats.totalSubscriptions, accent: false },
    { label: 'Revenue', value: `$${stats.totalRevenue.toFixed(2)}`, accent: true },
  ];

  const statusCards = [
    { label: 'Complete', value: stats.jobsByStatus.complete || 0, color: colors.accent },
    { label: 'Processing', value: stats.jobsByStatus.processing || 0, color: colors.warm },
    { label: 'Failed', value: stats.jobsByStatus.failed || 0, color: colors.error },
    { label: 'Uploading', value: stats.jobsByStatus.uploading || 0, color: colors.textDim },
  ];

  return (
    <AdminShell onLogout={onLogout}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        <div style={{ marginBottom: 28 }}>
          <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>
            Admin Dashboard
          </h1>
          <p style={{ color: colors.textDim, fontSize: isMobile ? 12 : 13, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>
            Platform overview and management.
          </p>
        </div>

        {/* Stats cards */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
          {cards.map((card) => (
            <div key={card.label} style={{
              background: colors.surface, border: `1px solid ${card.accent ? colors.accent : colors.divider}`,
              borderRadius: 8, padding: isMobile ? 14 : 18,
            }}>
              <div style={{ fontSize: 10.5, color: colors.textDim, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8, fontFamily: "'JetBrains Mono', monospace" }}>
                {card.label}
              </div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 22 : 28, color: card.accent ? colors.accent : colors.text }}>
                {card.value}
              </div>
            </div>
          ))}
        </div>

        {/* Job status breakdown */}
        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 16 : 20, marginBottom: 24 }}>
          <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 14, margin: '0 0 16px', color: colors.text }}>Job Status Breakdown</h3>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 16 }}>
            {statusCards.map((s) => (
              <div key={s.label} style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 24, color: s.color }}>{s.value}</div>
                <div style={{ fontSize: 11, color: colors.textDim, marginTop: 4, fontFamily: "'JetBrains Mono', monospace" }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent users + recent jobs */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16 }}>
          {/* Recent users */}
          <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: `1px solid ${colors.divider}` }}>
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 13, margin: 0, color: colors.text }}>Recent Users</h3>
            </div>
            {stats.recentUsers.length === 0 ? (
              <div style={{ padding: '24px 18px', textAlign: 'center', color: colors.textDim, fontSize: 12, fontFamily: "'Space Grotesk', sans-serif" }}>No users yet</div>
            ) : (
              stats.recentUsers.map((u, i) => (
                <div key={u._id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 18px', borderBottom: i < stats.recentUsers.length - 1 ? `1px solid ${colors.divider}` : 'none',
                }}>
                  <div>
                    <div style={{ fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>{u.first_name} {u.last_name}</div>
                    <div style={{ fontSize: 11, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>{u.email}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{
                      fontSize: 10, padding: '2px 7px', borderRadius: 10,
                      background: u.role === 'admin' ? colors.accentDim : colors.surface2,
                      color: u.role === 'admin' ? colors.accent : colors.textDim,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}>{u.role}</span>
                    <span style={{ fontSize: 10.5, color: colors.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>{formatTimeAgo(u.createdAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Recent jobs */}
          <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: `1px solid ${colors.divider}` }}>
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 13, margin: 0, color: colors.text }}>Recent Jobs</h3>
            </div>
            {stats.recentJobs.length === 0 ? (
              <div style={{ padding: '24px 18px', textAlign: 'center', color: colors.textDim, fontSize: 12, fontFamily: "'Space Grotesk', sans-serif" }}>No jobs yet</div>
            ) : (
              stats.recentJobs.map((j, i) => (
                <div key={j._id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 18px', borderBottom: i < stats.recentJobs.length - 1 ? `1px solid ${colors.divider}` : 'none',
                }}>
                  <div>
                    <div style={{ fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>{j.title || 'Untitled'}</div>
                    <div style={{ fontSize: 11, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>{j.language || '—'}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{
                      fontSize: 10, padding: '2px 7px', borderRadius: 10,
                      background: j.status === 'complete' ? colors.accentDim : j.status === 'failed' ? 'rgba(255,77,77,0.12)' : colors.surface2,
                      color: j.status === 'complete' ? colors.accent : j.status === 'failed' ? colors.error : colors.textDim,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}>{j.status}</span>
                    <span style={{ fontSize: 10.5, color: colors.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>{formatTimeAgo(j.createdAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
};

export default AdminDashboardPage;
