import { useState, useRef } from 'react';
import { useTheme } from '../components/shared/ThemeContext';
import { API_BASE } from '../constants/api';

const TestVantagePage = () => {
  const { colors } = useTheme();
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleFileChange = (e) => {
    const f = e.target.files?.[0];
    if (f) {
      setFile(f);
      setResult(null);
      setError('');
    }
  };

  const handleAnalyze = async () => {
    if (!file) return;
    const token = localStorage.getItem('token');
    if (!token) {
      setError('No auth token found. Please log in first.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('video', file);

      const res = await fetch(`${API_BASE}/vantage/analyze-video`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Analysis failed');
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%', padding: '13px 14px', background: '#14161A',
    border: `1px solid ${colors.glassBorder}`, borderRadius: 6,
    color: colors.text, fontFamily: "'JetBrains Mono', monospace",
    fontSize: 13.5, outline: 'none', transition: 'border-color 0.2s',
    boxSizing: 'border-box',
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 40,
    }}>
      <div style={{ width: '100%', maxWidth: 520 }}>
        <div style={{
          fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
          fontSize: 24, marginBottom: 6,
        }}>
          Vantage-2 Video Test
        </div>
        <div style={{ color: colors.textDim, fontSize: 13, marginBottom: 28 }}>
          Upload a video to detect faces and estimate ages per character.
        </div>

        <div style={{ marginBottom: 18 }}>
          <label style={{
            display: 'block', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase',
            color: colors.textDim, marginBottom: 8, fontFamily: "'JetBrains Mono', monospace",
          }}>Video File</label>
          <input
            ref={fileRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/x-matroska"
            onChange={handleFileChange}
            style={inputStyle}
          />
        </div>

        {file && (
          <div style={{
            fontSize: 12, color: colors.textDim, marginBottom: 18,
            fontFamily: "'JetBrains Mono', monospace",
          }}>
            {file.name} ({(file.size / (1024 * 1024)).toFixed(1)} MB)
          </div>
        )}

        <button
          onClick={handleAnalyze}
          disabled={!file || loading}
          style={{
            width: '100%', padding: '14px 0', background: colors.accent,
            color: '#06070A', border: 'none', borderRadius: 6,
            fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5,
            letterSpacing: '0.08em', textTransform: 'uppercase',
            cursor: !file || loading ? 'not-allowed' : 'pointer',
            fontWeight: 500, opacity: !file || loading ? 0.5 : 1,
            transition: 'opacity .2s',
          }}
        >
          {loading ? 'Analyzing...' : 'Analyze'}
        </button>

        {error && (
          <div style={{
            marginTop: 16, fontSize: 12.5, color: '#FF4D4D', lineHeight: 1.5,
          }}>{error}</div>
        )}

        {result && (
          <div style={{ marginTop: 28 }}>
            <div style={{
              fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase',
              color: colors.textDim, marginBottom: 12,
              fontFamily: "'JetBrains Mono', monospace",
            }}>
              Result — {result.characters_detected} character{result.characters_detected !== 1 ? 's' : ''} detected
            </div>

            {result.characters_detected === 0 ? (
              <div style={{
                padding: 16, border: `1px solid ${colors.glassBorder}`, borderRadius: 6,
                fontSize: 13, color: colors.textDim,
              }}>
                No faces detected in this video.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {result.characters.map((c) => (
                  <div key={c.character_id} style={{
                    padding: 16, border: `1px solid ${colors.glassBorder}`, borderRadius: 6,
                    background: '#14161A',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span style={{
                        fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600, fontSize: 14,
                      }}>{c.character_id}</span>
                      <span style={{
                        fontFamily: "'JetBrains Mono', monospace", fontSize: 13,
                        color: colors.accent,
                      }}>~{c.estimated_age} yrs</span>
                    </div>
                    <div style={{
                      display: 'flex', gap: 16, fontSize: 11, color: colors.textDim,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}>
                      <span>{c.first_appearance_sec}s – {c.last_appearance_sec}s</span>
                      <span>{c.appearances_count} frame{c.appearances_count !== 1 ? 's' : ''}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default TestVantagePage;
