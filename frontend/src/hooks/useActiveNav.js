import { useLocation } from 'react-router-dom';
import { ALL_NAV_LINKS } from '../constants/navigation';
import { ROUTES } from '../constants/routes';

/**
 * Returns the id of the currently active nav item by matching the
 * current pathname against registered route paths.
 */
export function useActiveNav() {
  const { pathname } = useLocation();

  if (pathname === ROUTES.DASHBOARD || pathname === ROUTES.DASHBOARD + '/') {
    return 'dashboard';
  }
  if (pathname.startsWith(ROUTES.SETTINGS)) {
    return 'settings';
  }
  if (pathname.startsWith('/admin')) {
    return 'admin';
  }
  if (pathname.startsWith('/job/')) {
    return 'jobs';
  }

  const match = ALL_NAV_LINKS.find(
    (l) => pathname.startsWith(l.path) && l.path !== ROUTES.DASHBOARD
  );
  return match?.id || null;
}