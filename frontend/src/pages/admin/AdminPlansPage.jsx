import { useState, useEffect } from 'react';
import { useTheme } from '../../components/shared/ThemeContext';
import { useToast } from '../../components/shared/Toast';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminService } from '../../services/adminService';
import { useIsMobile } from '../../hooks/useMediaQuery';

const emptyPlan = {
  key: '', name: '', priceMonthly: 0, episodesPerMonth: -1,
  showProfilesLimit: -1, priorityProcessing: false, teamSeats: false,
  apiAccess: false, features: [], isActive: true,
};

const AdminPlansPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...emptyPlan });

  const fetchPlans = async () => {
    try {
      const data = await adminService.listPlans();
      setPlans(data.plans);
    } catch {
      showToast('Failed to load plans', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPlans(); }, []);

  const handleSave = async () => {
    if (!form.key || !form.name) { showToast('Key and name are required', 'error'); return; }
    try {
      if (editingId) {
        await adminService.updatePlan(editingId, form);
        showToast('Plan updated', 'success');
      } else {
        await adminService.createPlan(form);
        showToast('Plan created', 'success');
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ ...emptyPlan });
      fetchPlans();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleEdit = (plan) => {
    setEditingId(plan._id);
    setForm({
      key: plan.key,
      name: plan.name,
      priceMonthly: plan.priceMonthly,
      episodesPerMonth: plan.episodesPerMonth,
      showProfilesLimit: plan.showProfilesLimit,
      priorityProcessing: plan.priorityProcessing,
      teamSeats: plan.teamSeats,
      apiAccess: plan.apiAccess,
      features: plan.features || [],
      isActive: plan.isActive,
    });
    setShowForm(true);
  };

  const handleDelete = async (planId, name) => {
    if (!confirm(`Delete plan "${name}"?`)) return;
    try {
      await adminService.deletePlan(planId);
      showToast('Plan deleted', 'success');
      fetchPlans();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const inputStyle = {
    width: '100%', padding: '10px 12px', background: colors.field, border: `1px solid ${colors.divider}`,
    borderRadius: 6, color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, outline: 'none',
  };

  return (
    <AdminShell onLogout={onLogout}>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>Plans</h1>
            <p style={{ color: colors.textDim, fontSize: 12, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>Manage subscription plans.</p>
          </div>
          <button onClick={() => { setShowForm(!showForm); setEditingId(null); setForm({ ...emptyPlan }); }} style={{ background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6, padding: '9px 16px', fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, letterSpacing: '0.04em', textTransform: 'uppercase', cursor: 'pointer', fontWeight: 500 }}>
            {showForm ? 'Cancel' : '+ New Plan'}
          </button>
        </div>

        {/* Form */}
        {showForm && (
          <div style={{ background: colors.surface, border: `1px solid ${colors.accent}`, borderRadius: 8, padding: isMobile ? 16 : 24, marginBottom: 24 }}>
            <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 14, margin: '0 0 16px', color: colors.text }}>{editingId ? 'Edit Plan' : 'New Plan'}</h3>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14 }}>
              <div>
                <label style={{ fontSize: 10.5, color: colors.textDim, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 6 }}>Key</label>
                <input value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="e.g. pro" style={inputStyle} disabled={!!editingId} />
              </div>
              <div>
                <label style={{ fontSize: 10.5, color: colors.textDim, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 6 }}>Name</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Pro Plan" style={inputStyle} />
              </div>
              <div>
                <label style={{ fontSize: 10.5, color: colors.textDim, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 6 }}>Price ($/mo)</label>
                <input type="number" value={form.priceMonthly} onChange={(e) => setForm({ ...form, priceMonthly: parseInt(e.target.value) || 0 })} style={inputStyle} />
              </div>
              <div>
                <label style={{ fontSize: 10.5, color: colors.textDim, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 6 }}>Jobs/Month (-1 = unlimited)</label>
                <input type="number" value={form.episodesPerMonth} onChange={(e) => setForm({ ...form, episodesPerMonth: parseInt(e.target.value) || -1 })} style={inputStyle} />
              </div>
              <div>
                <label style={{ fontSize: 10.5, color: colors.textDim, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 6 }}>Show Profiles (-1 = unlimited)</label>
                <input type="number" value={form.showProfilesLimit} onChange={(e) => setForm({ ...form, showProfilesLimit: parseInt(e.target.value) || -1 })} style={inputStyle} />
              </div>
              <div style={{ display: 'flex', gap: 16, alignItems: 'end', paddingTop: 6 }}>
                {[{ key: 'priorityProcessing', label: 'Priority' }, { key: 'teamSeats', label: 'Team' }, { key: 'apiAccess', label: 'API' }, { key: 'isActive', label: 'Active' }].map((f) => (
                  <label key={f.key} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>
                    <input type="checkbox" checked={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })} style={{ accentColor: colors.accent }} />
                    {f.label}
                  </label>
                ))}
              </div>
            </div>
            <div style={{ marginTop: 14 }}>
              <label style={{ fontSize: 10.5, color: colors.textDim, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 6 }}>Features (one per line)</label>
              <textarea value={(form.features || []).join('\n')} onChange={(e) => setForm({ ...form, features: e.target.value.split('\n').filter(Boolean) })} rows={4} style={{ ...inputStyle, resize: 'vertical', fontFamily: "'JetBrains Mono', monospace" }} placeholder="Unlimited dubs\nPriority processing\n..." />
            </div>
            <button onClick={handleSave} style={{ marginTop: 14, background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6, padding: '10px 20px', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: '0.04em', textTransform: 'uppercase', cursor: 'pointer', fontWeight: 500 }}>
              {editingId ? 'Update Plan' : 'Create Plan'}
            </button>
          </div>
        )}

        {/* Plans list */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>Loading...</div>
        ) : plans.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontSize: 13 }}>No plans yet</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            {plans.map((plan) => (
              <div key={plan._id} style={{
                background: colors.surface, border: `1px solid ${plan.isActive ? colors.divider : colors.error}`,
                borderRadius: 8, padding: 20, opacity: plan.isActive ? 1 : 0.6,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 12 }}>
                  <div>
                    <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 16, color: colors.text }}>{plan.name}</div>
                    <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: colors.textDim, marginTop: 2 }}>{plan.key}</div>
                  </div>
                  <span style={{ fontSize: 10, padding: '3px 8px', borderRadius: 10, background: plan.isActive ? colors.accentDim : 'rgba(255,77,77,0.12)', color: plan.isActive ? colors.accent : colors.error, fontFamily: "'JetBrains Mono', monospace" }}>
                    {plan.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 28, color: colors.text, marginBottom: 12 }}>
                  ${plan.priceMonthly}<span style={{ fontSize: 13, fontWeight: 400, color: colors.textDim }}>/mo</span>
                </div>
                <div style={{ fontSize: 11.5, color: colors.textDim, marginBottom: 6, fontFamily: "'JetBrains Mono', monospace" }}>
                  {plan.episodesPerMonth === -1 ? 'Unlimited' : plan.episodesPerMonth} jobs/mo
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                  {plan.priorityProcessing && <span style={{ fontSize: 10, padding: '2px 7px', borderRadius: 10, background: colors.accentDim, color: colors.accent, fontFamily: "'JetBrains Mono', monospace" }}>Priority</span>}
                  {plan.teamSeats && <span style={{ fontSize: 10, padding: '2px 7px', borderRadius: 10, background: colors.accentDim, color: colors.accent, fontFamily: "'JetBrains Mono', monospace" }}>Team</span>}
                  {plan.apiAccess && <span style={{ fontSize: 10, padding: '2px 7px', borderRadius: 10, background: colors.accentDim, color: colors.accent, fontFamily: "'JetBrains Mono', monospace" }}>API</span>}
                </div>
                {plan.features?.length > 0 && (
                  <div style={{ marginBottom: 14 }}>
                    {plan.features.map((f, i) => (
                      <div key={i} style={{ fontSize: 12, color: colors.textDim, padding: '2px 0', fontFamily: "'Space Grotesk', sans-serif" }}>• {f}</div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => handleEdit(plan)} style={{ flex: 1, fontSize: 11, padding: '7px 0', borderRadius: 5, border: `1px solid ${colors.borderStrong}`, background: 'transparent', color: colors.text, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Edit</button>
                  <button onClick={() => handleDelete(plan._id, plan.name)} style={{ fontSize: 11, padding: '7px 12px', borderRadius: 5, border: `1px solid ${colors.error}`, background: 'transparent', color: colors.error, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
};

export default AdminPlansPage;
