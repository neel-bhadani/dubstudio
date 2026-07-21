import { useState, useEffect, useCallback } from 'react';
import { useTheme } from '../../components/shared/ThemeContext';
import { useToast } from '../../components/shared/Toast';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminService } from '../../services/adminService';
import { useIsMobile } from '../../hooks/useMediaQuery';

const statusColors = {
  active: { bg: 'rgba(74,222,128,0.12)', color: '#4ADE80' },
  past_due: { bg: 'rgba(255,193,7,0.12)', color: '#FFC107' },
  canceled: { bg: 'rgba(255,77,77,0.12)', color: '#FF4D4D' },
  trialing: { bg: 'rgba(0,230,195,0.12)', color: '#00E6C3' },
};

const AdminSubscriptionsPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [subs, setSubs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const fetchSubs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminService.listSubscriptions({ page, limit: 20 });
      setSubs(data.subscriptions);
      setTotal(data.total);
      setPages(data.pages);
    } catch {
      showToast('Failed to load subscriptions', 'error');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { fetchSubs(); }, [fetchSubs]);

  const handleStatusChange = async (subId, newStatus) => {
    try {
      await adminService.updateSubscription(subId, { status: newStatus });
      showToast('Status updated', 'success');
      fetchSubs();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <AdminShell onLogout={onLogout}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>Subscriptions</h1>
          <p style={{ color: colors.textDim, fontSize: 12, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>{total} total subscriptions</p>
        </div>

        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>Loading...</div>
          ) : subs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontSize: 13 }}>No subscriptions yet</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
                <thead>
                  <tr>
                    {['User', 'Plan', 'Status', 'Credits', 'Period End', 'Actions'].map((h) => (
                      <th key={h} style={{ textAlign: 'left', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, padding: '12px 18px', borderBottom: `1px solid ${colors.divider}`, fontWeight: 500, fontFamily: "'JetBrains Mono', monospace" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s, i) => {
                    const sc = statusColors[s.status] || { bg: colors.surface2, color: colors.textDim };
                    const plan = s.planId;
                    const user = s.userId;
                    return (
                      <tr key={s._id} style={{ transition: 'background 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                        <td style={{ padding: '12px 18px', borderBottom: i < subs.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                          {user?.email || '—'}
                          {user?.username && <div style={{ fontSize: 10.5, color: colors.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>@{user.username}</div>}
                        </td>
                        <td style={{ padding: '12px 18px', borderBottom: i < subs.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 12.5, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>
                          {plan?.name || '—'}
                          {plan?.priceMonthly !== undefined && <div style={{ fontSize: 10.5, color: colors.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>${plan.priceMonthly}/mo</div>}
                        </td>
                        <td style={{ padding: '12px 18px', borderBottom: i < subs.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                          <span style={{ fontSize: 10.5, padding: '3px 9px', borderRadius: 10, background: sc.bg, color: sc.color, fontFamily: "'JetBrains Mono', monospace" }}>{s.status}</span>
                        </td>
                        <td style={{ padding: '12px 18px', borderBottom: i < subs.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 12, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                          {s.creditsUsedThisCycle} / {s.creditsLimitThisCycle}
                        </td>
                        <td style={{ padding: '12px 18px', borderBottom: i < subs.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 11.5, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                          {s.currentPeriodEnd ? new Date(s.currentPeriodEnd).toLocaleDateString() : '—'}
                        </td>
                        <td style={{ padding: '12px 18px', borderBottom: i < subs.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                          <select value={s.status} onChange={(e) => handleStatusChange(s._id, e.target.value)} style={{ background: colors.field, border: `1px solid ${colors.divider}`, color: colors.text, padding: '5px 8px', borderRadius: 5, fontFamily: "'JetBrains Mono', monospace", fontSize: 10.5, outline: 'none', cursor: 'pointer' }}>
                            {['active', 'past_due', 'canceled', 'trialing'].map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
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

export default AdminSubscriptionsPage;
