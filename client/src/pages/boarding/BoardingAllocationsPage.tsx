import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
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
import { assignBoardingBed, endBoardingAllocation, swapBoardingBeds } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { AcademicTerm } from '@/types/types';

const TODAY = getLocalDateInputValue();

function currentDateValue(terms: AcademicTerm[], yearId: string): string {
  const term = terms.find((item) => item.academic_year_id === yearId && item.is_current);
  return term?.id ?? terms.find((item) => item.academic_year_id === yearId)?.id ?? '';
}

export default function BoardingAllocationsPage() {
  const workspace = useBoardingWorkspace();
  const {
    branchId,
    beds,
    students,
    activeAllocations,
    activeFullBoarders,
    academicYears,
    academicTerms,
    studentById,
    hostelById,
    roomById,
    bedById,
    assignmentByBed,
    saving,
    runAction,
  } = workspace;

  const [allocationStudentId, setAllocationStudentId] = useState('');
  const [allocationBedId, setAllocationBedId] = useState('');
  const [allocationStartDate, setAllocationStartDate] = useState(TODAY);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [selectedTermId, setSelectedTermId] = useState('');
  const [endAllocationId, setEndAllocationId] = useState('');
  const [endAllocationReason, setEndAllocationReason] = useState('');
  const [swapStudentA, setSwapStudentA] = useState('');
  const [swapStudentB, setSwapStudentB] = useState('');
  const [swapStartDate, setSwapStartDate] = useState(TODAY);

  const selectedAllocationStudent =
    students.find((student) => student.id === allocationStudentId) ??
    students.find((student) => student.id === activeFullBoarders[0]?.student_id) ??
    null;

  const selectedYearIdResolved =
    academicYears.find((year) => year.id === selectedYearId)?.id ??
    academicYears.find((year) => year.is_current)?.id ??
    academicYears[0]?.id ??
    '';

  const availableTerms = academicTerms.filter(
    (term) => term.academic_year_id === selectedYearIdResolved
  );
  const selectedTermIdResolved =
    availableTerms.find((term) => term.id === selectedTermId)?.id ??
    currentDateValue(academicTerms, selectedYearIdResolved);

  const selectedAllocation = activeAllocations.find(
    (allocation) => allocation.student_id === selectedAllocationStudent?.id
  );

  const availableBeds = beds.filter((bed) => {
    const hostel = hostelById.get(bed.hostel_id);
    const room = roomById.get(bed.room_id);
    return (
      bed.branch_id === branchId &&
      bed.status === 'AVAILABLE' &&
      !assignmentByBed.has(bed.id) &&
      hostel?.is_active === true &&
      room?.is_active === true &&
      (room.type === 'DORM' || room.type === 'CUBICLE') &&
      (!selectedAllocationStudent ||
        hostel.gender.toLowerCase() === selectedAllocationStudent.gender.trim().toLowerCase())
    );
  });

  const allocationsPagination = usePagination(activeAllocations);

  async function saveAllocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !selectedAllocationStudent ||
      !allocationBedId ||
      !selectedYearIdResolved ||
      !selectedTermIdResolved
    ) {
      toast.error('Choose a full boarder, available bed, academic year and term.');
      return;
    }
    await runAction(
      () =>
        assignBoardingBed({
          student_id: selectedAllocationStudent.id,
          bed_id: allocationBedId,
          academic_year_id: selectedYearIdResolved,
          term_id: selectedTermIdResolved,
          start_date: allocationStartDate,
          reason: selectedAllocation ? 'TRANSFER' : 'NEW',
        }),
      selectedAllocation ? 'Bed transfer recorded.' : 'Bed allocated.'
    );
    setAllocationBedId('');
  }

  async function saveSwap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!swapStudentA || !swapStudentB || swapStudentA === swapStudentB) {
      toast.error('Choose two different students with active bed allocations.');
      return;
    }
    await runAction(
      () =>
        swapBoardingBeds({
          student_a_id: swapStudentA,
          student_b_id: swapStudentB,
          academic_year_id: selectedYearIdResolved,
          term_id: selectedTermIdResolved,
          start_date: swapStartDate,
        }),
      'Bed swap recorded.'
    );
  }

  const activeFullBoarderIds = new Set(activeFullBoarders.map((profile) => profile.student_id));
  const allocationOptions = students.filter((student) => activeFullBoarderIds.has(student.id));
  const swapOptions = activeAllocations.filter((allocation) => studentById.has(allocation.student_id));

  return (
    <BoardingWorkspaceShell
      workspace={workspace}
      title="Bed allocations"
      description="Assign full boarders to matching beds, transfer between rooms, swap occupied beds, or close allocations."
    >
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-base">Bed allocations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 p-4 sm:p-6">
          {allocationOptions.length && beds.length ? (
            <form
              onSubmit={(event) => void saveAllocation(event)}
              className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 lg:grid-cols-2"
            >
              <div className="space-y-2">
                <Label htmlFor="allocation-student">Full boarder</Label>
                <Select
                  value={allocationStudentId || selectedAllocationStudent?.id || ''}
                  onValueChange={(value) => {
                    setAllocationStudentId(value);
                    setAllocationBedId('');
                  }}
                >
                  <SelectTrigger id="allocation-student">
                    <SelectValue placeholder="Choose student" />
                  </SelectTrigger>
                  <SelectContent>
                    {allocationOptions.map((student) => (
                      <SelectItem key={student.id} value={student.id}>
                        {studentLabel(student)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedAllocation ? (
                  <p className="text-xs text-muted-foreground">
                    Current bed: {bedById.get(selectedAllocation.bed_id)?.label ?? 'Unknown'} ·
                    choose a new bed to transfer.
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="allocation-bed">Available matching bed</Label>
                <Select value={allocationBedId} onValueChange={setAllocationBedId}>
                  <SelectTrigger id="allocation-bed">
                    <SelectValue placeholder="Choose bed" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableBeds.map((bed) => (
                      <SelectItem key={bed.id} value={bed.id}>
                        {hostelById.get(bed.hostel_id)?.name} · {roomById.get(bed.room_id)?.name}{' '}
                        · {bed.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="allocation-year">Academic year</Label>
                <Select value={selectedYearIdResolved} onValueChange={setSelectedYearId}>
                  <SelectTrigger id="allocation-year">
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
                <Label htmlFor="allocation-term">Term</Label>
                <Select value={selectedTermIdResolved} onValueChange={setSelectedTermId}>
                  <SelectTrigger id="allocation-term">
                    <SelectValue placeholder="Choose term" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableTerms.map((term) => (
                      <SelectItem key={term.id} value={term.id}>
                        {term.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="allocation-start">Effective date</Label>
                <Input
                  id="allocation-start"
                  type="date"
                  value={allocationStartDate}
                  onChange={(event) => setAllocationStartDate(event.target.value)}
                  required
                />
              </div>
              <div className="flex items-end justify-end">
                <Button
                  type="submit"
                  disabled={
                    saving || !allocationBedId || !selectedYearIdResolved || !selectedTermIdResolved
                  }
                >
                  {selectedAllocation ? 'Transfer bed' : 'Allocate bed'}
                </Button>
              </div>
              {availableBeds.length === 0 ? (
                <p className="text-sm text-muted-foreground lg:col-span-2">
                  No available beds match this student’s gender in the selected branch.
                </p>
              ) : null}
            </form>
          ) : (
            <EmptyState
              title={
                beds.length
                  ? 'No full boarders are ready for allocation'
                  : 'Create beds before allocating students'
              }
              description={
                beds.length
                  ? 'Set an active Full boarder profile on the Student profiles page first.'
                  : 'Create rooms and beds on the Rooms & beds page first.'
              }
              action={
                <Button asChild variant="outline">
                  <Link to={beds.length ? '/boarding/profiles' : '/boarding/rooms'}>
                    Continue setup
                  </Link>
                </Button>
              }
            />
          )}

          {activeAllocations.length ? (
            <>
              {endAllocationId ? (
                <form
                  className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-end"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void runAction(
                      () => endBoardingAllocation(endAllocationId, TODAY, endAllocationReason),
                      'Bed allocation ended.'
                    ).then((saved) => {
                      if (saved) {
                        setEndAllocationId('');
                        setEndAllocationReason('');
                      }
                    });
                  }}
                >
                  <FloatingInput
                    id="allocation-end-reason"
                    label="Reason for ending allocation"
                    containerClassName="flex-1"
                    value={endAllocationReason}
                    onChange={(event) => setEndAllocationReason(event.target.value)}
                    maxLength={300}
                    required
                  />
                  <Button type="submit" variant="destructive" disabled={saving}>
                    Confirm end
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEndAllocationId('')}>
                    Cancel
                  </Button>
                </form>
              ) : null}

              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Student</th>
                      <th className="px-3 py-2 font-medium">Hostel / bed</th>
                      <th className="px-3 py-2 font-medium">Term</th>
                      <th className="px-3 py-2 font-medium">From</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {allocationsPagination.pageItems.map((allocation) => (
                      <tr key={allocation.id} className="border-b border-border/70 last:border-0">
                        <td className="px-3 py-3 font-medium">
                          {studentLabel(studentById.get(allocation.student_id))}
                        </td>
                        <td className="px-3 py-3">
                          {hostelById.get(allocation.hostel_id)?.name ?? 'Unknown hostel'} ·{' '}
                          {bedById.get(allocation.bed_id)?.label ?? 'Unknown bed'}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">
                          {academicTerms.find((term) => term.id === allocation.term_id)?.name ?? '—'}
                        </td>
                        <td className="px-3 py-3 tabular-nums">
                          {formatDate(allocation.start_date)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEndAllocationId(allocation.id);
                              setEndAllocationReason('');
                            }}
                          >
                            End allocation
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <TablePagination
                page={allocationsPagination.page}
                pageSize={allocationsPagination.pageSize}
                totalItems={allocationsPagination.totalItems}
                onPageChange={allocationsPagination.setPage}
                onPageSizeChange={allocationsPagination.setPageSize}
                itemLabel="allocations"
              />

              {swapOptions.length > 1 ? (
                <details className="rounded-lg border border-border p-4">
                  <summary className="cursor-pointer font-medium">Swap two occupied beds</summary>
                  <form onSubmit={(event) => void saveSwap(event)} className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="swap-student-a">First student</Label>
                      <Select value={swapStudentA} onValueChange={setSwapStudentA}>
                        <SelectTrigger id="swap-student-a">
                          <SelectValue placeholder="Choose first student" />
                        </SelectTrigger>
                        <SelectContent>
                          {swapOptions.map((allocation) => (
                            <SelectItem key={allocation.id} value={allocation.student_id}>
                              {studentLabel(studentById.get(allocation.student_id))}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="swap-student-b">Second student</Label>
                      <Select value={swapStudentB} onValueChange={setSwapStudentB}>
                        <SelectTrigger id="swap-student-b">
                          <SelectValue placeholder="Choose second student" />
                        </SelectTrigger>
                        <SelectContent>
                          {swapOptions
                            .filter((allocation) => allocation.student_id !== swapStudentA)
                            .map((allocation) => (
                              <SelectItem key={allocation.id} value={allocation.student_id}>
                                {studentLabel(studentById.get(allocation.student_id))}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="swap-start">Effective date</Label>
                      <Input
                        id="swap-start"
                        type="date"
                        value={swapStartDate}
                        onChange={(event) => setSwapStartDate(event.target.value)}
                        required
                      />
                    </div>
                    <div className="flex items-end justify-end">
                      <Button
                        type="submit"
                        disabled={saving || !selectedYearIdResolved || !selectedTermIdResolved}
                      >
                        Record bed swap
                      </Button>
                    </div>
                  </form>
                </details>
              ) : null}
            </>
          ) : null}
        </CardContent>
      </Card>
    </BoardingWorkspaceShell>
  );
}
