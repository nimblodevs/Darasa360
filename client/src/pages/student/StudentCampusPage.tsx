import { useEffect, useState } from 'react';
import { BedDouble, BookOpen, Bus, Trophy } from 'lucide-react';
import { LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { formatDate } from '@/lib/format';
import { fetchStudentPortalSnapshot } from '@/lib/portalsApi';
import { getParentChildTransport } from '@/lib/transportApi';
import type { StudentPortalSnapshot, TransportAuthorizedPerson, TransportEnrolment } from '@/types/types';
import { StudentWorkspaceShell } from './StudentWorkspaceShell';

export default function StudentCampusPage() {
  const { tenant, student } = useWorkspace();
  const [snapshot, setSnapshot] = useState<StudentPortalSnapshot | null>(null);
  const [transportInfo, setTransportInfo] = useState<{
    enrolment: TransportEnrolment | null;
    tripStatus: string;
    authorizedPersons: TransportAuthorizedPerson[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const schoolId = tenant?.id ?? student?.tenant_id ?? '';
  const studentId = student?.id ?? '';

  useEffect(() => {
    if (!schoolId || !student) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchStudentPortalSnapshot({ schoolId, student }),
      getParentChildTransport(student.id, schoolId).catch(() => null),
    ])
      .then(([snap, tr]) => {
        if (cancelled) return;
        setSnapshot(snap);
        setTransportInfo(tr);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, student, studentId]);

  const loans = snapshot?.academics.librarySummary.loans ?? [];
  const activities = snapshot?.activities ?? [];
  const events = snapshot?.upcomingEvents ?? [];
  const boarding = snapshot?.academics.boarding ?? null;

  return (
    <StudentWorkspaceShell
      title="Campus Life & Services"
      description="Your borrowed library books, co-curricular clubs, upcoming trips, boarding placement, and bus route details."
    >
      {loading ? (
        <LoadingBlock label="Loading campus life records" />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="rounded-xl border border-border bg-card">
              <CardHeader className="flex flex-row items-center gap-2.5 border-b border-border/60 pb-3">
                <BedDouble className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">Boarding Allocation</CardTitle>
              </CardHeader>
              <CardContent className="pt-4 text-sm">
                {boarding ? (
                  <dl className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-xs text-muted-foreground">Hostel</dt>
                      <dd className="font-medium text-foreground">{boarding.hostelName}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Room &amp; Bed</dt>
                      <dd className="font-medium text-foreground">
                        {boarding.roomNumber ?? '—'} · {boarding.bedLabel ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Status</dt>
                      <dd className="mt-0.5">
                        <StatusBadge
                          label={boarding.boardingStatus ?? 'ACTIVE'}
                          tone="positive"
                        />
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Registered as a day scholar (no active hostel bed allocation).
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-xl border border-border bg-card">
              <CardHeader className="flex flex-row items-center gap-2.5 border-b border-border/60 pb-3">
                <Bus className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">School Transport</CardTitle>
              </CardHeader>
              <CardContent className="pt-4 text-sm">
                {transportInfo?.enrolment ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium text-foreground">
                        {transportInfo.enrolment.routeName ?? 'Assigned Route'}
                      </p>
                      <StatusBadge label={transportInfo.enrolment.status} tone="positive" />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Stop: {transportInfo.enrolment.stopName} · {transportInfo.tripStatus}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No active school transport route enrolment for this term.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <section className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                <div>
                  <h2 className="text-base font-semibold text-foreground">My Library Loans</h2>
                  <p className="text-xs text-muted-foreground">
                    {snapshot?.academics.librarySummary.activeLoansCount ?? 0} active ·{' '}
                    {snapshot?.academics.librarySummary.overdueLoansCount ?? 0} overdue
                  </p>
                </div>
              </div>
            </div>
            {loans.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground">
                You currently have no borrowed library books on record.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Book Title</th>
                      <th className="px-4 py-2.5">Copy No.</th>
                      <th className="px-4 py-2.5">Issued</th>
                      <th className="px-4 py-2.5">Due Date</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loans.map((loan) => (
                      <tr key={loan.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium text-foreground">{loan.bookTitle}</td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground">
                          {loan.accessionNumber}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground">
                          {formatDate(loan.issuedDate)}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground">
                          {formatDate(loan.dueDate)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            label={loan.status}
                            tone={
                              loan.status === 'RETURNED'
                                ? 'positive'
                                : loan.status === 'OVERDUE'
                                  ? 'critical'
                                  : 'neutral'
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-primary" />
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Co-curricular Clubs &amp; Events
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Active memberships and scheduled events
                  </p>
                </div>
              </div>
            </div>
            {activities.length === 0 && events.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground">
                You are not yet enrolled in any co-curricular club or upcoming trip.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Club / Sport</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Role / Event</th>
                      <th className="px-4 py-2.5">Status / Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {activities.map((act) => (
                      <tr key={act.activityId} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium text-foreground">{act.name}</td>
                        <td className="px-4 py-3 text-muted-foreground">{act.type}</td>
                        <td className="px-4 py-3 text-muted-foreground">{act.role}</td>
                        <td className="px-4 py-3">
                          <StatusBadge label={act.status} tone="positive" />
                        </td>
                      </tr>
                    ))}
                    {events.map((ev) => (
                      <tr key={ev.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium text-foreground">{ev.activityName}</td>
                        <td className="px-4 py-3 text-muted-foreground">{ev.type}</td>
                        <td className="px-4 py-3 text-foreground">
                          {ev.title} ({ev.venue})
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground">
                          {formatDate(ev.event_date)}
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
    </StudentWorkspaceShell>
  );
}
