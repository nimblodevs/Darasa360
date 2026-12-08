import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bus,
  MapPin,
  Settings,
  Truck,
  Users,
} from 'lucide-react';
import { LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_BRANCHES } from '@/contexts/WorkspaceContext';
import type { TransportWorkspaceState } from './useTransportWorkspace';

interface TransportWorkspaceShellProps {
  workspace: TransportWorkspaceState;
  title: string;
  description: string;
  children: ReactNode;
  actions?: ReactNode;
  allowWhenDisabled?: boolean;
}

const transportNavLinks = [
  { label: 'Live Trips', to: '/transport/trips', icon: Bus },
  { label: 'Enrolments', to: '/transport/enrolments', icon: Users },
  { label: 'Routes & Stops', to: '/transport/routes', icon: MapPin },
  { label: 'School Fleet', to: '/transport/vehicles', icon: Truck },
  { label: 'Reports', to: '/reports/transport', icon: BarChart3 },
  { label: 'Settings', to: '/transport/settings', icon: Settings },
];

export function TransportWorkspaceShell({
  workspace,
  title,
  description,
  children,
  actions,
  allowWhenDisabled = false,
}: TransportWorkspaceShellProps) {
  const {
    hasAccess,
    canManageTransport,
    scopedBranches,
    currentBranchId,
    setCurrentBranchId,
    settings,
    loading,
    saving,
    error,
    load,
    toggleTransport,
  } = workspace;
  const location = useLocation();
  const navigate = useNavigate();

  if (!hasAccess) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Transport & Safeguarding"
          title="School Transport"
          description="Transport records require the Transport module permission."
        />
        <div
          role="alert"
          className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground"
        >
          Ask a tenant administrator to grant the Transport permission in{' '}
          <Link className="font-medium text-primary underline underline-offset-4" to="/roles">
            Roles &amp; permissions
          </Link>
          .
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Transport & Safeguarding"
          title={title}
          description="Loading school transport records."
        />
        <LoadingBlock label="Loading Transport records" />
      </div>
    );
  }

  const branchControl =
    scopedBranches.length > 1 ? (
      <Select value={currentBranchId} onValueChange={(value) => setCurrentBranchId(value)}>
        <SelectTrigger className="w-44" aria-label="Transport branch filter">
          <SelectValue placeholder="All branches" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_BRANCHES}>All branches</SelectItem>
          {scopedBranches.map((branch) => (
            <SelectItem key={branch.id} value={branch.id}>
              {branch.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : scopedBranches[0] ? (
      <span className="text-sm text-muted-foreground">{scopedBranches[0].name}</span>
    ) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Transport & Safeguarding"
        title={title}
        description={description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {branchControl}
            {actions}
          </div>
        }
      />

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-error-border bg-error-soft px-4 py-3 text-sm text-error sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            Try again
          </Button>
        </div>
      ) : null}

      <nav
        aria-label="Transport sections"
        className="flex items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted/40 p-1"
      >
        {transportNavLinks.map((item) => {
          const Icon = item.icon;
          const active =
            location.pathname === item.to ||
            (item.to === '/transport/trips' && location.pathname.startsWith('/transport/trips/'));
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-background text-foreground shadow-xs border border-border/60'
                  : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {settings && !settings.isEnabled && !allowWhenDisabled ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-4 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Bus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">Enable Transport first</h2>
                <p className="text-sm text-muted-foreground">
                  Routes, vehicles, enrolments, and live manifests stay inactive until Transport is enabled.
                </p>
              </div>
            </div>
            {canManageTransport ? (
              <Button
                disabled={saving}
                onClick={async () => {
                  await toggleTransport(true);
                  navigate('/transport/settings');
                }}
              >
                {saving ? 'Enabling...' : 'Enable Transport Module'}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">
                Ask a school administrator to enable the Transport module in Transport Settings.
              </p>
            )}
          </CardContent>
        </Card>
      ) : (
        children
      )}
    </div>
  );
}
