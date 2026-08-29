import { useState, useEffect } from 'react';
import { authService } from '../services/authService';

/**
 * Central auth hook. Validates the stored token on mount, exposes the
 * current user and helpers for login / logout.
 *
 * @returns {{ user, checkingSession, handleLoginSuccess, handleLogout }}
 */
export function useAuth() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const ctrl = new AbortController();

    if (!authService.hasToken()) {
      setCheckingSession(false);
      return;
    }

    authService
      .me({ signal: ctrl.signal })
      .then(setUser)
      .catch(() => { if (!ctrl.signal.aborted) authService.logout(); })
      .finally(() => { if (!ctrl.signal.aborted) setCheckingSession(false); });

    return () => ctrl.abort();
  }, []);

  const handleLoginSuccess = (userData) => setUser(userData);

  const handleLogout = () => {
    authService.logout();
    setUser(null);
  };

  return { user, checkingSession, handleLoginSuccess, handleLogout };
}