import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import { useIsMobile } from '../hooks/useMediaQuery';
import { AppShell } from '../components/layout/AppShell';
import { jobService } from '../services/jobService';
import { voiceService } from '../services/voiceService';
import { languageService } from '../services/languageService';

const NewDubPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const fileInputRef = useRef(null);

  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [language, setLanguage] = useState('');
  const [voice, setVoice] = useState('auto');
  const [lipSync, setLipSync] = useState(true);
  const [preserveBg, setPreserveBg] = useState(true);
  const [notify, setNotify] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [languages, setLanguages] = useState([]);
  const [voices, setVoices] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [langData, voiceData] = await Promise.all([
          languageService.listLanguages(),
          voiceService.listVoices(),
        ]);
        setLanguages(
          langData
            .filter((l) => l.active)
            .map((l) => ({ label: l.name, value: l.code }))
        );
        setVoices(
          voiceData.map((v) => ({
            id: v.name.toLowerCase().split(' ')[0],
            name: v.name,
            meta: v.meta,
            provider: v.provider,
            icon: v.cloned ? '◉' : '▶',
          }))
        );
      } catch (err) {
        showToast('Failed to load languages or voices', 'error');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleFile = (f) => { if (f) setFile(f); };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  const handleSubmit = async () => {
    if (!file) { showToast('Please select a file', 'error'); return; }
    if (!language) { showToast('Please select a target language', 'error'); return; }
    setSubmitting(true);
    try {
      await jobService.upload({
        file,
        title: file.name.replace(/\.[^.]+$/, ''),
        showName: '',
        language,
        voiceProfile: voice,
      });
      showToast('Dub queued successfully', 'success');
      navigate('/jobs');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveDraft = () => {
    showToast('Draft saved', 'success');
  };

  const formatSize = (bytes) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const canGoToStep = (n) => {
    if (n <= step) return true;
    if (n === 2) return !!file;
    if (n === 3) return !!file && !!language;
    return false;
  };

  const goToStep = (n) => {
    if (!canGoToStep(n)) {
      if (n === 2 && !file) showToast('Please upload a source video first', 'error');
      if (n === 3 && !language) showToast('Please select a target language first', 'error');
      return;
    }
    setStep(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const stepDefs = [
    { num: 1, label: 'Upload' },
    { num: 2, label: 'Language & voice' },
    { num: 3, label: 'Options' },
  ];

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 760, width: '100%', padding: isMobile ? '20px 16px 40px' : '40px 48px 64px' }}>
        {/* Topline */}
          <div style={{ marginBottom: 28 }}>
            <div style={{ fontSize: 11.5, color: colors.textDim, marginBottom: 10, letterSpacing: '0.03em', fontFamily: "'JetBrains Mono', monospace" }}>
              Dashboard / <span style={{ color: colors.accent }}>New dub</span>
            </div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 24, margin: 0, color: colors.text }}>
              Start a new dub
            </h1>
            <p style={{ color: colors.textDim, fontSize: 13, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>
              Upload a source video, choose a target language and voice, then queue it into the pipeline.
            </p>
          </div>

          {/* Steps indicator */}
          <div style={{ display: 'flex', gap: 0, marginBottom: 32 }}>
            {stepDefs.map((s) => {
              const active = s.num === step;
              const done = s.num < step;
              const locked = !canGoToStep(s.num);
              return (
                <div
                  key={s.num}
                  onClick={() => goToStep(s.num)}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', gap: 10,
                    paddingBottom: 14, cursor: locked ? 'not-allowed' : 'pointer',
                    borderBottom: `2px solid ${active ? colors.accent : colors.divider}`,
                    color: active ? colors.text : colors.textDim,
                    opacity: locked && !done ? 0.4 : 1,
                    fontSize: isMobile ? 10.5 : 12, fontFamily: "'Space Grotesk', sans-serif",
                  }}
                >
                  <div style={{
                    width: 22, height: 22, borderRadius: '50%',
                    border: `1px solid ${active ? colors.accent : done ? colors.accent : colors.borderStrong}`,
                    background: active ? colors.accent : done ? colors.accentDim : 'transparent',
                    color: active ? '#06070A' : done ? colors.accent : colors.textDim,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, flexShrink: 0,
                    fontFamily: "'JetBrains Mono', monospace",
                  }}>
                    {done ? '✓' : s.num}
                  </div>
                  {s.label}
                </div>
              );
            })}
          </div>

          {/* Step 1: Source video */}
          {step === 1 && (
            <div>
              <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: 28, marginBottom: 20 }}>
                <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 15, margin: '0 0 4px', color: colors.text }}>Source video</h3>
                <div style={{ color: colors.textDim, fontSize: 12.5, marginBottom: 20, fontFamily: "'Space Grotesk', sans-serif" }}>
                  MP4, MOV, or MKV — up to 4 GB.
                </div>

                {!file ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={handleDrop}
                    style={{
                      border: `1.5px dashed ${dragging ? colors.accent : colors.borderStrong}`,
                      borderRadius: 8, padding: '48px 20px', textAlign: 'center',
                      cursor: 'pointer', transition: 'border-color 0.2s, background 0.2s',
                      background: dragging ? colors.accentDim : 'transparent',
                    }}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="video/*"
                      style={{ display: 'none' }}
                      onChange={(e) => { if (e.target.files[0]) handleFile(e.target.files[0]); }}
                    />
                    <div style={{ fontSize: 26, color: colors.accent, marginBottom: 12 }}>⬆</div>
                    <div style={{ fontSize: 13.5, marginBottom: 6, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                      Drag and drop a video, or click to browse
                    </div>
                    <div style={{ fontSize: 11.5, color: colors.textDim, fontFamily: "'Space Grotesk', sans-serif" }}>
                      MP4, MOV, or MKV — up to 4 GB.
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: '14px 18px', marginTop: 16 }}>
                    <div style={{ width: 52, height: 34, borderRadius: 4, background: colors.field, border: `1px solid ${colors.divider}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.accent, fontSize: 12, flexShrink: 0 }}>
                      ▶
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>{file.name}</div>
                      <div style={{ fontSize: 11, color: colors.textDim, marginTop: 3, fontFamily: "'JetBrains Mono', monospace" }}>{formatSize(file.size)}</div>
                    </div>
                    <div onClick={() => setFile(null)} style={{ color: colors.textDim, cursor: 'pointer', fontSize: 16, padding: 4 }}>
                      ✕
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 8, marginBottom: isMobile ? 24 : 40 }}>
                <span></span>
                <button
                  onClick={() => goToStep(2)}
                  style={{
                    background: colors.accent, color: '#06070A', border: 'none',
                    padding: '12px 24px', borderRadius: 6,
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5,
                    letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  Next: Language & voice →
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Language & voice */}
          {step === 2 && (
            <div>
              {loading ? (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '60px 0' }}>
                  <div style={{ color: colors.textDim, fontSize: 13, fontFamily: "'Space Grotesk', sans-serif" }}>Loading options…</div>
                </div>
              ) : (
                <>
                  <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: 28, marginBottom: 20 }}>
                    <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 15, margin: '0 0 4px', color: colors.text }}>Target language</h3>
                    <div style={{ color: colors.textDim, fontSize: 12.5, marginBottom: 20, fontFamily: "'Space Grotesk', sans-serif" }}>
                      Choose one — you can queue additional languages for the same source later.
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 10, marginTop: 4 }}>
                      {languages.map((lang) => {
                        const sel = language === lang.value;
                        return (
                          <div
                            key={lang.value}
                            onClick={() => setLanguage(lang.value)}
                            style={{
                              border: `1px solid ${sel ? colors.accent : colors.divider}`,
                              borderRadius: 6, padding: '10px 8px', textAlign: 'center',
                              fontSize: 12, cursor: 'pointer',
                              color: sel ? colors.accent : colors.textDim,
                              background: sel ? colors.accentDim : 'transparent',
                              transition: 'border-color 0.15s, color 0.15s, background 0.15s',
                              fontFamily: "'Space Grotesk', sans-serif",
                            }}
                          >
                            {lang.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: 28, marginBottom: 20 }}>
                    <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 15, margin: '0 0 4px', color: colors.text }}>Voice</h3>
                    <div style={{ color: colors.textDim, fontSize: 12.5, marginBottom: 20, fontFamily: "'Space Grotesk', sans-serif" }}>
                      Match the original speaker, or pick a voice manually.
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6 }}>
                      {voices.map((v) => {
                        const sel = voice === v.id;
                        return (
                          <div
                            key={v.id}
                            onClick={() => setVoice(v.id)}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 14,
                              border: `1px solid ${sel ? colors.warm : colors.divider}`,
                              borderRadius: 8, padding: '12px 14px',
                              cursor: 'pointer',
                              background: sel ? colors.warmDim : 'transparent',
                              transition: 'border-color 0.15s',
                            }}
                          >
                            <div style={{
                              width: 30, height: 30, borderRadius: '50%',
                              background: colors.field, border: `1px solid ${colors.borderStrong}`,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 11, flexShrink: 0, color: colors.textDim,
                            }}>
                              {v.icon}
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>{v.name}</div>
                              <div style={{ fontSize: 11, color: colors.textDim, marginTop: 2, fontFamily: "'Space Grotesk', sans-serif" }}>{v.meta}</div>
                            </div>
                            <input type="radio" name="voice" checked={sel} readOnly style={{ accentColor: colors.warm }} />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 8, marginBottom: isMobile ? 24 : 40 }}>
                <button
                  onClick={() => goToStep(1)}
                  style={{
                    background: 'transparent', border: `1px solid ${colors.divider}`,
                    color: colors.textDim, padding: '12px 20px', borderRadius: 6,
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, cursor: 'pointer',
                  }}
                >
                  ← Back
                </button>
                <button
                  onClick={() => goToStep(3)}
                  style={{
                    background: colors.accent, color: '#06070A', border: 'none',
                    padding: '12px 24px', borderRadius: 6,
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5,
                    letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  Next: Options →
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Options */}
          {step === 3 && (
            <div>
              <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, padding: 28, marginBottom: 20 }}>
                <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500, fontSize: 15, margin: '0 0 4px', color: colors.text }}>Options</h3>
                {[
                  { label: 'Lip-sync', sub: 'Reshape mouth movement to match the dubbed audio', value: lipSync, onChange: setLipSync },
                  { label: 'Preserve background score & effects', sub: 'Keep the separated music/fx stem in the final mux', value: preserveBg, onChange: setPreserveBg },
                  { label: 'Notify on completion', sub: 'Email when the job finishes all 7 stages', value: notify, onChange: setNotify },
                ].map((opt, i, arr) => (
                  <div key={opt.label} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '14px 0',
                    borderBottom: i < arr.length - 1 ? `1px solid ${colors.divider}` : 'none',
                  }}>
                    <div>
                      <div style={{ fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>{opt.label}</div>
                      <div style={{ fontSize: 11.5, color: colors.textDim, marginTop: 2, fontFamily: "'Space Grotesk', sans-serif" }}>{opt.sub}</div>
                    </div>
                    <div
                      onClick={() => opt.onChange(!opt.value)}
                      style={{
                        position: 'relative', width: 38, height: 22, flexShrink: 0,
                        borderRadius: 22, cursor: 'pointer',
                        background: opt.value ? colors.accentDim : colors.field,
                        border: `1px solid ${opt.value ? colors.accent : colors.borderStrong}`,
                        transition: 'background 0.2s, border-color 0.2s',
                      }}
                    >
                      <div style={{
                        position: 'absolute', width: 16, height: 16, left: opt.value ? 19 : 2, top: 2,
                        borderRadius: '50%', transition: 'transform 0.2s, background 0.2s',
                        background: opt.value ? colors.accent : colors.textDim,
                      }} />
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 8, marginBottom: isMobile ? 24 : 40 }}>
                <button
                  onClick={() => goToStep(2)}
                  style={{
                    background: 'transparent', border: `1px solid ${colors.divider}`,
                    color: colors.textDim, padding: '12px 20px', borderRadius: 6,
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, cursor: 'pointer',
                  }}
                >
                  ← Back
                </button>
                <div style={{ display: 'flex', gap: 12 }}>
                  <button
                    onClick={handleSaveDraft}
                    style={{
                      background: 'transparent', border: `1px solid ${colors.divider}`,
                      color: colors.textDim, padding: '12px 20px', borderRadius: 6,
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, cursor: 'pointer',
                    }}
                  >
                    Save as draft
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    style={{
                      background: colors.accent, color: '#06070A', border: 'none',
                      padding: '12px 24px', borderRadius: 6,
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5,
                      letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 500,
                      cursor: submitting ? 'wait' : 'pointer',
                      opacity: submitting ? 0.7 : 1,
                    }}
                  >
                    {submitting ? 'Queuing...' : 'Queue dub →'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
    </AppShell>
  );
};

export default NewDubPage;
