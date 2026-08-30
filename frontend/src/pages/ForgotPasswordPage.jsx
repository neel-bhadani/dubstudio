import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { authService } from '../services/authService';
import { useIsMobile } from '../hooks/useMediaQuery';

const ForgotPasswordPage = () => {
  const { colors } = useTheme();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    setLoading(true);
    try {
      await authService.forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh', padding: isMobile ? '24px 16px' : 48,
      fontFamily: "'Space Grotesk', sans-serif",
    }}>
      <div style={{ width: '100%', maxWidth: 420 }}>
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

        {/* Card */}
        <div style={{
          background: 'rgba(6,6,8,0.55)',
          backdropFilter: 'blur(16px)',
          borderRadius: 16,
          border: `1px solid ${colors.glassBorder}`,
          padding: isMobile ? '24px 20px' : '32px 28px',
        }}>
          {!sent ? (
            <>
              <div style={{ textAlign: 'center', marginBottom: 24 }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12,
                  background: 'rgba(0,230,195,0.1)',
                  border: `1px solid rgba(0,230,195,0.2)`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 16px',
                }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </div>
                <h1 style={{ fontSize: '1.125rem', fontWeight: 600, color: colors.text, margin: '0 0 8px' }}>
                  Forgot password?
                </h1>
                <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: 0, lineHeight: 1.5 }}>
                  Enter your email and we'll send you a link to reset your password.
                </p>
              </div>

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={{
                    display: 'block', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase',
                    color: colors.textDim, marginBottom: 8, fontFamily: "'JetBrains Mono', monospace",
                  }}>Email</label>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    placeholder="you@example.com"
                    autoFocus
                    style={{
                      width: '100%', padding: '13px 14px', background: '#14161A',
                      border: `1px solid ${colors.glassBorder}`, borderRadius: 8,
                      color: colors.text, fontFamily: "'Space Grotesk', sans-serif",
                      fontSize: '0.875rem', outline: 'none', boxSizing: 'border-box',
                      transition: 'border-color 0.2s',
                    }}
                    onFocus={(e) => { e.currentTarget.style.borderColor = colors.accent; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; }}
                  />
                </div>

                {error && (
                  <div style={{
                    fontSize: '0.8125rem', color: '#FF4D4D', padding: '10px 14px',
                    borderRadius: 8, background: 'rgba(255,77,77,0.08)',
                    border: '1px solid rgba(255,77,77,0.2)',
                  }}>{error}</div>
                )}

                <button type="submit" disabled={loading} style={{
                  width: '100%', padding: '14px 0', background: colors.accent,
                  color: '#06070A', border: 'none', borderRadius: 8,
                  fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem',
                  fontWeight: 600, cursor: loading ? 'wait' : 'pointer',
                  opacity: loading ? 0.7 : 1, transition: 'opacity 0.2s',
                }}>
                  {loading ? 'Sending...' : 'Send Reset Link'}
                </button>
              </form>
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
                Check your email
              </h2>
              <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: '0 0 8px', lineHeight: 1.5 }}>
                We sent a password reset link to
              </p>
              <p style={{ fontSize: '0.875rem', color: colors.accent, fontWeight: 500, margin: '0 0 20px' }}>
                {email}
              </p>
              <p style={{ fontSize: '0.75rem', color: colors.textFaint, margin: '0 0 20px', lineHeight: 1.5 }}>
                Didn't receive the email? Check your spam folder or try again.
              </p>
              <button
                onClick={() => { setSent(false); setEmail(''); }}
                style={{
                  padding: '10px 24px', borderRadius: 8,
                  background: 'transparent', color: colors.accent,
                  border: `1px solid ${colors.glassBorder}`,
                  cursor: 'pointer', fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: '0.8125rem', fontWeight: 500,
                  transition: 'all 0.15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.accent; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; }}
              >
                Try another email
              </button>
            </div>
          )}
        </div>

        {/* Back to login */}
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

export default ForgotPasswordPage;
