import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarClock,
  ClipboardList,
  DoorOpen,
  Settings,
  ShieldAlert,
  UserCheck,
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
import type { VisitorsWorkspaceState } from './useVisitorsWorkspace';

interface VisitorsWorkspaceShellProps {
  workspace: VisitorsWorkspaceState;
  title: string;
  description: string;
  children: ReactNode;
  actions?: ReactNode;
  allowWhenDisabled?: boolean;
}

const visitorNavLinks = [
  { label: 'Gate Log', to: '/visitors', icon: ClipboardList, exact: true },
  { label: 'Expected Visits', to: '/visitors/expected', icon: CalendarClock, exact: true },
  { label: 'Student Passouts', to: '/visitors/passouts', icon: DoorOpen, exact: true },
  { label: 'Watchlist', to: '/visitors/security', icon: ShieldAlert, exact: true },
  { label: 'Gate Reports', to: '/visitors/reports', icon: BarChart3, exact: true },
  { label: 'Gate Settings', to: '/visitors/settings', icon: Settings, exact: true },
];

export function VisitorsWorkspaceShell({
  workspace,
  title,
  description,
  children,
  actions,
  allowWhenDisabled = false,
}: VisitorsWorkspaceShellProps) {
  const {
    hasAccess,
    canManageVisitors,
    scopedBranches,
    currentBranchId,
    setCurrentBranchId,
    settings,
    loading,
    saving,
    error,
    load,
    toggleVisitors,
  } = workspace;
  const location = useLocation();
  const navigate = useNavigate();

  if (!hasAccess) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Campus Security & Reception"
          title="Visitors Management"
          description="Visitor logs and safeguarding records require the Visitors module permission."
        />
        <div
          role="alert"
          className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground"
        >
          Ask a tenant administrator to grant the Visitors permission in{' '}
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
          eyebrow="Campus Security & Reception"
          title={title}
          description="Loading gate register and safeguarding records."
        />
        <LoadingBlock label="Loading Visitors records" />
      </div>
    );
  }

  const branchControl =
    scopedBranches.length > 1 ? (
      <Select value={currentBranchId} onValueChange={(value) => setCurrentBranchId(value)}>
        <SelectTrigger className="w-44" aria-label="Visitors branch filter">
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
        eyebrow="Campus Security & Reception"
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
        aria-label="Visitors sections"
        className="flex items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted/40 p-1"
      >
        {visitorNavLinks.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);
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
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">Enable Visitors Management first</h2>
                <p className="text-sm text-muted-foreground">
                  Gate logs, visitor passes, pre-registrations, and safeguarding checks stay inactive until enabled.
                </p>
              </div>
            </div>
            {canManageVisitors ? (
              <Button
                disabled={saving}
                onClick={async () => {
                  await toggleVisitors(true);
                  navigate('/visitors/settings');
                }}
              >
                {saving ? 'Enabling...' : 'Enable Visitors Module'}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">
                Ask a school administrator to enable the Visitors module in Gate Settings.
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
