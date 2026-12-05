import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronsUpDown,
  Landmark,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Undo2,
} from 'lucide-react';
import { NotificationBell } from '@/components/common/NotificationBell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/AuthContext';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/useUiStore';

function SchoolSwitcher() {
  const { schools, tenant, homeTenantId, switchSchool, isPlatformAdmin } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState(false);

  if (!isPlatformAdmin) return null;

  const isAway = Boolean(tenant && tenant.id !== homeTenantId);
  const term = query.trim().toLowerCase();
  const filtered = schools.filter((school) =>
    term ? `${school.school_name} ${school.school_slug}`.toLowerCase().includes(term) : true
  );

  const choose = async (tenantId: string | null) => {
    setPending(true);
    try {
      await switchSchool(tenantId);
      setOpen(false);
      setQuery('');
    } finally {
      setPending(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          className="relative h-9 shrink-0 gap-2 border border-border bg-card px-2.5 md:max-w-[16rem]"
          aria-label="Switch school"
        >
          <Landmark className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
          <span className="hidden min-w-0 truncate text-sm md:inline">
            {tenant?.name ?? 'Select school'}
          </span>
          <ChevronsUpDown className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground md:block" />
          {isAway ? (
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="border-b border-border p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-8 pl-8 pr-2 text-sm"
              placeholder="Search schools"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
        {isAway ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => void choose(null)}
            className="flex w-full items-center gap-2 border-b border-border px-3 py-2 text-left text-sm text-primary transition-colors hover:bg-mint/60 disabled:opacity-50"
          >
            <Undo2 className="h-3.5 w-3.5 shrink-0" />
            {homeTenantId ? 'Return to home school' : 'Return to platform view'}
          </button>
        ) : null}
        <div className="max-h-72 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">No schools match.</p>
          ) : (
            filtered.map((school) => {
              const active = school.school_id === tenant?.id;
              return (
                <button
                  key={school.school_id}
                  type="button"
                  disabled={pending}
                  onClick={() => void choose(school.school_id)}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-mint/60 disabled:opacity-50',
                    active && 'bg-mint/80'
                  )}
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {school.school_name}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {school.school_slug} ·{' '}
                      {school.structure === 'MULTI_BRANCH' ? 'Multi-branch' : 'Standalone'} ·{' '}
                      {school.school_status}
                    </span>
                  </span>
                  {active ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> : null}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function BranchSwitcher() {
  const { currentBranchId, setCurrentBranchId, scopedBranches, isAdmin } = useWorkspace();
  const allowAll = isAdmin;

  return (
    <Select value={currentBranchId} onValueChange={setCurrentBranchId}>
      <SelectTrigger className="h-9 w-full min-w-0 max-w-[15rem] border-border bg-card text-sm">
        <SelectValue placeholder="Select branch" />
      </SelectTrigger>
      <SelectContent>
        {allowAll ? <SelectItem value={ALL_BRANCHES}>All branches</SelectItem> : null}
        {scopedBranches.map((branch) => (
          <SelectItem key={branch.id} value={branch.id}>
            {branch.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function UserMenu() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-9 gap-2 px-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-mint text-xs font-semibold text-forest">
            {profile ? initials(profile.first_name, profile.last_name) : '—'}
          </span>
          <span className="hidden max-w-[9rem] truncate text-sm md:inline">
            {profile ? `${profile.first_name} ${profile.last_name}` : 'Account'}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium">
            {profile ? `${profile.first_name} ${profile.last_name}` : 'Account'}
          </p>
          <p className="truncate text-xs text-muted-foreground">{profile?.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleSignOut} className="gap-2">
          <LogOut className="h-4 w-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DevRoleSwitcher() {
  const { profile, devRole, setDevRole } = useAuth();
  const { roles = [] } = useWorkspace();

  if (!profile) return null;

  const currentRoleLabel = devRole
    ? devRole.name
    : profile.is_platform_admin
    ? 'Platform Admin'
    : profile.role === 'admin'
    ? 'School Admin'
    : 'Teacher / User';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 border-dashed border-primary/50 bg-mint/40 px-2.5 text-xs font-medium text-primary hover:bg-mint"
          title="Development Role Switcher"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-accent animate-pulse" />
          <span className="hidden sm:inline">Role:</span>
          <span className="max-w-[8rem] truncate">{currentRoleLabel}</span>
          <ChevronsUpDown className="h-3 w-3 opacity-75" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 max-h-80 overflow-y-auto">
        <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          System Roles
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => setDevRole('platform_admin')}
          className={cn('gap-2 text-xs', profile.is_platform_admin && !devRole && 'font-bold text-primary')}
        >
          {profile.is_platform_admin && !devRole && <Check className="h-3.5 w-3.5" />}
          <span>Platform Admin</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => setDevRole('school_admin')}
          className={cn('gap-2 text-xs', !profile.is_platform_admin && profile.role === 'admin' && !devRole && 'font-bold text-primary')}
        >
          {!profile.is_platform_admin && profile.role === 'admin' && !devRole && <Check className="h-3.5 w-3.5" />}
          <span>School Admin</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => setDevRole('user')}
          className={cn('gap-2 text-xs', !profile.is_platform_admin && profile.role === 'user' && !devRole && 'font-bold text-primary')}
        >
          {!profile.is_platform_admin && profile.role === 'user' && !devRole && <Check className="h-3.5 w-3.5" />}
          <span>Teacher / User</span>
        </DropdownMenuItem>

        {roles.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              School Roles ({roles.length})
            </DropdownMenuLabel>
            {roles.map((r) => {
              const active = devRole?.id === r.id;
              return (
                <DropdownMenuItem
                  key={r.id}
                  onSelect={() => setDevRole(r.id, r)}
                  className={cn('gap-2 text-xs', active && 'font-bold text-primary')}
                >
                  {active && <Check className="h-3.5 w-3.5" />}
                  <span className="truncate">{r.name} ({r.scope_level})</span>
                </DropdownMenuItem>
              );
            })}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Navbar() {
  const { sidebarCollapsed, toggleSidebar, setMobileNavOpen, theme, toggleTheme } = useUiStore();

  return (
    <header className="landscape-band sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border/80 px-3 sm:px-4 md:px-5 print:hidden">
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 md:hidden"
        onClick={() => setMobileNavOpen(true)}
        aria-label="Open navigation"
      >
        <Menu className="h-5 w-5" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="hidden h-9 w-9 text-muted-foreground hover:text-forest md:inline-flex"
        onClick={toggleSidebar}
        aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {sidebarCollapsed ? (
          <PanelLeftOpen className="h-4 w-4" />
        ) : (
          <PanelLeftClose className="h-4 w-4" />
        )}
      </Button>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <SchoolSwitcher />
        <BranchSwitcher />
      </div>
      <DevRoleSwitcher />
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 text-muted-foreground hover:text-forest"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </Button>
      <NotificationBell />
      <UserMenu />
    </header>
  );
}
