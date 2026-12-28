import { useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
import { BoardingWorkspaceShell } from '@/components/boarding/BoardingWorkspaceShell';
import {
  getLocalDateInputValue,
  useBoardingWorkspace,
} from '@/components/boarding/useBoardingWorkspace';
import { EmptyState } from '@/components/common/EmptyState';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { assignBoardingStaff, endBoardingStaffAssignment } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { BoardingStaffRole } from '@/types/types';

const STAFF_ROLES: BoardingStaffRole[] = [
  'HOUSE_MASTER',
  'MATRON',
  'ASSISTANT',
  'WARDEN',
  'SECURITY',
];
const TODAY = getLocalDateInputValue();

function isOneOf<T extends string>(options: readonly T[], value: string): value is T {
  return options.some((option) => option === value);
}

function staffRoleLabel(role: BoardingStaffRole): string {
  return role
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function BoardingStaffPage() {
  const workspace = useBoardingWorkspace();
  const {
    canManageBoarding,
    hostels,
    staffAssignments,
    staffOptions,
    academicYears,
    hostelById,
    saving,
    runAction,
  } = workspace;

  const [selectedHostelId, setSelectedHostelId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [staffRole, setStaffRole] = useState<BoardingStaffRole>('HOUSE_MASTER');
  const [selectedYearId, setSelectedYearId] = useState('');
  const [staffStartDate, setStaffStartDate] = useState(TODAY);

  const selectedHostel =
    hostels.find((hostel) => hostel.id === selectedHostelId) ?? hostels[0] ?? null;

  const selectedYearIdResolved =
    academicYears.find((year) => year.id === selectedYearId)?.id ??
    academicYears.find((year) => year.is_current)?.id ??
    academicYears[0]?.id ??
    '';

  const staffNameById = new Map(
    staffOptions.map((staff) => [staff.id, `${staff.first_name} ${staff.last_name}`])
  );

  const staffPagination = usePagination(staffAssignments);

  async function saveStaffAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedHostel || !staffId || !selectedYearIdResolved) {
      toast.error('Choose a hostel, staff member and academic year.');
      return;
    }
    await runAction(
      () =>
        assignBoardingStaff({
          hostel_id: selectedHostel.id,
          staff_id: staffId,
          role: staffRole,
          academic_year_id: selectedYearIdResolved,
          start_date: staffStartDate,
        }),
      'Hostel staff assigned.'
    );
    setStaffId('');
  }

  return (
    <BoardingWorkspaceShell
      workspace={workspace}
      title="Hostel staff"
      description="Assign house masters, matrons, assistants, wardens and security staff to hostels."
    >
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-base">Hostel staff</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 p-4 sm:p-6">
          {canManageBoarding ? (
            <form
              onSubmit={(event) => void saveStaffAssignment(event)}
              className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2"
            >
              <div className="space-y-2">
                <Label htmlFor="staff-hostel">Hostel</Label>
                <Select value={selectedHostel?.id ?? ''} onValueChange={setSelectedHostelId}>
                  <SelectTrigger id="staff-hostel">
                    <SelectValue placeholder="Choose hostel" />
                  </SelectTrigger>
                  <SelectContent>
                    {hostels
                      .filter((hostel) => hostel.is_active)
                      .map((hostel) => (
                        <SelectItem key={hostel.id} value={hostel.id}>
                          {hostel.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="staff-member">Staff member</Label>
                <Select value={staffId} onValueChange={setStaffId}>
                  <SelectTrigger id="staff-member">
                    <SelectValue placeholder="Choose staff member" />
                  </SelectTrigger>
                  <SelectContent>
                    {staffOptions.map((staff) => (
                      <SelectItem key={staff.id} value={staff.id}>
                        {staff.first_name} {staff.last_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="staff-role">Hostel role</Label>
                <Select
                  value={staffRole}
                  onValueChange={(value) => {
                    if (isOneOf(STAFF_ROLES, value)) setStaffRole(value);
                  }}
                >
                  <SelectTrigger id="staff-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAFF_ROLES.map((role) => (
                      <SelectItem key={role} value={role}>
                        {staffRoleLabel(role)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="staff-year">Academic year</Label>
                <Select value={selectedYearIdResolved} onValueChange={setSelectedYearId}>
                  <SelectTrigger id="staff-year">
                    <SelectValue placeholder="Choose year" />
                  </SelectTrigger>
                  <SelectContent>
                    {academicYears.map((year) => (
                      <SelectItem key={year.id} value={year.id}>
                        {year.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="staff-start">Start date</Label>
                <Input
                  id="staff-start"
                  type="date"
                  value={staffStartDate}
                  onChange={(event) => setStaffStartDate(event.target.value)}
                  required
                />
              </div>
              <div className="flex items-end justify-end">
                <Button
                  type="submit"
                  disabled={
                    saving || !hostels.length || !staffOptions.length || !selectedYearIdResolved
                  }
                >
                  Assign staff
                </Button>
              </div>
            </form>
          ) : (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              A tenant-wide Boarding permission is required to assign or end hostel staff. Your
              existing assignment scope is shown below.
            </p>
          )}

          {staffAssignments.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Staff member</th>
                      <th className="px-3 py-2 font-medium">Hostel</th>
                      <th className="px-3 py-2 font-medium">Role</th>
                      <th className="px-3 py-2 font-medium">Start date</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      {canManageBoarding ? <th className="px-3 py-2" /> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {staffPagination.pageItems.map((assignment) => (
                      <tr key={assignment.id} className="border-b border-border/70 last:border-0">
                        <td className="px-3 py-3 font-medium">
                          {staffNameById.get(assignment.staff_id) ?? 'Assigned staff'}
                        </td>
                        <td className="px-3 py-3">
                          {hostelById.get(assignment.hostel_id)?.name ?? 'Unknown hostel'}
                        </td>
                        <td className="px-3 py-3">{staffRoleLabel(assignment.role)}</td>
                        <td className="px-3 py-3 tabular-nums">
                          {formatDate(assignment.start_date)}
                        </td>
                        <td className="px-3 py-3">
                          {assignment.end_date ? 'Ended' : 'Active'}
                        </td>
                        {canManageBoarding ? (
                          <td className="px-3 py-3 text-right">
                            {!assignment.end_date ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={saving}
                                onClick={() =>
                                  void runAction(
                                    () => endBoardingStaffAssignment(assignment.id, TODAY),
                                    'Hostel staff assignment ended.'
                                  )
                                }
                              >
                                End assignment
                              </Button>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination
                page={staffPagination.page}
                pageSize={staffPagination.pageSize}
                totalItems={staffPagination.totalItems}
                onPageChange={staffPagination.setPage}
                onPageSizeChange={staffPagination.setPageSize}
                itemLabel="assignments"
              />
            </>
          ) : (
            <EmptyState
              title="No hostel staff assigned"
              description="Assign a house master, matron or other staff role to establish hostel-scoped access."
            />
          )}
        </CardContent>
      </Card>
    </BoardingWorkspaceShell>
  );
}
