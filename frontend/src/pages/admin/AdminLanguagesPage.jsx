import { useState, useEffect } from 'react';
import { useTheme } from '../../components/shared/ThemeContext';
import { useToast } from '../../components/shared/Toast';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminService } from '../../services/adminService';
import { languageService } from '../../services/languageService';
import { useIsMobile } from '../../hooks/useMediaQuery';

const AdminLanguagesPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [languages, setLanguages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');

  const fetchLanguages = async () => {
    try {
      const data = await adminService.listAllLanguages();
      setLanguages(data.languages);
    } catch {
      showToast('Failed to load languages', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLanguages(); }, []);

  const handleAdd = async () => {
    if (!newName || !newCode) { showToast('Name and code required', 'error'); return; }
    try {
      await languageService.addLanguage({ name: newName, code: newCode.toUpperCase() });
      showToast('Language added', 'success');
      setNewName('');
      setNewCode('');
      fetchLanguages();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggle = async (code, active) => {
    try {
      await languageService.toggleLanguage(code, !active);
      fetchLanguages();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSetDefault = async (code) => {
    try {
      await languageService.setDefaultLanguage(code);
      showToast('Default updated', 'success');
      fetchLanguages();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRemove = async (code) => {
    if (!confirm(`Remove language "${code}"?`)) return;
    try {
      await languageService.removeLanguage(code);
      showToast('Language removed', 'success');
      fetchLanguages();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const inputStyle = {
    padding: '10px 12px', background: colors.field, border: `1px solid ${colors.divider}`,
    borderRadius: 6, color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, outline: 'none',
  };

  return (
    <AdminShell onLogout={onLogout}>
      <div style={{ maxWidth: 800, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>Languages</h1>
          <p style={{ color: colors.textDim, fontSize: 12, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>Manage available dubbing languages.</p>
        </div>

        {/* Add new language */}
        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 16 : 20, marginBottom: 20 }}>
          <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 13, margin: '0 0 12px', color: colors.text }}>Add Language</h3>
          <div style={{ display: 'flex', gap: 10, flexDirection: isMobile ? 'column' : 'row' }}>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Language name" style={{ ...inputStyle, flex: 1 }} />
            <input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="Code (e.g. FR)" maxLength={3} style={{ ...inputStyle, width: isMobile ? '100%' : 120, textTransform: 'uppercase' }} />
            <button onClick={handleAdd} style={{ background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6, padding: '10px 18px', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, cursor: 'pointer', fontWeight: 500 }}>Add</button>
          </div>
        </div>

        {/* Languages list */}
        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>Loading...</div>
          ) : languages.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontSize: 13 }}>No languages</div>
          ) : (
            languages.map((l, i) => (
              <div key={l._id || l.code} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '12px 18px', borderBottom: i < languages.length - 1 ? `1px solid ${colors.divider}` : 'none',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 6, background: colors.field, border: `1px solid ${colors.divider}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>{l.code}</div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                      {l.name}
                      {l.isDefault && <span style={{ fontSize: 10, padding: '2px 7px', borderRadius: 10, background: colors.accentDim, color: colors.accent, fontFamily: "'Space Grotesk', sans-serif" }}>Default</span>}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div onClick={() => handleToggle(l.code, l.active)} style={{
                    position: 'relative', width: 38, height: 22, borderRadius: 22, cursor: 'pointer',
                    background: l.active ? colors.accentDim : colors.field,
                    border: `1px solid ${l.active ? colors.accent : colors.borderStrong}`,
                  }}>
                    <div style={{ position: 'absolute', width: 16, height: 16, left: l.active ? 19 : 2, top: 2, borderRadius: '50%', transition: 'transform 0.2s', background: l.active ? colors.accent : colors.textDim }} />
                  </div>
                  {!l.isDefault && (
                    <button onClick={() => handleSetDefault(l.code)} style={{ fontSize: 10, padding: '4px 8px', borderRadius: 4, border: `1px solid ${colors.borderStrong}`, background: 'transparent', color: colors.textDim, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Default</button>
                  )}
                  {!l.isDefault && (
                    <button onClick={() => handleRemove(l.code)} style={{ fontSize: 10, padding: '4px 8px', borderRadius: 4, border: `1px solid ${colors.error}`, background: 'transparent', color: colors.error, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Remove</button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </AdminShell>
  );
};

export default AdminLanguagesPage;
