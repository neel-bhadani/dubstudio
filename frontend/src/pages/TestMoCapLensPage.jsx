import { useState, useEffect, useRef, useCallback } from 'react';
import { useTheme } from '../components/shared/ThemeContext';
import { MOCAPLENS_SERVICE_URL } from '../constants/api';
import { Button } from '../components/ui/Button';
import { GlassCard } from '../components/ui/GlassCard';

const spinnerStyle = {
  width: 18,
  height: 18,
  border: '2px solid rgba(255,255,255,0.2)',
  borderTopColor: '#00E6C3',
  borderRadius: '50%',
  animation: 'spin 0.8s linear infinite',
};

const StatusBadge = ({ online, colors }) => (
  <div style={{
    display: 'inline-flex', alignItems: 'center', gap: 8,
    padding: '6px 14px', borderRadius: 8,
    background: online ? 'rgba(74, 222, 128, 0.1)' : 'rgba(255, 77, 77, 0.1)',
    border: `1px solid ${online ? 'rgba(74, 222, 128, 0.3)' : 'rgba(255, 77, 77, 0.3)'}`,
    fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 500,
    color: online ? '#4ADE80' : '#FF4D4D',
  }}>
    <span style={{
      width: 7, height: 7, borderRadius: '50%',
      background: online ? '#4ADE80' : '#FF4D4D',
      boxShadow: `0 0 8px ${online ? 'rgba(74,222,128,0.4)' : 'rgba(255,77,77,0.4)'}`,
    }} />
    {online ? 'Service Online' : 'Service Offline'}
  </div>
);

const Collapsible = ({ label, children, colors }) => {
  const [open, setOpen] = useState(false);
  return (
    <div style={{
      border: `1px solid ${colors.divider}`, borderRadius: 6,
      marginTop: 6, overflow: 'hidden',
    }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%', padding: '6px 10px',
          background: 'rgba(255,255,255,0.02)',
          border: 'none', cursor: 'pointer',
          color: colors.textDim, fontSize: 11,
          fontFamily: "'JetBrains Mono', monospace",
          textAlign: 'left', display: 'flex', alignItems: 'center', gap: 6,
        }}
      >
        <span style={{
          display: 'inline-block', transition: 'transform 0.15s',
          transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
          fontSize: 10,
        }}>▶</span>
        {label}
      </button>
      {open && (
        <div style={{
          padding: '8px 10px',
          borderTop: `1px solid ${colors.divider}`,
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 10, lineHeight: 1.6, color: colors.textFaint,
          maxHeight: 200, overflow: 'auto',
          wordBreak: 'break-all', whiteSpace: 'pre-wrap',
        }}>
          {children}
        </div>
      )}
    </div>
  );
};

const FrameCard = ({ frame, colors }) => (
  <div style={{
    padding: 14,
    border: `1px solid ${colors.divider}`,
    borderRadius: 8,
    background: colors.surface,
  }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
      <span style={{
        fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
        color: '#00E6C3', fontWeight: 500,
      }}>
        {frame.timestamp_sec.toFixed(2)}s
      </span>
      <span style={{
        fontFamily: "'JetBrains Mono', monospace", fontSize: 11,
        color: '#ff2fb0', background: 'rgba(255,47,176,0.08)',
        padding: '2px 8px', borderRadius: 4,
      }}>
        {frame.camera_motion}
      </span>
    </div>

    {frame.characters && frame.characters.length > 0 ? frame.characters.map((char) => (
      <div key={char.character_id} style={{
        padding: 10, marginTop: 6,
        border: `1px solid ${colors.glassBorder}`, borderRadius: 6,
        background: 'rgba(255,255,255,0.015)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: 11,
            color: colors.text, fontWeight: 500,
          }}>
            {char.character_id}
          </span>
          <span style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: 11,
          }}>
            <span style={{ color: colors.textDim }}>{char.expression}</span>
            {char.expression_confidence != null && (
              <span style={{ color: '#00E6C3', marginLeft: 6 }}>
                {(char.expression_confidence * 100).toFixed(1)}%
              </span>
            )}
          </span>
        </div>

        {char.box && (
          <div style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
            color: colors.textFaint, marginBottom: 4,
          }}>
            box: [{char.box.map(v => typeof v === 'number' ? v.toFixed(1) : v).join(', ')}]
          </div>
        )}

        {char.pose_keypoints && (
          <Collapsible label={`${char.pose_keypoints.length} pose keypoints`} colors={colors}>
            {JSON.stringify(char.pose_keypoints, null, 1)}
          </Collapsible>
        )}
        {char.facial_landmarks && (
          <Collapsible label={`${char.facial_landmarks.length} facial landmarks`} colors={colors}>
            {JSON.stringify(char.facial_landmarks, null, 1)}
          </Collapsible>
        )}
      </div>
    )) : (
      <div style={{
        fontFamily: "'JetBrains Mono', monospace", fontSize: 11,
        color: colors.textFaint, fontStyle: 'italic', padding: '4px 0',
      }}>
        No characters detected
      </div>
    )}
  </div>
);

const TestMoCapLensPage = () => {
  const { colors } = useTheme();

  const [serviceOnline, setServiceOnline] = useState(null);
  const [file, setFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [showRaw, setShowRaw] = useState(false);
  const fileInputRef = useRef(null);
  const timerRef = useRef(null);

  const checkHealth = useCallback(() => {
    setServiceOnline(null);
    fetch(`${MOCAPLENS_SERVICE_URL}/health`, { signal: AbortSignal.timeout(5000) })
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(() => setServiceOnline(true))
      .catch(() => setServiceOnline(false));
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  useEffect(() => {
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  const handleAnalyze = async () => {
    if (!file) return;
    setAnalyzing(true);
    setResult(null);
    setError(null);
    setElapsed(0);
    setShowRaw(false);

    const start = Date.now();
    timerRef.current = setInterval(() => setElapsed(((Date.now() - start) / 1000).toFixed(1)), 100);

    const form = new FormData();
    form.append('file', file);

    try {
      const res = await fetch(`${MOCAPLENS_SERVICE_URL}/analyze-video-mocaplens`, {
        method: 'POST',
        body: form,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
      }
      const data = await res.json();
      setResult(data);
    } catch (err) {
      setError(err.name === 'AbortError' ? 'Request timed out' : err.message);
    } finally {
      clearInterval(timerRef.current);
      timerRef.current = null;
      setAnalyzing(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', background: colors.bg, color: colors.text,
      fontFamily: "'Space Grotesk', sans-serif",
      padding: '40px 24px', maxWidth: 860, margin: '0 auto',
    }}>
      <h1 style={{
        fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
        fontSize: 24, marginBottom: 6,
      }}>
        MoCapLens Service Test
      </h1>
      <p style={{
        color: colors.textDim, fontSize: 13, marginBottom: 32,
        fontFamily: "'JetBrains Mono', monospace",
      }}>
        Direct test against {MOCAPLENS_SERVICE_URL}
      </p>

      {/* ── Service Status ── */}
      <GlassCard style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
            textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim,
          }}>
            Service Status
          </span>
          {serviceOnline === null ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: colors.textFaint, fontSize: 12 }}>
              <div style={spinnerStyle} /> Checking...
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <StatusBadge online={serviceOnline} colors={colors} />
              <button
                onClick={checkHealth}
                style={{
                  background: 'none', border: `1px solid ${colors.divider}`,
                  color: colors.textDim, fontSize: 11, padding: '4px 10px',
                  borderRadius: 6, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace",
                }}
              >
                Refresh
              </button>
            </div>
          )}
        </div>
      </GlassCard>

      {/* ── Upload & Analyze ── */}
      <GlassCard style={{ marginBottom: 20 }}>
        <div style={{
          fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
          textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim,
          marginBottom: 14,
        }}>
          Upload Video
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => { setFile(e.target.files[0] || null); setResult(null); setError(null); }}
            style={{ display: 'none' }}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            {file ? file.name : 'Choose video file'}
          </Button>

          {file && (
            <span style={{
              fontFamily: "'JetBrains Mono', monospace", fontSize: 11,
              color: colors.textFaint,
            }}>
              {(file.size / (1024 * 1024)).toFixed(1)} MB
            </span>
          )}

          <div style={{ flex: 1 }} />

          <Button
            variant="primary"
            size="sm"
            disabled={!file || analyzing}
            onClick={handleAnalyze}
          >
            {analyzing ? (
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={spinnerStyle} />
                Analyzing ({elapsed}s)
              </span>
            ) : 'Analyze Video'}
          </Button>
        </div>

        {analyzing && (
          <div style={{
            marginTop: 14, padding: '10px 14px',
            background: 'rgba(0, 230, 195, 0.04)',
            border: `1px solid rgba(0, 230, 195, 0.15)`,
            borderRadius: 6, display: 'flex', alignItems: 'center', gap: 10,
            fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: colors.textDim,
          }}>
            <div style={spinnerStyle} />
            Processing video... {elapsed}s elapsed. This may take a while for longer videos.
          </div>
        )}

        {error && (
          <div style={{
            marginTop: 14, padding: '10px 14px',
            background: 'rgba(255, 77, 77, 0.06)',
            border: '1px solid rgba(255, 77, 77, 0.25)',
            borderRadius: 6, fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12, color: '#FF4D4D',
          }}>
            {error}
          </div>
        )}
      </GlassCard>

      {/* ── Results ── */}
      {result && (
        <>
          <GlassCard style={{ marginBottom: 14 }}>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <span style={{
                fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim,
              }}>
                Results
              </span>
              <span style={{
                fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                color: '#00E6C3',
              }}>
                {result.frame_count_analyzed} frames analyzed
                {result.frames && ` · ${result.frames.length} returned`}
              </span>
            </div>
          </GlassCard>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
            {result.frames && result.frames.map((frame, i) => (
              <FrameCard key={i} frame={frame} colors={colors} />
            ))}
          </div>

          {/* ── Raw JSON Toggle ── */}
          <GlassCard>
            <button
              onClick={() => setShowRaw(v => !v)}
              style={{
                width: '100%', background: 'none', border: 'none',
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
                fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                color: colors.textDim, textTransform: 'uppercase',
                letterSpacing: '0.08em', padding: 0,
              }}
            >
              <span style={{
                display: 'inline-block', transition: 'transform 0.15s',
                transform: showRaw ? 'rotate(90deg)' : 'rotate(0deg)',
                fontSize: 10,
              }}>▶</span>
              View Raw JSON
            </button>
            {showRaw && (
              <pre style={{
                marginTop: 14, padding: 14,
                background: 'rgba(0,0,0,0.3)', borderRadius: 6,
                border: `1px solid ${colors.divider}`,
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 10, lineHeight: 1.6, color: colors.textFaint,
                maxHeight: 500, overflow: 'auto',
                whiteSpace: 'pre-wrap', wordBreak: 'break-all',
              }}>
                {JSON.stringify(result, null, 2)}
              </pre>
            )}
          </GlassCard>
        </>
      )}
    </div>
  );
};

export default TestMoCapLensPage;
