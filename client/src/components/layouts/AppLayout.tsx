import { Outlet, useLocation } from 'react-router-dom';
import { PageContainer } from '@/components/common/PageContainer';
import { PendingApprovalBanner } from '@/components/common/PendingApprovalBanner';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { Footer } from '@/layout/Footer';
import { Navbar } from '@/layout/Navbar';
import { Sidebar } from '@/layout/Sidebar';

function NoAccessNotice() {
  const { profile } = useAuth();
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-xl border border-border bg-card px-6 py-14 text-center shadow-xs">
      <div className="seal-stamp h-11 w-11 rounded-xl text-base font-bold">D</div>
      <h2 className="text-balance text-lg font-semibold text-foreground">Access pending</h2>
      <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
        Your account {profile?.email ? `(${profile.email})` : ''} is active but has no role assigned
        yet. Ask a tenant administrator to grant a role and branch before records become visible.
      </p>
    </div>
  );
}

export function AppLayout() {
  const { permissions, guardian, tenant, homeTenantId, switchSchool } = useWorkspace();
  const location = useLocation();
  const backgroundPathname = (
    location.state as { backgroundLocation?: { pathname?: string } } | null
  )?.backgroundLocation?.pathname;
  const routeKeyPath = backgroundPathname ?? location.pathname;
  const isAway = Boolean(tenant && tenant.id !== homeTenantId);

  return (
    <div className="flex min-h-screen w-full bg-background">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar />
        <PendingApprovalBanner />

        {isAway ? (
          <div className="border-b border-primary/20 bg-primary/5 px-3 py-1.5 text-xs text-foreground sm:px-4 md:px-5 print:hidden">
            <PageContainer width="wide" className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span className="min-w-0 truncate">
                Viewing <span className="font-semibold">{tenant?.name}</span> — not your home school.
              </span>
              <button
                type="button"
                onClick={() => void switchSchool(null)}
                className="ml-auto shrink-0 font-medium text-primary underline-offset-2 hover:underline"
              >
                Return home
              </button>
            </PageContainer>
          </div>
        ) : null}

        <PageContainer
          as="main"
          width="wide"
          className="min-w-0 flex-1 px-3 py-5 sm:px-4 md:px-5 md:py-6"
        >
          {permissions.length === 0 && !guardian ? (
            <NoAccessNotice />
          ) : (
            <div key={`${routeKeyPath}:${tenant?.id ?? 'none'}`} className="scroll-reveal">
              <Outlet />
            </div>
          )}
        </PageContainer>

        <Footer />
      </div>
    </div>
  );
}
