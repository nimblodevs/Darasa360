import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
import { BoardingWorkspaceShell } from '@/components/boarding/BoardingWorkspaceShell';
import {
  getLocalDateInputValue,
  studentLabel,
  useBoardingWorkspace,
} from '@/components/boarding/useBoardingWorkspace';
import { EmptyState } from '@/components/common/EmptyState';
import { TablePagination } from '@/components/common/TablePagination';
import { usePagination } from '@/hooks/use-pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FloatingInput } from '@/components/ui/floating-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { setBoardingProfile } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { BoardingProfileStatus, BoardingType } from '@/types/types';

const PROFILE_STATUSES: BoardingProfileStatus[] = ['ACTIVE', 'SUSPENDED', 'ENDED'];
const TODAY = getLocalDateInputValue();

function isOneOf<T extends string>(options: readonly T[], value: string): value is T {
  return options.some((option) => option === value);
}

export default function BoardingProfilesPage() {
  const workspace = useBoardingWorkspace();
  const { canManageBoarding, students, profiles, studentById, saving, runAction } = workspace;

  const [profileStudentId, setProfileStudentId] = useState('');
  const [profileType, setProfileType] = useState<BoardingType>('FULL');
  const [profileStatus, setProfileStatus] = useState<BoardingProfileStatus>('ACTIVE');
  const [profileStartDate, setProfileStartDate] = useState(TODAY);
  const [profileNotes, setProfileNotes] = useState('');

  const selectedProfileStudent =
    students.find((student) => student.id === profileStudentId) ?? students[0] ?? null;

  const profileRows = useMemo(
    () => [...profiles].sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [profiles]
  );
  const profilesPagination = usePagination(profileRows);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const studentId = profileStudentId || selectedProfileStudent?.id;
    if (!studentId) {
      toast.error('Choose an active student first.');
      return;
    }
    await runAction(
      () =>
        setBoardingProfile({
          student_id: studentId,
          boarding_type: profileType,
          status: profileStatus,
          start_date: profileStartDate,
          notes: profileNotes.trim(),
        }),
      'Boarding profile saved.'
    );
  }

  return (
    <BoardingWorkspaceShell
      workspace={workspace}
      title="Student boarding profiles"
      description="Record full boarding or day status with an effective date. Changes append to profile history."
    >
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-base">Student boarding profiles</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 p-4 sm:p-6">
          {canManageBoarding ? (
            <form
              onSubmit={(event) => void saveProfile(event)}
              className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2"
            >
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="profile-student">Active student</Label>
                <Select
                  value={profileStudentId || selectedProfileStudent?.id || ''}
                  onValueChange={setProfileStudentId}
                >
                  <SelectTrigger id="profile-student">
                    <SelectValue placeholder="Choose student" />
                  </SelectTrigger>
                  <SelectContent>
                    {students.map((student) => (
                      <SelectItem key={student.id} value={student.id}>
                        {studentLabel(student)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-type">Boarding type</Label>
                <Select
                  value={profileType}
                  onValueChange={(value) => {
                    if (value === 'FULL' || value === 'DAY') setProfileType(value);
                  }}
                >
                  <SelectTrigger id="profile-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FULL">Full boarder</SelectItem>
                    <SelectItem value="DAY">Day student</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-status">Profile status</Label>
                <Select
                  value={profileStatus}
                  onValueChange={(value) => {
                    if (isOneOf(PROFILE_STATUSES, value)) setProfileStatus(value);
                  }}
                >
                  <SelectTrigger id="profile-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROFILE_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {status.charAt(0) + status.slice(1).toLowerCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-start">Effective date</Label>
                <Input
                  id="profile-start"
                  type="date"
                  value={profileStartDate}
                  onChange={(event) => setProfileStartDate(event.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col justify-end">
                <FloatingInput
                  id="profile-notes"
                  label="Notes (optional)"
                  value={profileNotes}
                  onChange={(event) => setProfileNotes(event.target.value)}
                  maxLength={500}
                />
              </div>
              <div className="flex items-end justify-end sm:col-span-2">
                <Button type="submit" disabled={saving || students.length === 0}>
                  Save profile history
                </Button>
              </div>
              {students.length === 0 ? (
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  No active students are available in this branch.
                </p>
              ) : null}
            </form>
          ) : (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              New boarding profiles are set by a tenant-wide Boarding manager. Your assigned-hostel
              roster appears below.
            </p>
          )}

          {profileRows.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Student</th>
                      <th className="px-3 py-2 font-medium">Type</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">From</th>
                      <th className="px-3 py-2 font-medium">To</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profilesPagination.pageItems.map((profile) => (
                      <tr key={profile.id} className="border-b border-border/70 last:border-0">
                        <td className="px-3 py-3 font-medium">
                          {studentLabel(studentById.get(profile.student_id))}
                        </td>
                        <td className="px-3 py-3">
                          {profile.boarding_type === 'FULL' ? 'Full boarder' : 'Day student'}
                        </td>
                        <td className="px-3 py-3">
                          {profile.status.charAt(0) + profile.status.slice(1).toLowerCase()}
                        </td>
                        <td className="px-3 py-3 tabular-nums">
                          {formatDate(profile.start_date)}
                        </td>
                        <td className="px-3 py-3 tabular-nums">
                          {formatDate(profile.end_date)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination
                page={profilesPagination.page}
                pageSize={profilesPagination.pageSize}
                totalItems={profilesPagination.totalItems}
                onPageChange={profilesPagination.setPage}
                onPageSizeChange={profilesPagination.setPageSize}
                itemLabel="profiles"
              />
            </>
          ) : (
            <EmptyState
              title="No boarding profiles yet"
              description="Set a student to Full boarder or Day student. Weekly boarding is not part of this foundation."
            />
          )}
        </CardContent>
      </Card>
    </BoardingWorkspaceShell>
  );
}
