import { useState, useEffect } from 'react';
import { useTheme } from '../components/shared/ThemeContext';
import { AppShell } from '../components/layout/AppShell';
import { useIsMobile } from '../hooks/useMediaQuery';
import { voiceService } from '../services/voiceService';

const MiniWaveform = ({ seed, accent }) => {
  const bars = [];
  const safeSeed = Number(seed) || 0;
  for (let i = 0; i < 28; i++) {
    const h = 6 + Math.abs(Math.sin(i * 0.6 + safeSeed)) * 26;
    bars.push(h);
  }
  return (
    <div style={{ height: 34, display: 'flex', alignItems: 'center', gap: 2, marginBottom: 14 }}>
      {bars.map((h, i) => (
        <div key={i} style={{ width: 3, height: h, background: accent, borderRadius: 2, opacity: 0.7 }} />
      ))}
    </div>
  );
};

const VoicesPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const isMobile = useIsMobile();
  const [voices, setVoices] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchVoices = async () => {
    setLoading(true);
    try {
      const data = await voiceService.listVoices();
      setVoices(data);
    } catch (err) {
      console.error('Failed to fetch voices:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVoices();
  }, []);

  const clonedVoices = voices.filter((v) => v.cloned === true);
  const presetVoices = voices.filter((v) => v.cloned === false);

  const handleRename = async (voice) => {
    const newName = window.prompt('Rename voice', voice.name);
    if (newName && newName !== voice.name) {
      try {
        await voiceService.renameVoice(voice.id, newName);
        fetchVoices();
      } catch (err) {
        console.error('Failed to rename voice:', err);
      }
    }
  };

  const voiceCardStyle = {
    background: colors.surface,
    border: `1px solid ${colors.divider}`,
    borderRadius: 8,
    padding: isMobile ? 14 : 20,
  };

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 960, width: '100%', padding: isMobile ? '0 12px' : '0 0' }}>
        {/* Topline */}
        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'flex-start', marginBottom: isMobile ? 20 : 28, flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, color: colors.text, margin: 0 }}>
              Voices
            </h1>
            <p style={{ color: colors.textDim, fontSize: isMobile ? 12 : 13, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>
              Cloned voices and preset options available for dubbing.
            </p>
          </div>
          <button
            style={{
              background: colors.accent, color: '#06070A', border: 'none', borderRadius: 6,
              padding: isMobile ? '10px 16px' : '11px 18px', fontFamily: "'JetBrains Mono', monospace", fontSize: isMobile ? 11.5 : 12.5,
              textTransform: 'uppercase', letterSpacing: '0.04em', cursor: 'pointer', fontWeight: 500, width: isMobile ? '100%' : 'auto',
            }}
          >
            + Clone a voice
          </button>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 200, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif", fontSize: 14 }}>
            Loading voices...
          </div>
        ) : (
          <>
            {/* Cloned voices */}
            <div style={{ fontSize: isMobile ? 10 : 11, textTransform: 'uppercase', letterSpacing: '0.1em', color: colors.textDim, margin: '0 0 14px', fontFamily: "'JetBrains Mono', monospace" }}>
              Your cloned voices
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 16, marginBottom: isMobile ? 28 : 36 }}>
              {clonedVoices.map((v, i) => (
                <div key={v.id || `cloned-${i}`} style={voiceCardStyle}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                    <div style={{
                      width: isMobile ? 34 : 38, height: isMobile ? 34 : 38, borderRadius: '50%', background: colors.field,
                      border: `1px solid ${colors.borderStrong}`, display: 'flex', alignItems: 'center',
                      justifyContent: 'center', fontSize: isMobile ? 12 : 13, cursor: 'pointer', color: colors.accent,
                    }}>▶</div>
                    <span style={{
                      fontSize: isMobile ? 9 : 10, padding: '4px 9px', borderRadius: 20,
                      border: `1px solid ${colors.warm}`, color: colors.warm,
                      background: colors.warmDim, fontFamily: "'Space Grotesk', sans-serif",
                    }}>Cloned</span>
                  </div>
                  <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 14 : 15, color: colors.text, marginBottom: 4 }}>
                    {v.name}
                  </div>
                  <div style={{ fontSize: isMobile ? 11 : 11.5, color: colors.textDim, marginBottom: 16, fontFamily: "'Space Grotesk', sans-serif" }}>
                    {v.meta}
                  </div>
                  <MiniWaveform seed={v.id} accent={colors.accent} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: isMobile ? 11 : 11.5, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>
                    <span>{v.provider}</span>
                    <span style={{ color: colors.accent, cursor: 'pointer' }} onClick={() => handleRename(v)}>Rename</span>
                  </div>
                </div>
              ))}
              {/* Add card */}
              <div style={{
                border: `1.5px dashed ${colors.borderStrong}`, borderRadius: 8,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                color: colors.textDim, fontSize: isMobile ? 12 : 13, cursor: 'pointer', padding: isMobile ? '28px 20px' : '40px 20px',
                transition: 'border-color 0.2s, color 0.2s',
                fontFamily: "'Space Grotesk', sans-serif",
              }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.accent; e.currentTarget.style.color = colors.accent; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.borderStrong; e.currentTarget.style.color = colors.textDim; }}
              >
                <div style={{ fontSize: isMobile ? 20 : 22, marginBottom: 8 }}>+</div>
                Clone a new voice
              </div>
            </div>

            {/* Preset voices */}
            <div style={{ fontSize: isMobile ? 10 : 11, textTransform: 'uppercase', letterSpacing: '0.1em', color: colors.textDim, margin: '0 0 14px', fontFamily: "'JetBrains Mono', monospace" }}>
              Preset voices
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 16 }}>
              {presetVoices.map((v, i) => (
                <div key={v.id || `preset-${i}`} style={voiceCardStyle}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                    <div style={{
                      width: isMobile ? 34 : 38, height: isMobile ? 34 : 38, borderRadius: '50%', background: colors.field,
                      border: `1px solid ${colors.borderStrong}`, display: 'flex', alignItems: 'center',
                      justifyContent: 'center', fontSize: isMobile ? 12 : 13, cursor: 'pointer', color: colors.accent,
                    }}>▶</div>
                    <span style={{
                      fontSize: isMobile ? 9 : 10, padding: '4px 9px', borderRadius: 20,
                      border: `1px solid ${colors.borderStrong}`, color: colors.textDim,
                      fontFamily: "'Space Grotesk', sans-serif",
                    }}>{v.provider}</span>
                  </div>
                  <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: isMobile ? 14 : 15, color: colors.text, marginBottom: 4 }}>
                    {v.name}
                  </div>
                  <div style={{ fontSize: isMobile ? 11 : 11.5, color: colors.textDim, marginBottom: 16, fontFamily: "'Space Grotesk', sans-serif" }}>
                    {v.meta}
                  </div>
                  <MiniWaveform seed={v.id} accent={colors.accent} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: isMobile ? 11 : 11.5, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>
                    <span>{v.provider}</span>
                    <span style={{ color: colors.accent, cursor: 'pointer' }}>Preview</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
};

export default VoicesPage;
