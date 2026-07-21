import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import { AppShell } from '../components/layout/AppShell';
import { useIsMobile } from '../hooks/useMediaQuery';
import { languageService } from '../services/languageService';

const AVAILABLE_ADD = [
  { name: 'Dutch', code: 'NL' },
  { name: 'Polish', code: 'PL' },
  { name: 'Turkish', code: 'TR' },
  { name: 'Arabic', code: 'AR' },
];

const LanguagesPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [langs, setLangs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addSelection, setAddSelection] = useState('');
  const isMobile = useIsMobile();

  const fetchLanguages = async () => {
    try {
      const data = await languageService.listLanguages();
      setLangs(data.map((l) => ({ name: l.name, code: l.code, active: l.active, def: l.isDefault })));
    } catch {
      showToast('Failed to load languages', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLanguages();
  }, []);

  const toggleLang = async (code) => {
    const target = langs.find((l) => l.code === code);
    if (!target) return;
    const newActive = !target.active;
    setLangs((prev) => prev.map((l) => (l.code === code ? { ...l, active: newActive } : l)));
    try {
      await languageService.toggleLanguage(code, newActive);
    } catch {
      setLangs((prev) => prev.map((l) => (l.code === code ? { ...l, active: !newActive } : l)));
      showToast('Failed to update language', 'error');
    }
  };

  const handleAdd = async () => {
    if (!addSelection) { showToast('Select a language to add', 'error'); return; }
    const found = AVAILABLE_ADD.find((a) => a.code === addSelection);
    if (!found) return;
    if (langs.some((l) => l.code === found.code)) { showToast('Already added', 'error'); return; }
    setAddSelection('');
    try {
      await languageService.addLanguage({ name: found.name, code: found.code });
      showToast(`${found.name} added`, 'success');
      await fetchLanguages();
    } catch {
      showToast('Failed to add language', 'error');
    }
  };

  const setDefault = async (code) => {
    setLangs((prev) => prev.map((l) => ({ ...l, def: l.code === code })));
    try {
      await languageService.setDefaultLanguage(code);
      await fetchLanguages();
    } catch {
      showToast('Failed to set default language', 'error');
      await fetchLanguages();
    }
  };

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 760, width: '100%' }}>
        {/* Topline */}
        <div style={{ marginBottom: 28 }}>
          <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>
            Languages
          </h1>
          <p style={{ color: colors.textDim, fontSize: isMobile ? 12 : 13, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>
            Manage which target languages are available when starting a new dub.
          </p>
        </div>

        {/* Card: Active languages */}
        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 16 : 24, marginBottom: 20 }}>
          <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 13 : 14.5, margin: '0 0 4px', color: colors.text }}>
            Active languages
          </h3>
          <div style={{ color: colors.textDim, fontSize: isMobile ? 11.5 : 12.5, marginBottom: 18, fontFamily: "'Space Grotesk', sans-serif" }}>
            Only active languages appear as options on the New Dub page.
          </div>

          {loading ? (
            <div style={{ color: colors.textDim, fontSize: 13, fontFamily: "'Space Grotesk', sans-serif", padding: '12px 0' }}>
              Loading languages…
            </div>
          ) : (
            langs.map((l) => (
              <div key={l.code} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: isMobile ? '10px 0' : '13px 0',
                borderBottom: `1px solid ${colors.divider}`,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: 6, background: colors.field,
                    border: `1px solid ${colors.divider}`, display: 'flex', alignItems: 'center',
                    justifyContent: 'center', fontSize: 11, color: colors.textDim,
                    fontFamily: "'JetBrains Mono', monospace",
                  }}>{l.code}</div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: isMobile ? 12.5 : 13.5, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                      {l.name}
                      {l.def && (
                        <span style={{
                          fontSize: 10, padding: '3px 8px', borderRadius: 20,
                          border: `1px solid ${colors.accent}`, color: colors.accent,
                          background: colors.accentDim, fontFamily: "'Space Grotesk', sans-serif",
                        }}>Default</span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: colors.textDim, marginTop: 2, fontFamily: "'JetBrains Mono', monospace" }}>{l.code}</div>
                  </div>
                </div>
                {/* Toggle switch */}
                <div
                  onClick={() => toggleLang(l.code)}
                  style={{
                    position: 'relative', width: 38, height: 22, flexShrink: 0,
                    borderRadius: 22, cursor: 'pointer',
                    background: l.active ? colors.accentDim : colors.field,
                    border: `1px solid ${l.active ? colors.accent : colors.borderStrong}`,
                    transition: 'background 0.2s, border-color 0.2s',
                  }}
                >
                  <div style={{
                    position: 'absolute', width: 16, height: 16, left: l.active ? 19 : 2, top: 2,
                    borderRadius: '50%', transition: 'transform 0.2s, background 0.2s',
                    background: l.active ? colors.accent : colors.textDim,
                  }} />
                </div>
              </div>
            ))
          )}

          {/* Add language */}
          {!loading && (
            <div style={{ display: 'flex', gap: 10, marginTop: 16, flexDirection: isMobile ? 'column' : 'row' }}>
              <select
                value={addSelection}
                onChange={(e) => setAddSelection(e.target.value)}
                style={{
                  flex: 1, background: colors.field, border: `1px solid ${colors.divider}`,
                  color: colors.text, padding: '10px 12px', borderRadius: 6,
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5,
                  outline: 'none', appearance: 'none',
                  width: isMobile ? '100%' : undefined,
                }}
              >
                <option value="">Add a language…</option>
                {AVAILABLE_ADD.filter((a) => !langs.some((l) => l.code === a.code)).map((a) => (
                  <option key={a.code} value={a.code}>{a.name}</option>
                ))}
              </select>
              <button
                onClick={handleAdd}
                style={{
                  background: 'transparent', border: `1px solid ${colors.borderStrong}`,
                  color: colors.text, padding: '10px 16px', borderRadius: 6,
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 12, cursor: 'pointer',
                }}
              >
                Add
              </button>
            </div>
          )}
        </div>

        {/* Card: Default target language */}
        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: isMobile ? 16 : 24, marginBottom: 20 }}>
          <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 13 : 14.5, margin: '0 0 4px', color: colors.text }}>
            Default target language
          </h3>
          <div style={{ color: colors.textDim, fontSize: isMobile ? 11.5 : 12.5, marginBottom: 18, fontFamily: "'Space Grotesk', sans-serif" }}>
            Pre-selected when creating a new dub — can still be changed per job.
          </div>
          <select
            value={langs.find((l) => l.def)?.code || ''}
            onChange={(e) => setDefault(e.target.value)}
            style={{
              width: '100%', background: colors.field, border: `1px solid ${colors.divider}`,
              color: colors.text, padding: '12px 14px', borderRadius: 6,
              fontFamily: "'JetBrains Mono', monospace", fontSize: 13,
              outline: 'none', appearance: 'none',
            }}
          >
            {langs.filter((l) => l.active).map((l) => (
              <option key={l.code} value={l.code}>{l.name} ({l.code})</option>
            ))}
          </select>
        </div>
      </div>
    </AppShell>
  );
};

export default LanguagesPage;
