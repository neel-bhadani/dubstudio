import { Navigate, useLocation } from 'react-router-dom';
import { authService } from '../services/authService';

export default function ProtectedRoute({ children }) {
  const location = useLocation();

  if (!authService.hasToken()) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
