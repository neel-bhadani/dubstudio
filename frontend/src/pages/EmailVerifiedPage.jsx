import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { authService } from '../services/authService';
import { useIsMobile } from '../hooks/useMediaQuery';

const EmailVerifiedPage = () => {
  const { colors } = useTheme();
  const isMobile = useIsMobile();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('No verification token found.');
      return;
    }

    authService.verifyEmail(token)
      .then((msg) => {
        setStatus('success');
        setMessage(msg);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err.message || 'Verification failed.');
      });
  }, [token]);

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh', padding: isMobile ? '24px 16px' : 48,
      fontFamily: "'Space Grotesk', sans-serif",
    }}>
      <div style={{ width: '100%', maxWidth: 420, textAlign: 'center' }}>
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

        <div style={{
          background: 'rgba(6,6,8,0.55)',
          backdropFilter: 'blur(16px)',
          borderRadius: 16,
          border: `1px solid ${colors.glassBorder}`,
          padding: isMobile ? '24px 20px' : '32px 28px',
        }}>
          {status === 'loading' && (
            <div style={{ padding: '24px 0' }}>
              <div style={{
                width: 48, height: 48, borderRadius: 12,
                border: `2px solid ${colors.glassBorder}`,
                borderTopColor: colors.accent,
                animation: 'spin 0.8s linear infinite',
                margin: '0 auto 16px',
              }} />
              <p style={{ fontSize: '0.875rem', color: colors.textDim, margin: 0 }}>
                Verifying your email...
              </p>
            </div>
          )}

          {status === 'success' && (
            <div style={{ padding: '8px 0' }}>
              <div style={{
                width: 64, height: 64, borderRadius: 16,
                background: 'rgba(74,222,128,0.1)',
                border: '1px solid rgba(74,222,128,0.2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 16px',
              }}>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#4ADE80" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              </div>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 600, color: colors.text, margin: '0 0 8px' }}>
                Email Verified!
              </h2>
              <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: '0 0 24px', lineHeight: 1.5 }}>
                {message || 'Your email has been verified successfully. You can now sign in.'}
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

          {status === 'error' && (
            <div style={{ padding: '8px 0' }}>
              <div style={{
                width: 64, height: 64, borderRadius: 16,
                background: 'rgba(255,77,77,0.1)',
                border: '1px solid rgba(255,77,77,0.2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 16px',
              }}>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#FF4D4D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="15" y1="9" x2="9" y2="15" />
                  <line x1="9" y1="9" x2="15" y2="15" />
                </svg>
              </div>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 600, color: colors.text, margin: '0 0 8px' }}>
                Verification Failed
              </h2>
              <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: '0 0 24px', lineHeight: 1.5 }}>
                {message || 'The verification link is invalid or has expired.'}
              </p>
              <Link to="/verify-email" style={{
                display: 'inline-block', padding: '12px 28px', background: 'transparent',
                color: colors.accent, borderRadius: 8, textDecoration: 'none',
                fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.875rem', fontWeight: 500,
                border: `1px solid ${colors.glassBorder}`,
              }}>
                Try Manual Verification
              </Link>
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

export default EmailVerifiedPage;
