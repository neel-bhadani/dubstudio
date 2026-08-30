import { useState, useEffect, useCallback } from 'react';
import { useTheme } from '../../components/shared/ThemeContext';
import { useToast } from '../../components/shared/Toast';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminService } from '../../services/adminService';
import { useIsMobile } from '../../hooks/useMediaQuery';

const AdminUsersPage = ({ onLogout }) => {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const isMobile = useIsMobile();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [editUser, setEditUser] = useState(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const [resetPwUser, setResetPwUser] = useState(null);
  const [resetPw, setResetPw] = useState('');
  const [resetPwSaving, setResetPwSaving] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminService.listUsers({ page, limit: 20, search });
      setUsers(data.users);
      setTotal(data.total);
      setPages(data.pages);
    } catch {
      showToast('Failed to load users', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleToggleRole = async (userId) => {
    try {
      await adminService.toggleUserRole(userId);
      showToast('Role updated', 'success');
      fetchUsers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (userId, name) => {
    if (!confirm(`Delete user "${name}"? This cannot be undone.`)) return;
    try {
      await adminService.deleteUser(userId);
      showToast('User deleted', 'success');
      fetchUsers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openEdit = (u) => {
    setEditUser(u);
    setEditFirstName(u.first_name || '');
    setEditLastName(u.last_name || '');
    setEditUsername(u.username || '');
    setEditEmail(u.email || '');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setEditSaving(true);
    try {
      await adminService.updateUser(editUser._id, {
        first_name: editFirstName.trim(),
        last_name: editLastName.trim(),
        username: editUsername.trim(),
        email: editEmail.trim(),
      });
      showToast('Profile updated', 'success');
      setEditUser(null);
      fetchUsers();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setEditSaving(false);
    }
  };

  const openResetPw = (u) => {
    setResetPwUser(u);
    setResetPw('');
  };

  const handleResetPw = async (e) => {
    e.preventDefault();
    setResetPwSaving(true);
    try {
      await adminService.resetPassword(resetPwUser._id, resetPw);
      showToast('Password reset successfully', 'success');
      setResetPwUser(null);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setResetPwSaving(false);
    }
  };

  const inputStyle = {
    padding: '8px 12px', borderRadius: 6,
    border: `1px solid ${colors.divider}`,
    background: colors.surface,
    color: colors.text,
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 12, outline: 'none', width: '100%', boxSizing: 'border-box',
  };

  const labelStyle = {
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 10, color: colors.textDim,
    letterSpacing: '0.08em', textTransform: 'uppercase',
    marginBottom: 3, display: 'block',
  };

  return (
    <AdminShell onLogout={onLogout}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? 16 : 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'center', marginBottom: 24, flexDirection: isMobile ? 'column' : 'row', gap: 12 }}>
          <div>
            <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: isMobile ? 20 : 24, margin: 0, color: colors.text }}>Users</h1>
            <p style={{ color: colors.textDim, fontSize: 12, marginTop: 4, fontFamily: "'Space Grotesk', sans-serif" }}>{total} total users</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 6, padding: '9px 12px', width: isMobile ? '100%' : 260 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colors.textDim} strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search users..." style={{ background: 'transparent', border: 'none', outline: 'none', color: colors.text, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, flex: 1 }} />
          </div>
        </div>

        <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 8, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>Loading...</div>
          ) : users.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 48, color: colors.textDim, fontSize: 13, fontFamily: "'Space Grotesk', sans-serif" }}>No users found</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 600 }}>
                <thead>
                  <tr>
                    {['Name', 'Email', 'Role', 'Joined', 'Actions'].map((h) => (
                      <th key={h} style={{ textAlign: 'left', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: colors.textDim, padding: '12px 18px', borderBottom: `1px solid ${colors.divider}`, fontWeight: 500, fontFamily: "'JetBrains Mono', monospace" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {users.map((u, i) => (
                    <tr key={u._id} style={{ transition: 'background 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                      <td style={{ padding: '12px 18px', borderBottom: i < users.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 13, color: colors.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                        {u.first_name} {u.last_name}
                        <div style={{ fontSize: 11, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>@{u.username}</div>
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < users.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 12.5, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>{u.email}</td>
                      <td style={{ padding: '12px 18px', borderBottom: i < users.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                        <span style={{
                          fontSize: 10.5, padding: '3px 9px', borderRadius: 10,
                          background: u.role === 'admin' ? colors.accentDim : colors.surface2,
                          color: u.role === 'admin' ? colors.accent : colors.textDim,
                          fontFamily: "'JetBrains Mono', monospace",
                        }}>{u.role}</span>
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < users.length - 1 ? `1px solid ${colors.divider}` : 'none', fontSize: 11.5, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td style={{ padding: '12px 18px', borderBottom: i < users.length - 1 ? `1px solid ${colors.divider}` : 'none' }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button onClick={() => openEdit(u)} style={{ fontSize: 10.5, padding: '5px 10px', borderRadius: 5, border: `1px solid ${colors.accent}`, background: 'transparent', color: colors.accent, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>
                            Edit
                          </button>
                          <button onClick={() => openResetPw(u)} style={{ fontSize: 10.5, padding: '5px 10px', borderRadius: 5, border: `1px solid ${colors.borderStrong}`, background: 'transparent', color: colors.textDim, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>
                            Reset PW
                          </button>
                          <button onClick={() => handleToggleRole(u._id)} style={{ fontSize: 10.5, padding: '5px 10px', borderRadius: 5, border: `1px solid ${colors.borderStrong}`, background: 'transparent', color: colors.textDim, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>
                            {u.role === 'admin' ? 'Demote' : 'Promote'}
                          </button>
                          <button onClick={() => handleDelete(u._id, `${u.first_name} ${u.last_name}`)} style={{ fontSize: 10.5, padding: '5px 10px', borderRadius: 5, border: `1px solid ${colors.error}`, background: 'transparent', color: colors.error, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, padding: '14px 18px', borderTop: `1px solid ${colors.divider}` }}>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} style={{ fontSize: 11, padding: '6px 12px', borderRadius: 5, border: `1px solid ${colors.divider}`, background: colors.surface, color: page <= 1 ? colors.textFaint : colors.text, cursor: page <= 1 ? 'default' : 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Prev</button>
              <span style={{ fontSize: 11, color: colors.textDim, fontFamily: "'JetBrains Mono', monospace", alignSelf: 'center' }}>Page {page} of {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)} style={{ fontSize: 11, padding: '6px 12px', borderRadius: 5, border: `1px solid ${colors.divider}`, background: colors.surface, color: page >= pages ? colors.textFaint : colors.text, cursor: page >= pages ? 'default' : 'pointer', fontFamily: "'JetBrains Mono', monospace" }}>Next</button>
            </div>
          )}
        </div>
      </div>

      {editUser && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }}>
          <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 12, padding: isMobile ? 20 : 28, width: '100%', maxWidth: 420, position: 'relative' }}>
            <button onClick={() => setEditUser(null)} style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', color: colors.textDim, cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>✕</button>
            <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600, fontSize: 16, color: colors.text, margin: '0 0 4px' }}>Edit Profile</h3>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: colors.textDim, margin: '0 0 18px' }}>@{editUser.username}</p>
            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={labelStyle}>First Name</label>
                <input value={editFirstName} onChange={(e) => setEditFirstName(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Last Name</label>
                <input value={editLastName} onChange={(e) => setEditLastName(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Username</label>
                <input value={editUsername} onChange={(e) => setEditUsername(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Email</label>
                <input value={editEmail} onChange={(e) => setEditEmail(e.target.value)} type="email" style={inputStyle} />
              </div>
              <button type="submit" disabled={editSaving} style={{ padding: '10px 20px', borderRadius: 6, background: colors.accentGrad, color: '#06070A', border: 'none', cursor: editSaving ? 'wait' : 'pointer', fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, fontWeight: 500, opacity: editSaving ? 0.7 : 1 }}>
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>
      )}

      {resetPwUser && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }}>
          <div style={{ background: colors.surface, border: `1px solid ${colors.divider}`, borderRadius: 12, padding: isMobile ? 20 : 28, width: '100%', maxWidth: 420, position: 'relative' }}>
            <button onClick={() => setResetPwUser(null)} style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', color: colors.textDim, cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>✕</button>
            <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 600, fontSize: 16, color: colors.text, margin: '0 0 4px' }}>Reset Password</h3>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: colors.textDim, margin: '0 0 18px' }}>@{resetPwUser.username}</p>
            <form onSubmit={handleResetPw} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={labelStyle}>New Password</label>
                <input value={resetPw} onChange={(e) => setResetPw(e.target.value)} type="password" placeholder="Min 6 characters" style={inputStyle} />
              </div>
              <button type="submit" disabled={resetPwSaving || resetPw.length < 6} style={{ padding: '10px 20px', borderRadius: 6, background: colors.accentGrad, color: '#06070A', border: 'none', cursor: resetPwSaving ? 'wait' : resetPw.length < 6 ? 'not-allowed' : 'pointer', fontFamily: "'Space Grotesk', sans-serif", fontSize: 12, fontWeight: 500, opacity: resetPwSaving || resetPw.length < 6 ? 0.7 : 1 }}>
                {resetPwSaving ? 'Resetting...' : 'Reset Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
};

export default AdminUsersPage;
