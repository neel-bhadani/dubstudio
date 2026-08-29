import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { authService } from '../services/authService';
import { useIsMobile } from '../hooks/useMediaQuery';

const VerifyEmailPage = () => {
  const { colors } = useTheme();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendLoading, setResendLoading] = useState(false);
  const inputRefs = useRef([]);

  useEffect(() => {
    const stored = sessionStorage.getItem('verifyEmail');
    if (stored) {
      setEmail(stored);
      sessionStorage.removeItem('verifyEmail');
    }
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleCodeChange = (index, value) => {
    if (value.length > 1) value = value.slice(-1);
    if (value && !/^\d$/.test(value)) return;

    const newCode = [...code];
    newCode[index] = value;
    setCode(newCode);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newCode.every(c => c !== '') && newCode.join('').length === 6) {
      handleVerifyCode(newCode.join(''));
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const newCode = pasted.split('').concat(Array(6).fill('')).slice(0, 6);
    setCode(newCode);
    const nextEmpty = newCode.findIndex(c => c === '');
    const focusIdx = nextEmpty === -1 ? 5 : nextEmpty;
    inputRefs.current[focusIdx]?.focus();
    if (pasted.length === 6) {
      handleVerifyCode(pasted);
    }
  };

  const handleVerifyCode = async (codeStr) => {
    if (!email) {
      setError('Please enter your email address.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await authService.verifyEmailByCode(email, codeStr);
      setSuccess(true);
    } catch (err) {
      setError(err.message);
      setCode(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email) {
      setError('Please enter your email address.');
      return;
    }
    setError('');
    setResendLoading(true);
    try {
      await authService.resendVerification(email);
      setResendCooldown(60);
      setCode(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(err.message);
    } finally {
      setResendLoading(false);
    }
  };

  const cardStyle = {
    background: 'rgba(6,6,8,0.55)',
    backdropFilter: 'blur(16px)',
    borderRadius: 16,
    border: `1px solid ${colors.glassBorder}`,
    padding: isMobile ? '24px 20px' : '32px 28px',
  };

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh', padding: isMobile ? '24px 16px' : 48,
      fontFamily: "'Space Grotesk', sans-serif",
    }}>
      <div style={{ width: '100%', maxWidth: 440 }}>
        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 32, justifyContent: 'center' }}>
          <div style={{
            width: 32, height: 32, borderRadius: 6, background: colors.accent,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 700, color: '#06070A', fontSize: 14,
          }}>D</div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>
            DUB<span style={{ color: colors.accent }}>//</span>STUDIO
          </div>
        </div>

        <div style={cardStyle}>
          {!success ? (
            <>
              <div style={{ textAlign: 'center', marginBottom: 24 }}>
                <div style={{
                  width: 56, height: 56, borderRadius: 14,
                  background: 'rgba(0,230,195,0.1)',
                  border: `1px solid rgba(0,230,195,0.2)`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 16px',
                }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <path d="M22 7l-10 7L2 7" />
                  </svg>
                </div>
                <h1 style={{ fontSize: '1.125rem', fontWeight: 600, color: colors.text, margin: '0 0 8px' }}>
                  Verify your email
                </h1>
                <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: 0, lineHeight: 1.5 }}>
                  Enter the 6-digit code sent to your email address.
                </p>
              </div>

              {/* Email input */}
              <div style={{ marginBottom: 20 }}>
                <label style={{
                  display: 'block', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase',
                  color: colors.textDim, marginBottom: 8, fontFamily: "'JetBrains Mono', monospace",
                }}>Email</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  placeholder="you@example.com"
                  style={{
                    width: '100%', padding: '12px 14px', background: '#14161A',
                    border: `1px solid ${colors.glassBorder}`, borderRadius: 8,
                    color: colors.text, fontFamily: "'Space Grotesk', sans-serif",
                    fontSize: '0.875rem', outline: 'none', boxSizing: 'border-box',
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
                  onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
                />
              </div>

              {/* Code inputs */}
              <div style={{ display: 'flex', gap: isMobile ? 8 : 10, justifyContent: 'center', marginBottom: 20 }}>
                {code.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => { inputRefs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleCodeChange(i, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(i, e)}
                    onPaste={i === 0 ? handlePaste : undefined}
                    autoFocus={i === 0}
                    style={{
                      width: isMobile ? 42 : 48,
                      height: isMobile ? 48 : 56,
                      textAlign: 'center',
                      fontSize: '1.25rem',
                      fontWeight: 600,
                      fontFamily: "'JetBrains Mono', monospace",
                      background: digit ? 'rgba(0,230,195,0.06)' : '#14161A',
                      border: `1px solid ${digit ? colors.accent : colors.glassBorder}`,
                      borderRadius: 10,
                      color: colors.text,
                      outline: 'none',
                      transition: 'all 0.15s',
                    }}
                    onFocus={(e) => { e.currentTarget.style.borderColor = colors.accent; e.currentTarget.style.boxShadow = `0 0 0 3px rgba(0,230,195,0.1)`; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = digit ? colors.accent : colors.glassBorder; e.currentTarget.style.boxShadow = 'none'; }}
                  />
                ))}
              </div>

              {loading && (
                <div style={{ textAlign: 'center', marginBottom: 12 }}>
                  <span style={{ fontSize: '0.8125rem', color: colors.accent }}>Verifying...</span>
                </div>
              )}

              {error && (
                <div style={{
                  fontSize: '0.8125rem', color: '#FF4D4D', padding: '10px 14px',
                  borderRadius: 8, background: 'rgba(255,77,77,0.08)',
                  border: '1px solid rgba(255,77,77,0.2)', marginBottom: 12,
                  textAlign: 'center',
                }}>{error}</div>
              )}

              <div style={{ textAlign: 'center' }}>
                <button
                  onClick={handleResend}
                  disabled={resendCooldown > 0 || resendLoading}
                  style={{
                    background: 'none', border: 'none', cursor: resendCooldown > 0 ? 'default' : 'pointer',
                    fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.8125rem',
                    color: resendCooldown > 0 ? colors.textFaint : colors.accent,
                    padding: 0,
                  }}
                >
                  {resendCooldown > 0
                    ? `Resend code in ${resendCooldown}s`
                    : resendLoading
                      ? 'Sending...'
                      : "Didn't receive a code? Resend"}
                </button>
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '16px 0' }}>
              <div style={{
                width: 56, height: 56, borderRadius: 14,
                background: 'rgba(74,222,128,0.1)',
                border: '1px solid rgba(74,222,128,0.2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 16px',
              }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#4ADE80" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              </div>
              <h2 style={{ fontSize: '1rem', fontWeight: 600, color: colors.text, margin: '0 0 8px' }}>
                Email verified!
              </h2>
              <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: '0 0 24px', lineHeight: 1.5 }}>
                Your email has been verified. You can now use all features of DubStudio.
              </p>
              <button
                onClick={() => navigate('/login')}
                style={{
                  display: 'inline-block', padding: '12px 32px', background: colors.accent,
                  color: '#06070A', borderRadius: 8, border: 'none', cursor: 'pointer',
                  fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem', fontWeight: 600,
                }}
              >
                Sign In
              </button>
            </div>
          )}
        </div>

        <div style={{ textAlign: 'center', marginTop: 20 }}>
          <Link to="/login" style={{
            fontSize: '0.8125rem', color: colors.textDim, textDecoration: 'none',
            display: 'inline-flex', alignItems: 'center', gap: 6,
            transition: 'color 0.15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.color = colors.text; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = colors.textDim; }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmailPage;
