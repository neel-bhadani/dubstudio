import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import { authService } from '../services/authService';
import { AppShell } from '../components/layout/AppShell';
import { useIsMobile } from '../hooks/useMediaQuery';
import BillingPage from './BillingPage';

const TABS = ['Update Profile', 'Account Settings', 'Billing', 'Danger Zone'];

const SettingsPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [tab, setTab] = useState('Update Profile');

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');

  const inputStyle = {
    padding: '10px 14px', borderRadius: 8,
    border: `1px solid ${colors.divider}`,
    background: colors.surface,
    color: colors.text,
    fontFamily: "'Space Grotesk', sans-serif",
    fontSize: '0.8125rem',
    outline: 'none', width: '100%', boxSizing: 'border-box',
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setError(''); setSuccess('');
    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          username: username.trim(),
          email: email.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Update failed');
      showToast('Profile updated successfully', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setError(''); setSuccess('');
    if (!currentPassword || !newPassword) {
      setError('Please fill in all password fields.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/auth/password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Update failed');
      showToast('Password updated successfully', 'success');
      setCurrentPassword(''); setNewPassword(''); setConfirmNewPassword('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogoutClick = () => {
    showToast('Signed out successfully', 'success');
    onLogout();
    navigate('/login');
  };

  const handleDeleteAccount = async () => {
    setError(''); setSuccess('');
    if (confirmDelete !== 'DELETE') {
      setError('Type DELETE to confirm.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/auth/account`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Delete failed');
      }
      authService.logout();
      navigate('/login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ maxWidth: 560, width: '100%' }}>
        <h2 style={{
          fontFamily: "'Space Grotesk', sans-serif",
          fontWeight: 300, fontSize: '1.25rem',
          color: colors.text, marginBottom: 20,
        }}>Settings</h2>

        <div style={{
          display: 'flex', gap: 0, marginBottom: 24,
          background: 'rgba(255,255,255,0.04)',
          borderRadius: 8, padding: 3,
          overflowX: isMobile ? 'auto' : 'hidden',
          WebkitOverflowScrolling: 'touch',
        }}>
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => { setTab(t); setError(''); setSuccess(''); }}
              style={{
                flex: 1,
                background: tab === t ? 'rgba(0,230,195,0.15)' : 'transparent',
                border: 'none',
                color: tab === t ? colors.accent : colors.textFaint,
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: '0.7rem',
                fontWeight: tab === t ? 500 : 400,
                padding: '8px 6px',
                borderRadius: 6,
                cursor: 'pointer',
                transition: 'background 0.2s, color 0.2s',
                whiteSpace: 'nowrap',
              }}
            >
              {t}
            </button>
          ))}
        </div>

        <div style={{
          background: colors.surface,
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderRadius: 16,
          border: `1px solid ${colors.divider}`,
          padding: isMobile ? '16px' : '28px',
        }}>
          {tab === 'Update Profile' && (
            <form onSubmit={handleUpdateProfile} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Field label="First Name">
                <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="John" style={inputStyle} />
              </Field>
              <Field label="Last Name">
                <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Doe" style={inputStyle} />
              </Field>
              <Field label="Username">
                <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="johndoe" style={inputStyle} />
              </Field>
              <Field label="Email">
                <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="john@example.com" style={inputStyle} />
              </Field>
              {error && <Msg color="#FF4D4D">{error}</Msg>}
              {success && <Msg color="#4ADE80">{success}</Msg>}
              <Button loading={loading} colors={colors} isMobile={isMobile}>Save Changes</Button>
            </form>
          )}

          {tab === 'Account Settings' && (
            <form onSubmit={handleUpdatePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Field label="Current Password">
                <input value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} type="password" placeholder="••••••••" style={inputStyle} />
              </Field>
              <Field label="New Password">
                <input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} type="password" placeholder="New password" style={inputStyle} />
              </Field>
              <Field label="Confirm New Password">
                <input value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} type="password" placeholder="Repeat new password" style={inputStyle} />
              </Field>
              {error && <Msg color="#FF4D4D">{error}</Msg>}
              {success && <Msg color="#4ADE80">{success}</Msg>}
              <Button loading={loading} colors={colors} isMobile={isMobile}>Update Password</Button>
            </form>
          )}

          {tab === 'Billing' && (
            <BillingPage onLogout={onLogout} standalone={false} />
          )}

          {tab === 'Danger Zone' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              <div style={{ textAlign: 'center', padding: '12px 0' }}>
                <p style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: '0.875rem', color: colors.textDim,
                  marginBottom: 16,
                }}>Are you sure you want to sign out?</p>
                <button onClick={handleLogoutClick} style={{
                  padding: '12px 32px', borderRadius: 8,
                  background: 'rgba(255,255,255,0.06)',
                  color: colors.text,
                  border: 'none', cursor: 'pointer',
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: '0.8125rem', fontWeight: 500,
                  width: isMobile ? '100%' : 'auto',
                }}>Sign Out</button>
              </div>

              <div style={{ height: 1, background: colors.divider }} />

              <div style={{ padding: '0' }}>
                <p style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: '0.875rem', color: '#FF4D4D',
                  marginBottom: 8, fontWeight: 500,
                }}>Delete Account — This is permanent.</p>
                <p style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: '0.75rem', color: colors.textDim,
                  marginBottom: 16,
                }}>Type <strong>DELETE</strong> below to remove your account and all data.</p>
                <input
                  value={confirmDelete}
                  onChange={(e) => setConfirmDelete(e.target.value)}
                  placeholder='Type DELETE to confirm'
                  style={{ ...inputStyle, marginBottom: 14, border: '1px solid rgba(255,77,77,0.3)' }}
                />
                {error && <Msg color="#FF4D4D">{error}</Msg>}
                <button
                  onClick={handleDeleteAccount}
                  disabled={loading}
                  style={{
                    padding: '12px 24px', borderRadius: 8,
                    background: '#FF4D4D', color: '#fff',
                    border: 'none', cursor: loading ? 'wait' : 'pointer',
                    fontFamily: "'Space Grotesk', sans-serif",
                    fontSize: '0.8125rem', fontWeight: 500,
                    opacity: loading ? 0.7 : 1,
                    width: isMobile ? '100%' : 'auto',
                  }}
                >
                  {loading ? 'Deleting...' : 'Delete Account'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
};

const Field = ({ label, children }) => {
  const { colors } = useTheme();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <label style={{
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: '0.625rem', color: colors.textDim,
        letterSpacing: '0.08em', textTransform: 'uppercase',
      }}>{label}</label>
      {children}
    </div>
  );
};

const Msg = ({ color, children }) => (
  <div style={{
    fontFamily: "'Space Grotesk', sans-serif",
    fontSize: '0.75rem', color, lineHeight: 1.5,
  }}>{children}</div>
);

const Button = ({ loading, colors, isMobile, children }) => (
  <button
    type="submit"
    disabled={loading}
    style={{
      padding: '12px 24px', borderRadius: 8,
      background: colors.accentGrad, color: '#06070A',
      border: 'none', cursor: loading ? 'wait' : 'pointer',
      fontFamily: "'Space Grotesk', sans-serif",
      fontSize: '0.8125rem', fontWeight: 500,
      boxShadow: `0 4px 16px ${colors.accentGlow}`,
      opacity: loading ? 0.7 : 1,
      transition: 'opacity 0.2s',
      width: isMobile ? '100%' : 'auto',
    }}
  >
    {loading ? 'Processing...' : children}
  </button>
);

export default SettingsPage;
