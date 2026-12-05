import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bus, Settings, ShieldCheck, MapPin, Users, Truck, AlertTriangle, BarChart3 } from 'lucide-react';
import { PageContainer } from '@/components/common/PageContainer';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { TransportWorkspaceState } from './useTransportWorkspace';

interface TransportWorkspaceShellProps {
  workspace: TransportWorkspaceState;
  title: string;
  description: string;
  children: ReactNode;
  allowWhenDisabled?: boolean;
}

const transportNavLinks = [
  { label: 'Settings', to: '/transport/settings', icon: Settings },
  { label: 'Live Trips', to: '/transport/trips', icon: Bus },
  { label: 'Change Requests', to: '/transport/change-requests', icon: ShieldCheck },
  { label: 'Enrolments', to: '/transport/enrolments', icon: Users },
  { label: 'Routes & Stops', to: '/transport/routes', icon: MapPin },
  { label: 'Vehicles', to: '/transport/vehicles', icon: Truck },
  { label: 'Crew', to: '/transport/crew', icon: Users },
  { label: 'Incidents', to: '/transport/incidents', icon: AlertTriangle },
  { label: 'Reports', to: '/reports/transport', icon: BarChart3 },
];

export function TransportWorkspaceShell({
  workspace,
  title,
  description,
  children,
  allowWhenDisabled = false,
}: TransportWorkspaceShellProps) {
  const { tenantId, settings, loading, toggleTransport, isAdmin } = workspace;
  const navigate = useNavigate();

  if (loading) {
    return (
      <PageContainer>
        <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          Loading transport module...
        </div>
      </PageContainer>
    );
  }

  if (settings && !settings.isEnabled && !allowWhenDisabled) {
    return (
      <PageContainer>
        <PageHeader title="Transport & Safeguarding Module" description="School transport is currently disabled." />
        <Card className="mt-6 border-dashed">
          <CardContent className="flex flex-col items-center justify-center p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-4">
              <Bus className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">Transport module is disabled</h3>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Enable school transport to manage routes, live trip manifests, vehicle compliance logs, and safeguarding handovers.
            </p>
            {isAdmin ? (
              <Button
                className="mt-6"
                onClick={async () => {
                  await toggleTransport(true);
                  navigate('/transport/settings');
                }}
              >
                Enable Transport Module
              </Button>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">Contact your school administrator to enable transport.</p>
            )}
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="space-y-6">
        <PageHeader
          title={title}
          description={description}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Transport Active ({tenantId.slice(0, 8)})
              </span>
            </div>
          }
        />

        <div className="flex items-center gap-1.5 overflow-x-auto rounded-lg border border-border bg-muted/30 p-1.5 text-sm">
          {transportNavLinks.map((item) => {
            const Icon = item.icon;
            const active = window.location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </div>

        {children}
      </div>
    </PageContainer>
  );
}
