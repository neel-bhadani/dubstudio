import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../components/shared/ThemeContext';
import { useToast } from '../components/shared/Toast';
import { useAuth } from '../hooks/useAuth';
import { authService } from '../services/authService';
import { AppShell } from '../components/layout/AppShell';
import { useIsMobile } from '../hooks/useMediaQuery';
import BillingPage from './BillingPage';

const SECTIONS = [
  { id: 'profile', label: 'Update Profile', icon: 'user' },
  { id: 'account', label: 'Account Settings', icon: 'shield' },
  { id: 'billing', label: 'Billing', icon: 'card' },
  { id: 'cache', label: 'Clear Cache', icon: 'trash' },
  { id: 'danger', label: 'Danger Zone', icon: 'alert' },
];

function NavIcon({ icon, active, colors }) {
  const c = active ? colors.accent : colors.textFaint;
  const icons = {
    user: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
    shield: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    ),
    card: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="1" y="4" width="22" height="16" rx="2" />
        <line x1="1" y1="10" x2="23" y2="10" />
      </svg>
    ),
    alert: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
    trash: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <line x1="10" y1="11" x2="10" y2="17" />
        <line x1="14" y1="11" x2="14" y2="17" />
      </svg>
    ),
  };
  return icons[icon] || null;
}

const SettingsPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState('profile');

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [bio, setBio] = useState('');

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName || '');
      setLastName(user.lastName || '');
      setUsername(user.username || '');
      setEmail(user.email || '');
    }
  }, [user]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  const [twoFactor, setTwoFactor] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [marketingEmails, setMarketingEmails] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);

  const cardStyle = {
    background: 'rgba(6,6,8,0.55)',
    backdropFilter: 'blur(16px)',
    borderRadius: 16,
    border: `1px solid ${colors.glassBorder}`,
    padding: isMobile ? '16px' : '24px',
  };

  const inputStyle = {
    padding: '11px 14px', borderRadius: 10,
    border: `1px solid ${colors.glassBorder}`,
    background: 'rgba(255,255,255,0.04)',
    color: colors.text,
    fontFamily: "'Space Grotesk', sans-serif",
    fontSize: '0.8125rem',
    outline: 'none', width: '100%', boxSizing: 'border-box',
    transition: 'border-color 0.2s',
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
        body: JSON.stringify({ currentPassword, newPassword }),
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
    setError('');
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

  const handleClearCache = async () => {
    setClearingCache(true);
    setError('');
    try {
      localStorage.clear();
      sessionStorage.clear();

      if ('caches' in window) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      }

      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.unregister()));
      }

      showToast('Browser cache cleared successfully', 'success');
    } catch (err) {
      setError('Failed to clear cache: ' + err.message);
    } finally {
      setClearingCache(false);
    }
  };

  const SidebarNav = () => (
    <nav style={{
      display: 'flex', flexDirection: 'column', gap: 2,
    }}>
      {SECTIONS.map((s) => {
        const active = activeSection === s.id;
        const isDanger = s.id === 'danger';
        const activeColor = isDanger ? '#FF4D4D' : colors.accent;
        return (
          <button
            key={s.id}
            onClick={() => { setActiveSection(s.id); setError(''); setSuccess(''); setMobileNavOpen(false); }}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 14px', borderRadius: 10,
              border: 'none', cursor: 'pointer',
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: '0.8125rem', fontWeight: active ? 600 : 400,
              transition: 'all 0.15s', textAlign: 'left', width: '100%',
              background: active ? (isDanger ? 'rgba(255,77,77,0.1)' : 'rgba(0,230,195,0.08)') : 'transparent',
              color: active ? activeColor : colors.textDim,
            }}
            onMouseEnter={(e) => {
              if (!active) e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
            }}
            onMouseLeave={(e) => {
              if (!active) e.currentTarget.style.background = 'transparent';
            }}
          >
            <NavIcon icon={s.icon} active={active} colors={isDanger && active ? { ...colors, accent: '#FF4D4D' } : colors} />
            {s.label}
          </button>
        );
      })}
    </nav>
  );

  return (
    <AppShell onLogout={onLogout}>
      <div style={{ width: '100%', fontFamily: "'Space Grotesk', sans-serif" }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: isMobile ? 'flex-start' : 'center',
          justifyContent: 'space-between', flexDirection: isMobile ? 'column' : 'row',
          gap: isMobile ? 12 : 0, marginBottom: 24,
        }}>
          <div>
            <h1 style={{ fontSize: isMobile ? '1.1rem' : '1.25rem', fontWeight: 600, color: colors.text, margin: 0 }}>
              Settings
            </h1>
            <p style={{ fontSize: isMobile ? '0.75rem' : '0.8125rem', color: colors.textDim, margin: '4px 0 0 0' }}>
              Manage your profile, account, and preferences
            </p>
          </div>
          {isMobile && (
            <button
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 14px', borderRadius: 8,
                border: `1px solid ${colors.glassBorder}`,
                background: 'rgba(255,255,255,0.04)',
                color: colors.text, fontSize: '0.8125rem',
                fontFamily: "'Space Grotesk', sans-serif",
                cursor: 'pointer',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth="2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
              {SECTIONS.find(s => s.id === activeSection)?.label}
            </button>
          )}
        </div>

        {/* Mobile dropdown */}
        {isMobile && mobileNavOpen && (
          <div style={{
            ...cardStyle, marginBottom: 16, padding: 8,
          }}>
            <SidebarNav />
          </div>
        )}

        <div style={{ display: 'flex', gap: isMobile ? 0 : 24, alignItems: 'flex-start' }}>
          {/* Desktop Sidebar */}
          {!isMobile && (
            <div style={{
              width: 260, flexShrink: 0,
              background: 'rgba(6,6,8,0.55)',
              backdropFilter: 'blur(16px)',
              borderRadius: 16,
              border: `1px solid ${colors.glassBorder}`,
              padding: 12,
              position: 'sticky', top: 24,
            }}>
              <SidebarNav />
            </div>
          )}

          {/* Content */}
          <div style={{ flex: 1, minWidth: 0 }}>

            {/* ===== UPDATE PROFILE ===== */}
            {activeSection === 'profile' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Avatar + Name Card */}
                <div style={{ ...cardStyle }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
                    <div style={{
                      width: 72, height: 72, borderRadius: 16,
                      background: 'linear-gradient(135deg, rgba(0,230,195,0.2), rgba(0,230,195,0.05))',
                      border: `1px solid ${colors.accent}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '1.5rem', fontWeight: 700, color: colors.accent,
                    }}>
                      {(firstName || username || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontSize: '1rem', fontWeight: 600, color: colors.text }}>
                        {[firstName, lastName].filter(Boolean).join(' ') || username || 'Your Name'}
                      </div>
                      <div style={{ fontSize: '0.8125rem', color: colors.textDim, marginTop: 2 }}>
                        {email || 'your@email.com'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Personal Info */}
                <div style={{ ...cardStyle }}>
                  <SectionHeader
                    title="Personal Information"
                    subtitle="Update your name, username, and email address"
                    colors={colors}
                    isMobile={isMobile}
                  />
                  <form onSubmit={handleUpdateProfile} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16 }}>
                      <Field label="First Name" colors={colors}>
                        <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="John" style={inputStyle}
                          onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
                          onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
                        />
                      </Field>
                      <Field label="Last Name" colors={colors}>
                        <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Doe" style={inputStyle}
                          onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
                          onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
                        />
                      </Field>
                    </div>
                    <Field label="Username" colors={colors}>
                      <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="johndoe" style={inputStyle}
                        onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
                        onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
                      />
                    </Field>
                    <Field label="Email" colors={colors}>
                      <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="john@example.com" style={inputStyle}
                        onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
                        onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
                      />
                    </Field>
                    <Field label="Bio" colors={colors}>
                      <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell us about yourself..." rows={3}
                        style={{ ...inputStyle, resize: 'vertical', minHeight: 80 }}
                        onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
                        onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
                      />
                    </Field>

                    {error && <Msg color="#FF4D4D">{error}</Msg>}
                    {success && <Msg color="#4ADE80">{success}</Msg>}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
                      <SubmitButton loading={loading} colors={colors} isMobile={isMobile}>Save Changes</SubmitButton>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* ===== ACCOUNT SETTINGS ===== */}
            {activeSection === 'account' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Password */}
                <div style={{ ...cardStyle }}>
                  <SectionHeader
                    title="Change Password"
                    subtitle="Ensure your account stays secure with a strong password"
                    colors={colors}
                    isMobile={isMobile}
                  />
                  <form onSubmit={handleUpdatePassword} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <Field label="Current Password" colors={colors}>
                      <div style={{ position: 'relative' }}>
                        <input
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          type={showCurrentPw ? 'text' : 'password'}
                          placeholder="Enter current password"
                          style={inputStyle}
                          onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
                          onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
                        />
                        <button type="button" onClick={() => setShowCurrentPw(!showCurrentPw)}
                          style={{
                            position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                            background: 'none', border: 'none', cursor: 'pointer', padding: 4,
                            color: colors.textDim, display: 'flex',
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                            {showCurrentPw ? (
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
                    </Field>
                    <Field label="New Password" colors={colors}>
                      <div style={{ position: 'relative' }}>
                        <input
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          type={showNewPw ? 'text' : 'password'}
                          placeholder="Enter new password"
                          style={inputStyle}
                          onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
                          onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
                        />
                        <button type="button" onClick={() => setShowNewPw(!showNewPw)}
                          style={{
                            position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                            background: 'none', border: 'none', cursor: 'pointer', padding: 4,
                            color: colors.textDim, display: 'flex',
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                            {showNewPw ? (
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
                    </Field>
                    <Field label="Confirm New Password" colors={colors}>
                      <input
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        type="password"
                        placeholder="Repeat new password"
                        style={inputStyle}
                        onFocus={(e) => e.currentTarget.style.borderColor = colors.accent}
                        onBlur={(e) => e.currentTarget.style.borderColor = colors.glassBorder}
                      />
                    </Field>

                    {error && <Msg color="#FF4D4D">{error}</Msg>}
                    {success && <Msg color="#4ADE80">{success}</Msg>}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
                      <SubmitButton loading={loading} colors={colors} isMobile={isMobile}>Update Password</SubmitButton>
                    </div>
                  </form>
                </div>

                {/* Notifications */}
                <div style={{ ...cardStyle }}>
                  <SectionHeader
                    title="Notifications"
                    subtitle="Manage how you receive updates and alerts"
                    colors={colors}
                    isMobile={isMobile}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                    <ToggleRow
                      label="Email Notifications"
                      description="Receive email alerts for job completions, errors, and account updates"
                      enabled={emailNotifications}
                      onToggle={() => setEmailNotifications(!emailNotifications)}
                      colors={colors}
                      isMobile={isMobile}
                    />
                    <ToggleRow
                      label="Marketing Emails"
                      description="Receive product updates, tips, and promotional content"
                      enabled={marketingEmails}
                      onToggle={() => setMarketingEmails(!marketingEmails)}
                      colors={colors}
                      isMobile={isMobile}
                    />
                  </div>
                </div>

                {/* Sessions */}
                <div style={{ ...cardStyle }}>
                  <SectionHeader
                    title="Sessions"
                    subtitle="Manage your active sessions across devices"
                    colors={colors}
                    isMobile={isMobile}
                  />
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '14px 16px', borderRadius: 10,
                    background: 'rgba(255,255,255,0.03)',
                    border: `1px solid ${colors.glassBorder}`,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="3" width="20" height="14" rx="2" />
                        <line x1="8" y1="21" x2="16" y2="21" />
                        <line x1="12" y1="17" x2="12" y2="21" />
                      </svg>
                      <div>
                        <div style={{ fontSize: '0.8125rem', color: colors.text, fontWeight: 500 }}>Current Session</div>
                        <div style={{ fontSize: '0.6875rem', color: colors.textDim, marginTop: 2 }}>This device — Active now</div>
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.625rem', fontWeight: 600, textTransform: 'uppercase',
                      padding: '3px 10px', borderRadius: 20,
                      background: 'rgba(52,199,89,0.12)', color: '#34C759',
                    }}>Active</span>
                  </div>
                </div>
              </div>
            )}

            {/* ===== BILLING ===== */}
            {activeSection === 'billing' && (
              <div style={{ ...cardStyle, padding: isMobile ? 0 : undefined, background: isMobile ? 'transparent' : undefined, border: isMobile ? 'none' : cardStyle.border, borderRadius: isMobile ? 0 : cardStyle.borderRadius }}>
                <BillingPage onLogout={onLogout} standalone={false} />
              </div>
            )}

            {/* ===== CLEAR CACHE ===== */}
            {activeSection === 'cache' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Browser Cache */}
                <div style={{ ...cardStyle }}>
                  <SectionHeader
                    title="Browser Cache"
                    subtitle="Clear local storage, session storage, and cached files from your browser"
                    colors={colors}
                    isMobile={isMobile}
                  />
                  <div style={{
                    padding: '12px 16px', borderRadius: 10,
                    background: 'rgba(0,230,195,0.06)',
                    border: '1px solid rgba(0,230,195,0.15)',
                    marginBottom: 16,
                  }}>
                    <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: 0, lineHeight: 1.6 }}>
                      This will clear your browser's local storage, session storage, and any cached files. You may need to log in again after clearing.
                    </p>
                  </div>

                  {error && <Msg color="#FF4D4D">{error}</Msg>}

                  <div style={{ display: 'flex', alignItems: isMobile ? 'stretch' : 'center', justifyContent: 'space-between', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 12 : 0 }}>
                    <div>
                      <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: 0 }}>
                        Clear all browser cache data for this application.
                      </p>
                    </div>
                    <button
                      onClick={handleClearCache}
                      disabled={clearingCache}
                      style={{
                        padding: '10px 24px', borderRadius: 10,
                        background: clearingCache ? 'rgba(0,230,195,0.15)' : colors.accentGrad,
                        color: '#fff',
                        border: 'none',
                        cursor: clearingCache ? 'wait' : 'pointer',
                        fontFamily: "'Space Grotesk', sans-serif",
                        fontSize: '0.8125rem', fontWeight: 600,
                        boxShadow: clearingCache ? 'none' : `0 4px 16px ${colors.accentGlow}`,
                        opacity: clearingCache ? 0.7 : 1,
                        transition: 'all 0.2s',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {clearingCache ? 'Clearing...' : 'Clear Browser Cache'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ===== DANGER ZONE ===== */}
            {activeSection === 'danger' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Sign Out */}
                <div style={{ ...cardStyle }}>
                  <SectionHeader
                    title="Sign Out"
                    subtitle="Sign out of your account on this device"
                    colors={colors}
                    isMobile={isMobile}
                  />
                  <div style={{ display: 'flex', alignItems: isMobile ? 'stretch' : 'center', justifyContent: 'space-between', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 12 : 0 }}>
                    <div>
                      <p style={{ fontSize: '0.8125rem', color: colors.textDim, margin: 0 }}>
                        You will be redirected to the login page.
                      </p>
                    </div>
                    <button onClick={handleLogoutClick} style={{
                      padding: '10px 24px', borderRadius: 10,
                      background: 'rgba(255,255,255,0.06)',
                      color: colors.text,
                      border: `1px solid ${colors.glassBorder}`,
                      cursor: 'pointer',
                      fontFamily: "'Space Grotesk', sans-serif",
                      fontSize: '0.8125rem', fontWeight: 500,
                      transition: 'all 0.15s',
                      whiteSpace: 'nowrap',
                    }}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = colors.textDim; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = colors.glassBorder; }}
                    >
                      Sign Out
                    </button>
                  </div>
                </div>

                {/* Delete Account */}
                <div style={{
                  ...cardStyle,
                  borderColor: 'rgba(255,77,77,0.2)',
                  background: 'rgba(255,77,77,0.03)',
                }}>
                  <SectionHeader
                    title="Delete Account"
                    subtitle="Permanently remove your account and all associated data"
                    colors={{ ...colors, accent: '#FF4D4D', textFaint: 'rgba(255,77,77,0.4)' }}
                    isMobile={isMobile}
                  />
                  <div style={{
                    padding: '12px 16px', borderRadius: 10,
                    background: 'rgba(255,77,77,0.06)',
                    border: '1px solid rgba(255,77,77,0.15)',
                    marginBottom: 16,
                  }}>
                    <p style={{ fontSize: '0.8125rem', color: '#FF6B6B', margin: 0, lineHeight: 1.6 }}>
                      This action is <strong>irreversible</strong>. All your data, jobs, projects, and billing history will be permanently deleted.
                    </p>
                  </div>

                  <Field label="Type DELETE to confirm" colors={{ ...colors, textFaint: 'rgba(255,77,77,0.5)' }}>
                    <input
                      value={confirmDelete}
                      onChange={(e) => setConfirmDelete(e.target.value)}
                      placeholder='Type DELETE'
                      style={{
                        ...inputStyle,
                        borderColor: 'rgba(255,77,77,0.25)',
                        maxWidth: 320,
                      }}
                      onFocus={(e) => e.currentTarget.style.borderColor = '#FF4D4D'}
                      onBlur={(e) => e.currentTarget.style.borderColor = 'rgba(255,77,77,0.25)'}
                    />
                  </Field>

                  {error && <Msg color="#FF4D4D" style={{ marginTop: 8 }}>{error}</Msg>}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 8 }}>
                    <button
                      onClick={handleDeleteAccount}
                      disabled={loading || confirmDelete !== 'DELETE'}
                      style={{
                        padding: '10px 24px', borderRadius: 10,
                        background: confirmDelete === 'DELETE' ? '#FF4D4D' : 'rgba(255,77,77,0.15)',
                        color: confirmDelete === 'DELETE' ? '#fff' : 'rgba(255,77,77,0.4)',
                        border: 'none',
                        cursor: loading ? 'wait' : (confirmDelete === 'DELETE' ? 'pointer' : 'not-allowed'),
                        fontFamily: "'Space Grotesk', sans-serif",
                        fontSize: '0.8125rem', fontWeight: 500,
                        transition: 'all 0.2s',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {loading ? 'Deleting...' : 'Delete Account'}
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    </AppShell>
  );
};

function SectionHeader({ title, subtitle, colors, isMobile }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <h3 style={{
        fontSize: isMobile ? '0.9375rem' : '1rem',
        fontWeight: 600, color: colors.text,
        margin: 0,
      }}>{title}</h3>
      {subtitle && (
        <p style={{
          fontSize: '0.8125rem', color: colors.textDim,
          margin: '6px 0 0 0', lineHeight: 1.5,
        }}>{subtitle}</p>
      )}
    </div>
  );
}

function Field({ label, children, colors }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <label style={{
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: '0.6875rem', color: colors?.textDim || 'rgba(237,238,240,0.55)',
        letterSpacing: '0.06em', textTransform: 'uppercase',
        fontWeight: 500,
      }}>{label}</label>
      {children}
    </div>
  );
}

function Msg({ color, children, style }) {
  return (
    <div style={{
      fontSize: '0.8125rem', color, lineHeight: 1.5,
      padding: '8px 12px', borderRadius: 8,
      background: `${color}10`,
      border: `1px solid ${color}25`,
      ...style,
    }}>{children}</div>
  );
}

function SubmitButton({ loading, colors, isMobile, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      style={{
        padding: '11px 28px', borderRadius: 10,
        background: colors.accentGrad, color: '#fff',
        border: 'none', cursor: loading ? 'wait' : 'pointer',
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: '0.8125rem', fontWeight: 600,
        boxShadow: `0 4px 16px ${colors.accentGlow}`,
        opacity: loading ? 0.7 : 1,
        transition: 'all 0.2s',
        width: isMobile ? '100%' : 'auto',
        whiteSpace: 'nowrap',
      }}
    >
      {loading ? 'Processing...' : children}
    </button>
  );
}

function ToggleRow({ label, description, enabled, onToggle, colors, isMobile }) {
  return (
    <div style={{
      display: 'flex', alignItems: isMobile ? 'flex-start' : 'center',
      justifyContent: 'space-between',
      padding: '14px 0',
      borderBottom: `1px solid ${colors.divider}`,
      gap: isMobile ? 12 : 16,
      flexDirection: isMobile ? 'column' : 'row',
    }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: '0.8125rem', color: colors.text, fontWeight: 500 }}>{label}</div>
        <div style={{ fontSize: '0.75rem', color: colors.textDim, marginTop: 3, lineHeight: 1.5 }}>{description}</div>
      </div>
      <button
        onClick={onToggle}
        style={{
          width: 42, height: 24, borderRadius: 12, border: 'none', cursor: 'pointer',
          background: enabled ? colors.accent : 'rgba(255,255,255,0.12)',
          position: 'relative', transition: 'background 0.2s', flexShrink: 0,
          alignSelf: isMobile ? 'flex-start' : 'center',
        }}
      >
        <div style={{
          width: 18, height: 18, borderRadius: '50%',
          background: enabled ? '#fff' : 'rgba(255,255,255,0.4)',
          position: 'absolute', top: 3,
          left: enabled ? 21 : 3,
          transition: 'left 0.2s',
        }} />
      </button>
    </div>
  );
}

export default SettingsPage;
