import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { DoorOpen, Megaphone, ShieldCheck } from 'lucide-react';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WalletAccessDenied } from '@/components/wallets/WalletAccessDenied';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchMyChildren } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { parKeys } from '@/lib/par-keys';
import { listPortalAnnouncements } from '@/lib/portalsApi';
import { listStudentPassouts } from '@/lib/visitorsApi';
import type { PortalAnnouncement, StudentPassout } from '@/types/types';
import { GuardianWorkspaceShell } from './GuardianWorkspaceShell';

export default function GuardianNoticesPage() {
  const { tenant, guardian, canPar, isPlatformAdmin } = useWorkspace();
  const [announcements, setAnnouncements] = useState<PortalAnnouncement[]>([]);
  const [passouts, setPassouts] = useState<StudentPassout[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);

  const canReadOwn = canPar('PAR_READ_OWN');
  const schoolId = tenant?.id ?? '';

  const { data: children = [], isLoading: childrenLoading } = useQuery({
    queryKey: parKeys.myChildren(),
    queryFn: fetchMyChildren,
    enabled: canReadOwn && Boolean(guardian),
  });

  useEffect(() => {
    if (!schoolId) {
      setLoadingFeed(false);
      return;
    }
    let cancelled = false;
    setLoadingFeed(true);
    Promise.all([
      listPortalAnnouncements({
        schoolId,
        audiences: ['ALL', 'PARENTS', 'CLASSROOM'],
      }),
      listStudentPassouts(schoolId),
    ])
      .then(([notices, gatePassouts]) => {
        if (cancelled) return;
        const childIds = new Set(children.map((c) => c.student_id));
        setAnnouncements(notices);
        setPassouts(
          childIds.size > 0
            ? gatePassouts.filter((p) => p.studentId && childIds.has(p.studentId))
            : gatePassouts
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingFeed(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, children]);

  if (!canReadOwn) {
    return (
      <WalletAccessDenied
        message="You need a linked guardian account to view school notices and gate passouts."
        fallbackTo="/"
        fallbackLabel="Back to dashboard"
      />
    );
  }

  return (
    <GuardianWorkspaceShell
      title="Notices & Gate Releases"
      description="School and class updates alongside verified gate pickup passouts authorised for your family."
      actions={
        <Button asChild size="sm" variant="outline">
          <Link to="/profile/children">View all children</Link>
        </Button>
      }
    >
      {childrenLoading || loadingFeed ? (
        <LoadingBlock label="Loading family notices and gate logs" />
      ) : isPlatformAdmin && !guardian ? (
        <EmptyState
          title="Super Admin Guardian Preview"
          description="Sign in as a Parent account or assign a guardian profile to view family-scoped announcements."
          action={
            <Button asChild size="sm">
              <Link to="/admin/parents">Open Parent Directory</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">
                  School & Class Notices
                </h2>
              </div>
              <span className="text-xs text-muted-foreground tabular-nums">
                {announcements.length} updates
              </span>
            </div>
            {announcements.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">
                No school or classroom notices published right now.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {announcements.map((item) => (
                  <div key={item.id} className="space-y-1.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">{item.title}</p>
                      {item.priority === 'IMPORTANT' ? (
                        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                          Important
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{item.body}</p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {item.published_by_name ?? 'School Office'} ·{' '}
                      {item.classroom_name ?? item.target_audience} ·{' '}
                      {formatDate(item.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <DoorOpen className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">
                  Authorized Gate Pickups & Exeats
                </h2>
              </div>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
            {passouts.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">
                No early gate passouts or weekend exeats recorded for your children.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Learner</th>
                      <th className="px-4 py-2.5">Authorized Collector</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {passouts.map((pas) => (
                      <tr key={pas.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground tabular-nums">
                          {pas.passoutCode}
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">
                          {pas.studentName}
                          <p className="text-xs font-normal text-muted-foreground">{pas.reason}</p>
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {pas.collectorName}
                          <p className="text-xs text-muted-foreground">
                            {pas.relationship} · {pas.gateName}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-foreground">
                          {pas.status.replace('_', ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </GuardianWorkspaceShell>
  );
}
