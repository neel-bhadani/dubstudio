import { useState, useEffect, useCallback } from 'react';
import { useTheme } from '../../components/shared/ThemeContext';
import { useToast } from '../../components/shared/Toast';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminService } from '../../services/adminService';
import { useIsMobile } from '../../hooks/useMediaQuery';

const ConfirmModal = ({ open, title, message, onConfirm, onCancel, colors }) => {
  if (!open) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} onClick={onCancel}>
      <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 10, padding: 24, maxWidth: 380, width: '90%' }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600, fontSize: 15, color: colors.text, margin: '0 0 8px' }}>{title}</h3>
        <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 13, color: colors.textDim, margin: '0 0 20px', lineHeight: 1.5 }}>{message}</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={onCancel} style={{ padding: '8px 16px', borderRadius: 6, border: `1px solid ${colors.divider}`, background: 'transparent', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, cursor: 'pointer' }}>Cancel</button>
          <button onClick={onConfirm} style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: colors.error, color: '#fff', fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, cursor: 'pointer', fontWeight: 500 }}>Delete</button>
        </div>
      </div>
    </div>
  );
};

const AdminVoicesPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [voices, setVoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMeta, setNewMeta] = useState('');
  const [newProvider, setNewProvider] = useState('elevenlabs');
  const [newProviderVoiceId, setNewProviderVoiceId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchVoices = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminService.listAllVoices();
      setVoices(data.voices || []);
    } catch {
      showToast('Failed to load voices', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchVoices(); }, [fetchVoices]);

  const filtered = voices.filter((v) => {
    const q = search.toLowerCase();
    const matchesSearch = !search || (v.name || '').toLowerCase().includes(q) || (v.meta || '').toLowerCase().includes(q) || (v.provider || '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || (statusFilter === 'active' && v.isActive) || (statusFilter === 'inactive' && !v.isActive) || (statusFilter === 'cloned' && v.cloned) || (statusFilter === 'preset' && !v.cloned);
    return matchesSearch && matchesStatus;
  });

  const totalActive = voices.filter((v) => v.isActive).length;
  const totalCloned = voices.filter((v) => v.cloned).length;
  const totalPresets = voices.filter((v) => !v.cloned).length;

  const handleCreate = async () => {
    if (!newName.trim()) { showToast('Name is required', 'error'); return; }
    try {
      await adminService.createVoice({ name: newName.trim(), meta: newMeta.trim(), provider: newProvider, providerVoiceId: newProviderVoiceId.trim() || undefined });
      showToast('Voice created', 'success');
      setNewName(''); setNewMeta(''); setNewProviderVoiceId(''); setShowForm(false);
      fetchVoices();
    } catch (err) { showToast(err.message, 'error'); }
  };

  const handleToggleActive = async (voiceId) => {
    try { await adminService.toggleVoiceActive(voiceId); fetchVoices(); } catch (err) { showToast(err.message, 'error'); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminService.deleteVoice(deleteTarget._id);
      showToast('Voice deleted', 'success');
      setDeleteTarget(null);
      fetchVoices();
    } catch (err) { showToast(err.message, 'error'); }
  };

  const inputStyle = { padding: '10px 12px', background: colors.field, border: `1px solid ${colors.divider}`, borderRadius: 6, color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, outline: 'none', width: '100%', boxSizing: 'border-box' };

  const statCard = (label, value, color) => (
    <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? '12px 14px' : '16px 18px' }}>
      <div style={{ fontSize: isMobile ? 18 : 22, fontWeight: 700, fontFamily: "'Space Grotesk', sans-serif", color }}>{value}</div>
      <div style={{ fontSize: 10.5, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 2 }}>{label}</div>
    </div>
  );

  return (
    <AdminShell onLogout={onLogout}>
      <div style={{ maxWidth: 1000, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'center', marginBottom: 24, flexDirection: isMobile ? 'column' : 'row', gap: 12 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>Voices</h1>
            <p style={{ color: colors.textDim, fontSize: 12, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>Manage global voice presets and user-cloned voices.</p>
          </div>
          <button onClick={() => setShowForm(!showForm)} style={{ background: showForm ? 'transparent' : colors.accent, color: showForm ? colors.textDim : '#06070A', border: showForm ? `1px solid ${colors.divider}` : 'none', borderRadius: 6, padding: '9px 16px', fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, letterSpacing: '0.04em', textTransform: 'uppercase', cursor: 'pointer', fontWeight: 500, flexShrink: 0 }}>
            {showForm ? 'Cancel' : '+ New Voice'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
          {statCard('Total', voices.length, colors.text)}
          {statCard('Active', totalActive, '#4ADE80')}
          {statCard('Cloned', totalCloned, colors.warm)}
          {statCard('Presets', totalPresets, colors.accent)}
        </div>

        {showForm && (
          <div style={{ background: colors.surface, border: `1px solid ${colors.accent}`, borderRadius: 10, padding: isMobile ? 16 : 20, marginBottom: 20 }}>
            <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600, fontSize: 14, margin: '0 0 14px', color: colors.text }}>New Voice</h3>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 5 }}>Name *</label>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Voice name" style={inputStyle} />
              </div>
              <div>
                <label style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 5 }}>Description</label>
                <input value={newMeta} onChange={(e) => setNewMeta(e.target.value)} placeholder="Optional description" style={inputStyle} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10, marginBottom: 14 }}>
              <div>
                <label style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 5 }}>Provider</label>
                <select value={newProvider} onChange={(e) => setNewProvider(e.target.value)} style={{ ...inputStyle, appearance: 'none', cursor: 'pointer' }}>
                  <option value="elevenlabs">ElevenLabs</option>
                  <option value="openai">OpenAI</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 5 }}>Provider Voice ID</label>
                <input value={newProviderVoiceId} onChange={(e) => setNewProviderVoiceId(e.target.value)} placeholder="Optional external ID" style={inputStyle} />
              </div>
            </div>
            <button onClick={handleCreate} style={{ background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6, padding: '10px 20px', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, cursor: 'pointer', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Create Voice</button>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: 10, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 6, padding: '9px 12px', flex: 1 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colors.textDim} strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search voices..." style={{ background: 'transparent', border: 'none', outline: 'none', color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, flex: 1 }} />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ background: colors.surface, border: `1px solid ${colors.divider}`, color: colors.text, padding: '9px 12px', borderRadius: 6, fontFamily: "'JetBrains Mono', monospace", fontSize: 11, outline: 'none', cursor: 'pointer' }}>
            <option value="all">All Voices</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="cloned">Cloned</option>
            <option value="preset">Presets</option>
          </select>
        </div>

        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 10, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>Loading...</div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 48 }}>
              <div style={{ fontSize: 28, marginBottom: 8, opacity: 0.3 }}>🎤</div>
              <div style={{ fontSize: 13, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>{search ? 'No matching voices' : 'No voices yet'}</div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620 }}>
                <thead>
                  <tr>
                    {['Voice', 'Provider', 'Type', 'Status', 'Actions'].map((h) => (
                      <th key={h} style={{ textAlign: 'left', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, padding: '12px 18px', borderBottom: `1px solid ${colors.divider}`, fontWeight: 500, fontFamily: "'JetBrains Mono', monospace" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((v, i) => (
                    <tr key={v._id} style={{ transition: 'background 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                      <td style={{ padding: '12px 18px', borderBottom: i < filtered.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <div style={{ width: 34, height: 34, borderRadius: 8, background: v.isActive ? colors.accentDim : colors.field, border: `1px solid ${colors.divider}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, flexShrink: 0 }}>
                            🎤
                          </div>
                          <div>
                            <div style={{ fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500 }}>{v.name || 'Untitled'}</div>
                            {v.meta && <div style={{ fontSize: 11, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif", marginTop: 1, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.meta}</div>}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < filtered.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 12, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                        {v.provider || 'elevenlabs'}
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < filtered.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                        <span style={{ fontSize: 10.5, padding: '3px 9px', borderRadius: 10, background: v.cloned ? `${colors.warm}15` : `${colors.accent}15`, color: v.cloned ? colors.warm : colors.accent, fontFamily: "'JetBrains Mono', monospace" }}>
                          {v.cloned ? 'Cloned' : 'Preset'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < filtered.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div onClick={() => handleToggleActive(v._id)} style={{ position: 'relative', width: 38, height: 22, borderRadius: 22, cursor: 'pointer', background: v.isActive ? colors.accentDim : colors.field, border: `1px solid ${v.isActive ? colors.accent : colors.borderStrong}` }}>
                            <div style={{ position: 'absolute', width: 16, height: 16, left: v.isActive ? 19 : 2, top: 2, borderRadius: '50%', transition: 'transform 0.2s', background: v.isActive ? colors.accent : colors.textDim }} />
                          </div>
                          <span style={{ fontSize: 10.5, color: v.isActive ? '#4ADE80' : colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>{v.isActive ? 'Active' : 'Off'}</span>
                        </div>
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < filtered.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                        <button onClick={() => setDeleteTarget(v)} style={{ fontSize: 10.5, padding: '5px 10px', borderRadius: 5, border: `1px solid ${colors.error}`, background: 'transparent', color: colors.error, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal open={!!deleteTarget} title="Delete voice" message={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} colors={colors} />
    </AdminShell>
  );
};

export default AdminVoicesPage;
