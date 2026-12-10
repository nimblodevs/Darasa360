import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BellRing, UserCircle, Users, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { cn } from '@/lib/utils';

const GUARDIAN_TABS = [
  { to: '/profile/children', label: 'My Children', icon: Users },
  { to: '/profile/notices', label: 'Notices & Gate Passes', icon: BellRing },
  { to: '/wallet', label: 'Family Wallet', icon: Wallet },
  { to: '/profile', label: 'My Profile', icon: UserCircle, exact: true },
];

export function GuardianWorkspaceShell({
  eyebrow = 'Guardian Portal',
  title,
  description,
  actions,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const { tenant } = useWorkspace();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${eyebrow} · ${tenant?.name ?? 'School Family Workspace'}`}
        title={title}
        description={description}
        actions={actions}
      />

      <nav
        aria-label="Guardian Portal Navigation"
        className="flex flex-wrap items-center gap-1 border-b border-border pb-2"
      >
        {GUARDIAN_TABS.map((tab) => {
          const isActive = tab.exact
            ? pathname === tab.to
            : pathname === tab.to || pathname.startsWith(`${tab.to}/`);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {children}
    </div>
  );
}
