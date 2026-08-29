import { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { authService } from '../services/authService';
import { useIsMobile } from '../hooks/useMediaQuery';

const ResetPasswordPage = () => {
  const { colors } = useTheme();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [invalidToken, setInvalidToken] = useState(false);

  useEffect(() => {
    if (!token) setInvalidToken(true);
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!password) {
      setError('Please enter a new password.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await authService.resetPassword(token, password);
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (invalidToken) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        minHeight: '100vh', padding: isMobile ? '24px 16px' : 48,
        fontFamily: "'Space Grotesk', sans-serif",
      }}>
        <div style={{ width: '100%', maxWidth: 420, textAlign: 'center' }}>
          <div style={{
            width: 56, height: 56, borderRadius: 14,
            background: 'rgba(255,77,77,0.1)',
            border: '1px solid rgba(255,77,77,0.2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px',
          }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FF4D4D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="15" y1="9" x2="9" y2="15" />
              <line x1="9" y1="9" x2="15" y2="15" />
            </svg>
          </div>
          <h1 style={{ fontSize: '1.125rem', fontWeight: 600, color: colors.text, margin: '0 0 8px' }}>
            Invalid Reset Link
          </h1>
          <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: '0 0 24px', lineHeight: 1.5 }}>
            This password reset link is invalid or missing a token.
          </p>
          <Link to="/forgot-password" style={{
            display: 'inline-block', padding: '12px 28px', background: colors.accent,
            color: '#06070A', borderRadius: 8, textDecoration: 'none',
            fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem', fontWeight: 600,
          }}>
            Request New Link
          </Link>
        </div>
      </div>
    );
  }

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
          {!success ? (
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
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="M9 12l2 2 4-4" />
                  </svg>
                </div>
                <h1 style={{ fontSize: '1.125rem', fontWeight: 600, color: colors.text, margin: '0 0 8px' }}>
                  Set new password
                </h1>
                <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: 0, lineHeight: 1.5 }}>
                  Choose a strong password for your account.
                </p>
              </div>

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={{
                    display: 'block', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase',
                    color: colors.textDim, marginBottom: 8, fontFamily: "'JetBrains Mono', monospace",
                  }}>New Password</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      type={showPassword ? 'text' : 'password'}
                      placeholder="At least 6 characters"
                      autoFocus
                      style={{
                        width: '100%', padding: '13px 40px 13px 14px', background: '#14161A',
                        border: `1px solid ${colors.glassBorder}`, borderRadius: 8,
                        color: colors.text, fontFamily: "'Space Grotesk', sans-serif",
                        fontSize: '0.875rem', outline: 'none', boxSizing: 'border-box',
                        transition: 'border-color 0.2s',
                      }}
                      onFocus={(e) => { e.currentTarget.style.borderColor = colors.accent; }}
                      onBlur={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; }}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      style={{
                        position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                        background: 'none', border: 'none', cursor: 'pointer', padding: 4,
                        color: colors.textDim, display: 'flex',
                      }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                        {showPassword ? (
                          <>
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </>
                        ) : (
                          <>
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                            <line x1="1" y1="1" x2="23" y2="23" />
                          </>
                        )}
                      </svg>
                    </button>
                  </div>
                </div>

                <div>
                  <label style={{
                    display: 'block', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase',
                    color: colors.textDim, marginBottom: 8, fontFamily: "'JetBrains Mono', monospace",
                  }}>Confirm Password</label>
                  <input
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    type="password"
                    placeholder="Repeat your new password"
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
                  marginTop: 4,
                }}>
                  {loading ? 'Resetting...' : 'Reset Password'}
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
                Password reset complete
              </h2>
              <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: '0 0 24px', lineHeight: 1.5 }}>
                Your password has been updated. You can now sign in with your new password.
              </p>
              <Link to="/login" style={{
                display: 'inline-block', padding: '12px 32px', background: colors.accent,
                color: '#06070A', borderRadius: 8, textDecoration: 'none',
                fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem', fontWeight: 600,
              }}>
                Sign In
              </Link>
            </div>
          )}
        </div>

        {/* Back to login */}
        {!success && (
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
        )}
      </div>
    </div>
  );
};

export default ResetPasswordPage;
