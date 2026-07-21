import { useState, useRef, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from './components/shared/ThemeContext';
import { authService } from './services/authService';
import { useAuth } from './hooks/useAuth';
import { useToast } from './components/shared/Toast';
import { NotificationProvider } from './components/shared/NotificationContext';
import BackgroundLayer from './effects/BackgroundLayer';
import CustomCursor from './components/ui/CustomCursor';
import MainPage from './components/blindsight/MainPage';
import HomePage from './components/blindsight/HomePage';
import AboutPage from './components/blindsight/AboutPage';
import ProductPage from './components/blindsight/ProductPage';
import PricingPage from './components/blindsight/PricingPage';
import ContactPage from './components/blindsight/ContactPage';
import MemoryDetailPage from './components/blindsight/MemoryDetailPage';
import TestBackgroundPage from './pages/TestBackgroundPage';
import TestVantagePage from './pages/TestVantagePage';
import PipelinePage from './components/pipeline/PipelinePage';
import SettingsPage from './pages/SettingsPage';
import BillingPage from './pages/BillingPage';
import VideoPlayerPage from './pages/VideoPlayerPage';
import DashboardPage from './pages/DashboardPage';
import NewDubPage from './pages/NewDubPage';
import JobsPage from './pages/JobsPage';
import JobDetailPage from './pages/JobDetailPage';
import VoicesPage from './pages/VoicesPage';
import LanguagesPage from './pages/LanguagesPage';
import WatchPage from './pages/WatchPage';
import VideoGeneratorPage from './pages/VideoGeneratorPage';
import MusicGeneratorPage from './pages/MusicGeneratorPage';
import { AppShell } from './components/layout/AppShell';
import ProtectedRoute from './components/ProtectedRoute';
import AdminProtectedRoute from './components/AdminProtectedRoute';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminJobsPage from './pages/admin/AdminJobsPage';
import AdminPlansPage from './pages/admin/AdminPlansPage';
import AdminSubscriptionsPage from './pages/admin/AdminSubscriptionsPage';
import AdminInvoicesPage from './pages/admin/AdminInvoicesPage';
import AdminVoicesPage from './pages/admin/AdminVoicesPage';
import AdminLanguagesPage from './pages/admin/AdminLanguagesPage';
import AdminChatPage from './pages/admin/AdminChatPage';
import ChatPage from './pages/ChatPage';

const pageVariants = {
  initial: { opacity: 0, y: 20 },
  in: { opacity: 1, y: 0 },
  out: { opacity: 0, y: -20 },
};

const pageTransition = {
  type: 'tween',
  ease: 'anticipate',
  duration: 0.3,
};

const AnimatedPage = ({ children }) => (
  <motion.div
    initial="initial"
    animate="in"
    exit="out"
    variants={pageVariants}
    transition={pageTransition}
    style={{ minHeight: '100vh' }}
  >
    {children}
  </motion.div>
);

const TTSBackground = ({ width, height }) => {
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let W, H;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      W = rect.width;
      H = rect.height;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const CYAN = '#00E6C3';
    const WARM = 'rgba(255,61,138,0.7)';
    const start = performance.now();

    const draw = () => {
      const t = (performance.now() - start) / 1000;
      const w = W, h = H;
      ctx.clearRect(0, 0, w, h);

      const bars = 60, bw = w / bars;
      for (let i = 0; i < bars; i++) {
        const n = Math.sin(i * 0.35 + t * 1.6) * 0.5 + 0.5;
        const bh = n * h * 0.35 * Math.abs(Math.sin(i * 0.12 + t * 0.8));
        ctx.fillStyle = i % 9 === 0 ? WARM : CYAN;
        ctx.globalAlpha = 0.12 + n * 0.35;
        ctx.fillRect(i * bw + 1, h * 0.5 - bh / 2, bw - 2, bh);
      }
      ctx.globalAlpha = 1;

      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 2 * dpr;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let x = 0; x < w; x += 3) {
        const y = h * 0.5 + Math.sin(x * 0.01 + t * 1.4) * h * 0.08 + Math.sin(x * 0.03 + t * 2.2) * h * 0.03;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animRef.current);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute', inset: 0, width: '100%', height: '100%',
        opacity: 0.9,
      }}
    />
  );
};

const AuthField = ({ label, children }) => {
  const { colors } = useTheme();
  return (
    <div style={{ marginBottom: 18 }}>
      <label style={{
        display: 'block', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase',
        color: colors.textDim, marginBottom: 8, fontFamily: "'JetBrains Mono', monospace",
      }}>{label}</label>
      {children}
    </div>
  );
};

const AuthInput = ({ value, onChange, type = 'text', placeholder }) => {
  const { colors } = useTheme();
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      type={type}
      placeholder={placeholder}
      style={{
        width: '100%', padding: '13px 14px', background: '#14161A',
        border: `1px solid ${colors.glassBorder}`, borderRadius: 6,
        color: colors.text, fontFamily: "'JetBrains Mono', monospace",
        fontSize: 13.5, outline: 'none', transition: 'border-color 0.2s',
      }}
      onFocus={(e) => { e.currentTarget.style.borderColor = colors.accent; }}
      onBlur={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; }}
    />
  );
};

const STAGES = ['Separation', 'Transcription', 'Translation', 'Voice match', 'Synthesis', 'Lip-sync', 'Mux'];

const AuthPage = ({ onLoginSuccess }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState(() => location.pathname === '/signup' ? 'Sign Up' : 'Sign In');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 860);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 860);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isLogin = tab === 'Sign In';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isLogin) {
      if (!identifier.trim() || !password) {
        setError('Please enter your email/username and password.');
        return;
      }
      setLoading(true);
      try {
        const user = await authService.login({ identifier: identifier.trim(), password });
        showToast('Signed in successfully', 'success');
        onLoginSuccess?.(user);
        navigate('/dashboard');
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    } else {
      if (!firstName.trim() || !lastName.trim() || !username.trim() || !email.trim() || !signupPassword || !confirmPassword) {
        setError('Please fill in all fields.');
        return;
      }
      if (signupPassword !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        await authService.register({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          username: username.trim(),
          email: email.trim(),
          password: signupPassword,
        });
        showToast('Account created. Please sign in.', 'success');
        setTab('Sign In');
        setError('Account created. Please sign in.');
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.15fr 1fr', minHeight: '100vh' }}>
      {/* LEFT: brand + waveform */}
      <div style={{
        position: 'relative', display: 'flex', flexDirection: 'column',
        justifyContent: 'space-between', padding: isMobile ? 24 : 48, overflow: 'hidden',
        borderRight: isMobile ? 'none' : `1px solid ${colors.glassBorder}`,
        minHeight: isMobile ? 280 : undefined,
      }}>
        <TTSBackground />
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(180deg, rgba(6,7,10,0.2) 0%, rgba(6,7,10,0.55) 60%, rgba(6,7,10,0.92) 100%)',
        }} />

        <div style={{ position: 'relative', zIndex: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 30, height: 30, borderRadius: 6, background: colors.accent,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
              color: '#06070A', fontSize: 14, flexShrink: 0,
            }}>D</div>
            <div style={{
              fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
              fontSize: 16, letterSpacing: '0.01em',
            }}>DUB<span style={{ color: colors.accent }}>//</span>STUDIO</div>
          </div>
        </div>

        <div style={{ position: 'relative', zIndex: 2 }}>
          <div style={{
            fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase',
            color: colors.textDim, marginBottom: 14,
            fontFamily: "'JetBrains Mono', monospace",
          }}>
            AI dubbing pipeline <span style={{ color: colors.accent }}>/</span> 07 stages
          </div>
          <div style={{
            fontFamily: "'Space Grotesk', sans-serif", fontWeight: 500,
            fontSize: 'clamp(26px, 3.4vw, 38px)', lineHeight: 1.15,
            maxWidth: '16ch', marginBottom: 20,
          }}>
            One video in. Every language out.
          </div>
          <div style={{
            color: colors.textDim, fontSize: 13.5, lineHeight: 1.7,
            maxWidth: '38ch',
          }}>
            Separation, transcription, translation, voice matching, synthesis, lip-sync, and final mux — run automatically on every upload.
          </div>
          <div style={{
            display: 'flex', gap: 18, marginTop: 32, fontSize: 10.5,
            color: colors.textDim, letterSpacing: '0.06em', textTransform: 'uppercase',
            flexWrap: 'wrap', fontFamily: "'Space Grotesk', sans-serif",
          }}>
            {STAGES.map((s) => (
              <span key={s} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{
                  width: 5, height: 5, borderRadius: '50%', background: colors.accent,
                  display: 'inline-block',
                }} />
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* RIGHT: form */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: isMobile ? '32px 24px' : 48 }}>
        <div style={{ width: '100%', maxWidth: 380 }}>
          <div style={{
            display: 'flex', border: `1px solid ${colors.glassBorder}`,
            borderRadius: 8, overflow: 'hidden', marginBottom: 32,
          }}>
            {['Sign In', 'Sign Up'].map((t) => {
              const active = tab === t;
              return (
                <button
                  key={t}
                  onClick={() => { setTab(t); setError(''); }}
                  style={{
                    flex: 1, padding: '12px 0', background: active ? colors.accent : 'transparent',
                    border: 'none', color: active ? '#06070A' : colors.textDim,
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                    letterSpacing: '0.06em', textTransform: 'uppercase',
                    cursor: 'pointer', transition: 'color .2s, background .2s',
                    fontWeight: 500,
                  }}
                >{t}</button>
              );
            })}
          </div>

          {isLogin ? (
            <>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 24, marginBottom: 6 }}>
                Welcome back
              </div>
              <div style={{ color: colors.textDim, fontSize: 13, marginBottom: 28 }}>
                Log in to continue your dubbing runs.
              </div>

              <form onSubmit={handleSubmit}>
                <AuthField label="Email">
                  <AuthInput value={identifier} onChange={setIdentifier} placeholder="you@studio.com" />
                </AuthField>
                <AuthField label="Password">
                  <AuthInput value={password} onChange={setPassword} type="password" placeholder="••••••••" />
                </AuthField>

                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  fontSize: 12, color: colors.textDim, marginBottom: 24,
                }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox" checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      style={{ accentColor: colors.accent, width: 14, height: 14 }}
                    />
                    Remember me
                  </label>
                  <a href="#" style={{ color: colors.accent, textDecoration: 'none' }}>Forgot password?</a>
                </div>

                {error && (
                  <div style={{
                    fontSize: 12.5, color: error.includes('created') ? '#4ADE80' : '#FF4D4D',
                    marginBottom: 16, lineHeight: 1.5,
                  }}>{error}</div>
                )}

                <button type="submit" disabled={loading} style={{
                  width: '100%', padding: '14px 0', background: colors.accent,
                  color: '#06070A', border: 'none', borderRadius: 6,
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5,
                  letterSpacing: '0.08em', textTransform: 'uppercase',
                  cursor: loading ? 'wait' : 'pointer', fontWeight: 500,
                  opacity: loading ? 0.7 : 1, transition: 'opacity .2s',
                }}>
                  {loading ? 'Processing...' : 'Log in'}
                </button>
              </form>

              <div style={{
                display: 'flex', alignItems: 'center', gap: 12, margin: '26px 0',
                color: colors.textDim, fontSize: 11, textTransform: 'uppercase',
                letterSpacing: '0.08em',
              }}>
                <div style={{ flex: 1, height: 1, background: colors.glassBorder }} />
                or
                <div style={{ flex: 1, height: 1, background: colors.glassBorder }} />
              </div>

              <div style={{ display: 'flex', gap: 12 }}>
                <button type="button" style={{
                  flex: 1, padding: '11px 0', background: '#14161A',
                  border: `1px solid ${colors.glassBorder}`, borderRadius: 6,
                  color: colors.text, fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12, cursor: 'pointer', transition: 'border-color .2s',
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.borderStrong; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; }}
                >Google</button>
                <button type="button" style={{
                  flex: 1, padding: '11px 0', background: '#14161A',
                  border: `1px solid ${colors.glassBorder}`, borderRadius: 6,
                  color: colors.text, fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12, cursor: 'pointer', transition: 'border-color .2s',
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.borderStrong; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; }}
                >GitHub</button>
              </div>

              <div style={{ marginTop: 28, textAlign: 'center', fontSize: 12.5, color: colors.textDim }}>
                Don't have an account?{' '}
                <span onClick={() => { setTab('Sign Up'); setError(''); }} style={{ color: colors.accent, cursor: 'pointer' }}>Sign up</span>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 24, marginBottom: 6 }}>
                Create account
              </div>
              <div style={{ color: colors.textDim, fontSize: 13, marginBottom: 28 }}>
                Start dubbing your first video for free.
              </div>

              <form onSubmit={handleSubmit}>
                <div style={{ display: 'flex', gap: 12 }}>
                  <AuthField label="First Name" style={{ flex: 1 }}>
                    <AuthInput value={firstName} onChange={setFirstName} placeholder="John" />
                  </AuthField>
                  <AuthField label="Last Name" style={{ flex: 1 }}>
                    <AuthInput value={lastName} onChange={setLastName} placeholder="Doe" />
                  </AuthField>
                </div>
                <AuthField label="Username">
                  <AuthInput value={username} onChange={setUsername} placeholder="johndoe" />
                </AuthField>
                <AuthField label="Email">
                  <AuthInput value={email} onChange={setEmail} type="email" placeholder="you@studio.com" />
                </AuthField>
                <AuthField label="Password">
                  <AuthInput value={signupPassword} onChange={setSignupPassword} type="password" placeholder="••••••••" />
                </AuthField>
                <AuthField label="Confirm Password">
                  <AuthInput value={confirmPassword} onChange={setConfirmPassword} type="password" placeholder="••••••••" />
                </AuthField>

                {error && (
                  <div style={{
                    fontSize: 12.5, color: error.includes('created') ? '#4ADE80' : '#FF4D4D',
                    marginBottom: 16, lineHeight: 1.5,
                  }}>{error}</div>
                )}

                <button type="submit" disabled={loading} style={{
                  width: '100%', padding: '14px 0', background: colors.accent,
                  color: '#06070A', border: 'none', borderRadius: 6,
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5,
                  letterSpacing: '0.08em', textTransform: 'uppercase',
                  cursor: loading ? 'wait' : 'pointer', fontWeight: 500,
                  opacity: loading ? 0.7 : 1, transition: 'opacity .2s',
                  marginTop: 4,
                }}>
                  {loading ? 'Processing...' : 'Create account'}
                </button>
              </form>

              <div style={{
                display: 'flex', alignItems: 'center', gap: 12, margin: '26px 0',
                color: colors.textDim, fontSize: 11, textTransform: 'uppercase',
                letterSpacing: '0.08em',
              }}>
                <div style={{ flex: 1, height: 1, background: colors.glassBorder }} />
                or
                <div style={{ flex: 1, height: 1, background: colors.glassBorder }} />
              </div>

              <div style={{ display: 'flex', gap: 12 }}>
                <button type="button" style={{
                  flex: 1, padding: '11px 0', background: '#14161A',
                  border: `1px solid ${colors.glassBorder}`, borderRadius: 6,
                  color: colors.text, fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12, cursor: 'pointer', transition: 'border-color .2s',
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.borderStrong; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; }}
                >Google</button>
                <button type="button" style={{
                  flex: 1, padding: '11px 0', background: '#14161A',
                  border: `1px solid ${colors.glassBorder}`, borderRadius: 6,
                  color: colors.text, fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12, cursor: 'pointer', transition: 'border-color .2s',
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.borderStrong; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; }}
                >GitHub</button>
              </div>

              <div style={{ marginTop: 28, textAlign: 'center', fontSize: 12.5, color: colors.textDim }}>
                Already have an account?{' '}
                <span onClick={() => { setTab('Sign In'); setError(''); }} style={{ color: colors.accent, cursor: 'pointer' }}>Log in</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// DashboardPage moved to ./pages/DashboardPage.jsx

function AppRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const { handleLoginSuccess, handleLogout } = useAuth();
  const onLogout = () => { handleLogout(); navigate('/login'); };

  return (
    <>
      <BackgroundLayer />
      <CustomCursor />
      <NotificationProvider>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<AnimatedPage><PipelinePage /></AnimatedPage>} />
          <Route path="/login" element={<AnimatedPage><AuthPage onLoginSuccess={handleLoginSuccess} /></AnimatedPage>} />
          <Route path="/signup" element={<AnimatedPage><AuthPage onLoginSuccess={handleLoginSuccess} /></AnimatedPage>} />
          <Route path="/product" element={<AnimatedPage><ProductPage /></AnimatedPage>} />
          <Route path="/about" element={<AnimatedPage><AboutPage /></AnimatedPage>} />
          <Route path="/pricing" element={<AnimatedPage><PricingPage /></AnimatedPage>} />
          <Route path="/contact" element={<AnimatedPage><ContactPage /></AnimatedPage>} />
          <Route path="/dashboard" element={<ProtectedRoute><AnimatedPage><DashboardPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/jobs" element={<ProtectedRoute><AnimatedPage><JobsPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/job/:id" element={<ProtectedRoute><AnimatedPage><JobDetailPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/watch/:id" element={<ProtectedRoute><AnimatedPage><WatchPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/upload" element={<ProtectedRoute><AnimatedPage><NewDubPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/voices" element={<ProtectedRoute><AnimatedPage><VoicesPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/languages" element={<ProtectedRoute><AnimatedPage><LanguagesPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/generate" element={<ProtectedRoute><AnimatedPage><VideoGeneratorPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/music" element={<ProtectedRoute><AnimatedPage><MusicGeneratorPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/clips" element={<ProtectedRoute><AnimatedPage><DashboardPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/billing" element={<ProtectedRoute><AnimatedPage><BillingPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><AnimatedPage><SettingsPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/chat" element={<ProtectedRoute><AnimatedPage><ChatPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/job/:id/play" element={<ProtectedRoute><AnimatedPage><VideoPlayerPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/episode/:id/play" element={<ProtectedRoute><AnimatedPage><VideoPlayerPage onLogout={onLogout} /></AnimatedPage></ProtectedRoute>} />
          <Route path="/memories" element={<AnimatedPage><HomePage /></AnimatedPage>} />
          <Route path="/memories/:slug" element={<AnimatedPage><MemoryDetailPage /></AnimatedPage>} />
          <Route path="/test" element={<AnimatedPage><TestBackgroundPage /></AnimatedPage>} />
          <Route path="/tunnel" element={<AnimatedPage><TestBackgroundPage /></AnimatedPage>} />
          <Route path="/test-vintage" element={<AnimatedPage><TestVantagePage /></AnimatedPage>} />
          <Route path="/admin" element={<AnimatedPage><AdminProtectedRoute><AdminDashboardPage onLogout={onLogout} /></AdminProtectedRoute></AnimatedPage>} />
          <Route path="/admin/users" element={<AnimatedPage><AdminProtectedRoute><AdminUsersPage onLogout={onLogout} /></AdminProtectedRoute></AnimatedPage>} />
          <Route path="/admin/jobs" element={<AnimatedPage><AdminProtectedRoute><AdminJobsPage onLogout={onLogout} /></AdminProtectedRoute></AnimatedPage>} />
          <Route path="/admin/plans" element={<AnimatedPage><AdminProtectedRoute><AdminPlansPage onLogout={onLogout} /></AdminProtectedRoute></AnimatedPage>} />
          <Route path="/admin/subscriptions" element={<AnimatedPage><AdminProtectedRoute><AdminSubscriptionsPage onLogout={onLogout} /></AdminProtectedRoute></AnimatedPage>} />
          <Route path="/admin/invoices" element={<AnimatedPage><AdminProtectedRoute><AdminInvoicesPage onLogout={onLogout} /></AdminProtectedRoute></AnimatedPage>} />
          <Route path="/admin/voices" element={<AnimatedPage><AdminProtectedRoute><AdminVoicesPage onLogout={onLogout} /></AdminProtectedRoute></AnimatedPage>} />
          <Route path="/admin/languages" element={<AnimatedPage><AdminProtectedRoute><AdminLanguagesPage onLogout={onLogout} /></AdminProtectedRoute></AnimatedPage>} />
          <Route path="/admin/chats" element={<AnimatedPage><AdminProtectedRoute><AdminChatPage onLogout={onLogout} /></AdminProtectedRoute></AnimatedPage>} />
        </Routes>
      </AnimatePresence>
      </NotificationProvider>
    </>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
