import { Navigate, useLocation } from 'react-router-dom';
import { authService } from '../services/authService';
import { useState, useEffect } from 'react';

export default function AdminProtectedRoute({ children }) {
  const location = useLocation();
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!authService.hasToken()) {
      setChecking(false);
      return;
    }
    authService.me()
      .then((user) => { setIsAdmin(user.role === 'admin'); })
      .catch(() => { setIsAdmin(false); })
      .finally(() => { setChecking(false); });
  }, []);

  if (checking) return null;
  if (!authService.hasToken()) return <Navigate to="/login" state={{ from: location }} replace />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  return children;
}
