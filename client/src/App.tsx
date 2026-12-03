import React, { useEffect } from 'react';
import {
  BrowserRouter as Router,
  Navigate,
  Route,
  Routes,
  useLocation,
  type Location,
} from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import IntersectObserver from '@/components/common/IntersectObserver';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { useAuth } from '@/contexts/AuthContext';
import { WorkspaceProvider, useWorkspace } from '@/contexts/WorkspaceContext';
import { RouteGuard } from '@/components/common/RouteGuard';
import { AppLayout } from '@/components/layouts/AppLayout';
import { queryClient } from '@/lib/query-client';
import { applyTheme, useUiStore } from '@/stores/useUiStore';
import DocumentPreviewPage from './pages/DocumentPreviewPage';
import DashboardPage from './pages/DashboardPage';
import LandingPage from './pages/LandingPage';
import NotFoundPage from './pages/NotFoundPage';
import AdminWalletAdjustmentModal from './pages/admin/AdminWalletAdjustmentModal';

import { routes } from './routes';

function PlatformAdminOnly({ children }: { children: React.ReactNode }) {
  const { loading: authLoading } = useAuth();
  const { isPlatformAdmin, loading: workspaceLoading } = useWorkspace();

  if (authLoading || workspaceLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  return isPlatformAdmin ? <>{children}</> : <Navigate to="/" replace />;
}

function AppRoutes() {
  const { user } = useAuth();
  const location = useLocation();
  const state = location.state as { backgroundLocation?: Location } | null;
  const backgroundLocation = state?.backgroundLocation;

  return (
    <>
      <Routes location={backgroundLocation || location}>
        <Route path="/" element={user ? <AppLayout /> : <LandingPage />}>
          {user ? <Route index element={<DashboardPage />} /> : null}
        </Route>
        {routes
          .filter((route) => route.public)
          .map((route) => (
            <Route key={route.path} path={route.path} element={route.element} />
          ))}
        <Route element={<AppLayout />}>
          {routes
            .filter((route) => !route.public && route.path !== '/')
            .map((route) => (
              <Route
                key={route.path}
                path={route.path}
                element={
                  route.platformOnly ? (
                    <PlatformAdminOnly>{route.element}</PlatformAdminOnly>
                  ) : (
                    route.element
                  )
                }
              />
            ))}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      {backgroundLocation ? (
        <Routes>
          <Route path="/documents/preview" element={<DocumentPreviewPage />} />
          <Route
            path="/admin/wallets/:parentId/credit"
            element={<AdminWalletAdjustmentModal mode="CREDIT" />}
          />
          <Route
            path="/admin/wallets/:parentId/debit"
            element={<AdminWalletAdjustmentModal mode="DEBIT" />}
          />
        </Routes>
      ) : null}
    </>
  );
}

const App: React.FC = () => {
  const theme = useUiStore((state) => state.theme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <AuthProvider>
          <WorkspaceProvider>
            <RouteGuard>
              <IntersectObserver />
              <AppRoutes />
              <Toaster />
            </RouteGuard>
          </WorkspaceProvider>
        </AuthProvider>
      </Router>
    </QueryClientProvider>
  );
};

export default App;