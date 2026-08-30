import { useState, useEffect } from 'react';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import { AppShell } from '../components/layout/AppShell';
import { useIsMobile } from '../hooks/useMediaQuery';
import { voiceService } from '../services/voiceService';

const VoicesPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [voices, setVoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [showCloneForm, setShowCloneForm] = useState(false);
  const [cloneName, setCloneName] = useState('');
  const [cloneMeta, setCloneMeta] = useState('');
  const [cloneProvider, setCloneProvider] = useState('elevenlabs');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchVoices = async () => {
    setLoading(true);
    try {
      const data = await voiceService.listVoices();
      setVoices(data);
    } catch {
      showToast('Failed to load voices', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchVoices(); }, []);

  const clonedCount = voices.filter((v) => v.cloned).length;
  const presetCount = voices.filter((v) => !v.cloned).length;
  const activeCount = voices.filter((v) => v.isActive !== false).length;

  const filtered = voices.filter((v) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch = !searchQuery || (v.name || '').toLowerCase().includes(q) || (v.meta || '').toLowerCase().includes(q);
    const matchesFilter = activeFilter === 'all' || (activeFilter === 'cloned' && v.cloned) || (activeFilter === 'preset' && !v.cloned);
    return matchesSearch && matchesFilter;
  });

  const handleClone = async () => {
    if (!cloneName.trim()) { showToast('Name is required', 'error'); return; }
    try {
      await voiceService.createVoice({ name: cloneName.trim(), meta: cloneMeta.trim(), provider: cloneProvider });
      showToast('Voice cloned', 'success');
      setCloneName(''); setCloneMeta(''); setShowCloneForm(false);
      fetchVoices();
    } catch (err) { showToast(err.message || 'Failed to clone voice', 'error'); }
  };

  const handleRename = async (voice) => {
    const newName = window.prompt('Rename voice', voice.name);
    if (newName && newName !== voice.name) {
      try {
        await voiceService.renameVoice(voice._id || voice.id, newName);
        showToast('Voice renamed', 'success');
        fetchVoices();
      } catch (err) { showToast(err.message || 'Failed to rename voice', 'error'); }
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await voiceService.deleteVoice(deleteTarget._id || deleteTarget.id);
      showToast('Voice deleted', 'success');
      setDeleteTarget(null);
      fetchVoices();
    } catch (err) { showToast(err.message || 'Failed to delete voice', 'error'); }
  };

  const inputStyle = {
    width: '100%', padding: '10px 12px', background: colors.field, border: `1px solid ${colors.divider}`,
    borderRadius: 6, color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, outline: 'none', boxSizing: 'border-box',
  };

  const filterButtons = [
    { key: 'all', label: 'All', count: voices.length },
    { key: 'cloned', label: 'Cloned', count: clonedCount },
    { key: 'preset', label: 'Presets', count: presetCount },
  ];

  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 960, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        {/* Topline */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'flex-start', flexDirection: isMobile ? 'column' : 'row', marginBottom: 28, gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>
              Voices
            </h1>
            <p style={{ color: colors.textDim, fontSize: isMobile ? 12 : 13, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>
              Manage your cloned voices and browse presets available for dubbing.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexDirection: isMobile ? 'column' : 'row' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 6, padding: '9px 12px', width: isMobile ? '100%' : 220 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colors.textDim} strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search voices..." style={{ background: 'transparent', border: 'none', outline: 'none', color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, flex: 1 }} />
            </div>
            <button onClick={() => setShowCloneForm(!showCloneForm)} style={{
              background: showCloneForm ? 'transparent' : colors.accent, color: showCloneForm ? colors.textDim : '#06070A',
              border: showCloneForm ? `1px solid ${colors.divider}` : 'none', borderRadius: 6,
              padding: isMobile ? '10px 0' : '10px 18px', width: isMobile ? '100%' : 'auto',
              fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: '0.04em', textTransform: 'uppercase',
              cursor: 'pointer', fontWeight: 500,
            }}>
              {showCloneForm ? 'Cancel' : '+ Clone voice'}
            </button>
          </div>
        </div>

        {/* Stat cards */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr 1fr' : 'repeat(3, 1fr)', gap: 16, marginBottom: 28 }}>
          {[
            { label: 'Total voices', value: voices.length, delta: `${activeCount} active`, deltaColor: colors.textDim },
            { label: 'Cloned', value: clonedCount, delta: clonedCount > 0 ? 'Your custom voices' : 'None yet', deltaColor: colors.warm },
            { label: 'Presets', value: presetCount, delta: 'Built-in options', deltaColor: colors.accent },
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

        {/* Clone form */}
        {showCloneForm && (
          <div style={{ background: colors.surface, border: `1px solid ${colors.accent}`, borderRadius: 8, padding: isMobile ? 16 : 22, marginBottom: 24 }}>
            <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 13 : 14.5, margin: '0 0 14px', color: colors.text }}>Clone a voice</h3>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 6 }}>Voice name *</label>
                <input value={cloneName} onChange={(e) => setCloneName(e.target.value)} placeholder="e.g. My custom voice" style={inputStyle} />
              </div>
              <div>
                <label style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", display: 'block', marginBottom: 6 }}>Description</label>
                <input value={cloneMeta} onChange={(e) => setCloneMeta(e.target.value)} placeholder="Optional description" style={inputStyle} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <select value={cloneProvider} onChange={(e) => setCloneProvider(e.target.value)} style={{ ...inputStyle, width: isMobile ? '100%' : 180, appearance: 'none', cursor: 'pointer' }}>
                <option value="elevenlabs">ElevenLabs</option>
                <option value="openai">OpenAI</option>
              </select>
              <button onClick={handleClone} disabled={!cloneName.trim()} style={{ background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6, padding: '10px 18px', fontFamily: "'JetBrains Mono', monospace", fontSize: 12, cursor: cloneName.trim() ? 'pointer' : 'not-allowed', fontWeight: 500, opacity: cloneName.trim() ? 1 : 0.5, textTransform: 'uppercase', letterSpacing: '0.04em', flexShrink: 0 }}>Create</button>
            </div>
          </div>
        )}

        {/* Voices list panel */}
        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: isMobile ? '14px 16px' : '18px 22px', borderBottom: `1px solid ${colors.divider}`, flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 12 : 0 }}>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 14 : 15, margin: 0, color: colors.text }}>All voices</h2>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {filterButtons.map((f) => (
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
                  {f.label} {f.count > 0 ? `(${f.count})` : ''}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px 22px', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: '0.06em' }}>
              Loading voices...
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 22px' }}>
              <div style={{ color: colors.text, fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 500, marginBottom: 6 }}>
                {searchQuery || activeFilter !== 'all' ? 'No matching voices' : 'No voices yet'}
              </div>
              <div style={{ color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif", fontSize: 12.5 }}>
                {searchQuery || activeFilter !== 'all' ? 'Try adjusting your search or filter.' : 'Clone a voice to get started.'}
              </div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: isMobile ? 520 : undefined }}>
                <thead>
                  <tr>
                    {['Voice', 'Provider', 'Type', 'Created', 'Actions'].map((h) => (
                      <th key={h} style={{ textAlign: 'left', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, padding: isMobile ? '10px 14px' : '12px 22px', borderBottom: `1px solid ${colors.divider}`, fontWeight: 500, fontFamily: "'JetBrains Mono', monospace", whiteSpace: 'nowrap' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((v, idx) => {
                    const isCloned = v.cloned;
                    const isLast = idx === filtered.length - 1;
                    return (
                      <tr key={v._id || v.id} style={{ transition: 'background 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}` }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div style={{ width: 36, height: 36, borderRadius: 8, background: colors.field, border: `1px solid ${colors.divider}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>
                              🎤
                            </div>
                            <div>
                              <div style={{ color: colors.text, fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 12.5 : 13.5 }}>{v.name || 'Untitled'}</div>
                              {v.meta && <div style={{ color: colors.textDim, fontSize: 11, marginTop: 2, fontFamily: "'Space Grotesk', sans-serif", maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.meta}</div>}
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: 12, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                          {v.provider || 'elevenlabs'}
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}` }}>
                          <span style={{ fontSize: 10.5, padding: '3px 9px', borderRadius: 20, border: `1px solid ${isCloned ? colors.warm : colors.accent}`, color: isCloned ? colors.warm : colors.accent, background: isCloned ? colors.warmDim : colors.accentDim, fontFamily: "'JetBrains Mono', monospace" }}>
                            {isCloned ? 'Cloned' : 'Preset'}
                          </span>
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}`, fontSize: 11, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                          {formatTimeAgo(v.createdAt)}
                        </td>
                        <td style={{ padding: isMobile ? '12px 14px' : '16px 22px', borderBottom: isLast ? 'none' : `1px solid ${colors.divider}` }}>
                          <div style={{ display: 'flex', gap: 8 }}>
                            {isCloned && (
                              <button onClick={() => handleRename(v)} style={{ fontSize: 10.5, padding: '5px 10px', borderRadius: 5, border: `1px solid ${colors.borderStrong}`, background: 'transparent', color: colors.textDim, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Rename</button>
                            )}
                            {isCloned && (
                              <button onClick={() => setDeleteTarget(v)} style={{ fontSize: 10.5, padding: '5px 10px', borderRadius: 5, border: `1px solid ${colors.error}`, background: 'transparent', color: colors.error, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Delete</button>
                            )}
                          </div>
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

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} onClick={() => setDeleteTarget(null)}>
          <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: 24, maxWidth: 380, width: '90%' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 15, margin: '0 0 6px', color: colors.text }}>Delete voice</h3>
            <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 13, color: colors.textDim, margin: '0 0 20px', lineHeight: 1.5 }}>
              Are you sure you want to delete "{deleteTarget.name}"? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => setDeleteTarget(null)} style={{ padding: '8px 16px', borderRadius: 6, border: `1px solid ${colors.divider}`, background: 'transparent', color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, cursor: 'pointer' }}>Cancel</button>
              <button onClick={handleDelete} style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: colors.error, color: '#fff', fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, cursor: 'pointer', fontWeight: 500 }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};

export default VoicesPage;
