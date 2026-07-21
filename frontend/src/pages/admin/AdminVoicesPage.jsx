import { useState, useEffect } from 'react';
import { useTheme } from '../../components/shared/ThemeContext';
import { useToast } from '../../components/shared/Toast';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminService } from '../../services/adminService';
import { useIsMobile } from '../../hooks/useMediaQuery';

const AdminVoicesPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [voices, setVoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMeta, setNewMeta] = useState('');
  const [newProvider, setNewProvider] = useState('elevenlabs');

  const fetchVoices = async () => {
    try {
      const data = await adminService.listAllVoices();
      setVoices(data.voices);
    } catch {
      showToast('Failed to load voices', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchVoices(); }, []);

  const handleCreate = async () => {
    if (!newName) { showToast('Name is required', 'error'); return; }
    try {
      await adminService.createVoice({ name: newName, meta: newMeta, provider: newProvider });
      showToast('Voice created', 'success');
      setNewName('');
      setNewMeta('');
      setShowForm(false);
      fetchVoices();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleActive = async (voiceId) => {
    try {
      await adminService.toggleVoiceActive(voiceId);
      fetchVoices();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (voiceId, name) => {
    if (!confirm(`Delete voice "${name}"?`)) return;
    try {
      await adminService.deleteVoice(voiceId);
      showToast('Voice deleted', 'success');
      fetchVoices();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <AdminShell onLogout={onLogout}>
      <div style={{ maxWidth: 800, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>Voices</h1>
            <p style={{ color: colors.textDim, fontSize: 12, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>Manage global voice presets.</p>
          </div>
          <button onClick={() => setShowForm(!showForm)} style={{ background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6, padding: '9px 16px', fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, letterSpacing: '0.04em', textTransform: 'uppercase', cursor: 'pointer', fontWeight: 500 }}>
            {showForm ? 'Cancel' : '+ New Voice'}
          </button>
        </div>

        {showForm && (
          <div style={{ background: colors.surface, border: `1px solid ${colors.accent}`, borderRadius: 8, padding: isMobile ? 16 : 20, marginBottom: 20 }}>
            <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 13, margin: '0 0 12px', color: colors.text }}>New Voice</h3>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Voice name" style={{ padding: '10px 12px', background: colors.field, border: `1px solid ${colors.divider}`, borderRadius: 6, color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, outline: 'none' }} />
              <input value={newMeta} onChange={(e) => setNewMeta(e.target.value)} placeholder="Description (optional)" style={{ padding: '10px 12px', background: colors.field, border: `1px solid ${colors.divider}`, borderRadius: 6, color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, outline: 'none' }} />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <select value={newProvider} onChange={(e) => setNewProvider(e.target.value)} style={{ padding: '10px 12px', background: colors.field, border: `1px solid ${colors.divider}`, borderRadius: 6, color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, outline: 'none' }}>
                <option value="elevenlabs">ElevenLabs</option>
                <option value="openai">OpenAI</option>
              </select>
              <button onClick={handleCreate} style={{ background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6, padding: '10px 18px', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, cursor: 'pointer', fontWeight: 500 }}>Create</button>
            </div>
          </div>
        )}

        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>Loading...</div>
          ) : voices.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontSize: 13 }}>No voices</div>
          ) : (
            voices.map((v, i) => (
              <div key={v._id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '12px 18px', borderBottom: i < voices.length - 1 ? `1px solid ${colors.divider}` : 'none',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 6, background: v.isActive ? colors.accentDim : colors.field, border: `1px solid ${colors.divider}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: v.isActive ? colors.accent : colors.textDim, fontSize: 14 }}>
                    🎤
                  </div>
                  <div>
                    <div style={{ fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>{v.name}</div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
                      <span style={{ fontSize: 10, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>{v.provider}</span>
                      {v.userId && <span style={{ fontSize: 10, color: colors.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>user clone</span>}
                      {!v.userId && <span style={{ fontSize: 10, color: colors.accent, fontFamily: "'JetBrains Mono', monospace" }}>global preset</span>}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div onClick={() => handleToggleActive(v._id)} style={{
                    position: 'relative', width: 38, height: 22, borderRadius: 22, cursor: 'pointer',
                    background: v.isActive ? colors.accentDim : colors.field,
                    border: `1px solid ${v.isActive ? colors.accent : colors.borderStrong}`,
                  }}>
                    <div style={{ position: 'absolute', width: 16, height: 16, left: v.isActive ? 19 : 2, top: 2, borderRadius: '50%', transition: 'transform 0.2s', background: v.isActive ? colors.accent : colors.textDim }} />
                  </div>
                  <button onClick={() => handleDelete(v._id, v.name)} style={{ fontSize: 10, padding: '4px 8px', borderRadius: 4, border: `1px solid ${colors.error}`, background: 'transparent', color: colors.error, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Delete</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </AdminShell>
  );
};

export default AdminVoicesPage;
