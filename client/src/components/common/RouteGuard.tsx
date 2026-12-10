import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useOptionalWorkspace } from '@/contexts/WorkspaceContext';
import { routes } from '@/routes';

interface RouteGuardProps {
  children: React.ReactNode;
}

// System-level public routes (no need to register in routes.tsx)
const SYSTEM_PUBLIC_ROUTES = ['/', '/login', '/403', '/404'];

// Derived from routes.tsx: all routes marked with public: true
const routePublicPaths = routes.filter((r) => r.public).map((r) => r.path);

const PUBLIC_ROUTES = [...SYSTEM_PUBLIC_ROUTES, ...routePublicPaths];

function matchPublicRoute(path: string, patterns: string[]) {
  return patterns.some((pattern) => {
    if (pattern.includes('*')) {
      const regex = new RegExp('^' + pattern.replace('*', '.*') + '$');
      return regex.test(path);
    }
    return path === pattern;
  });
}

export function isTeacherAllowedPath(pathname: string): boolean {
  if (matchPublicRoute(pathname, PUBLIC_ROUTES)) return true;
  if (pathname === '/' || pathname === '/overview') return true;
  if (pathname === '/teacher' || pathname.startsWith('/teacher/')) return true;
  if (
    pathname === '/library' ||
    pathname === '/library/loans' ||
    pathname === '/library/reports'
  ) {
    return true;
  }
  return false;
}

export function RouteGuard({ children }: RouteGuardProps) {
  const { user, loading } = useAuth();
  const workspace = useOptionalWorkspace();
  const navigate = useNavigate();
  const location = useLocation();

  const isTeacherOnly = Boolean(
    user &&
      workspace &&
      !workspace.loading &&
      workspace.portalPersona === 'TEACHER' &&
      !workspace.isAdmin &&
      !workspace.isPlatformAdmin
  );

  useEffect(() => {
    if (loading) return;

    const isPublic = matchPublicRoute(location.pathname, PUBLIC_ROUTES);

    if (!user && !isPublic) {
      navigate('/login', { state: { from: location.pathname }, replace: true });
      return;
    }

    if (isTeacherOnly && !isTeacherAllowedPath(location.pathname)) {
      navigate('/', { replace: true });
    }
  }, [user, loading, isTeacherOnly, location.pathname, navigate]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return <>{children}</>;
}