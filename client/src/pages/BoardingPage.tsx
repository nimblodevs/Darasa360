import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { BoardingProgressOverview } from '@/components/boarding/BoardingProgressOverview';
import { BoardingStepNavigation } from '@/components/boarding/BoardingStepNavigation';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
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
import { Switch } from '@/components/ui/switch';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  assignBoardingBed,
  assignBoardingStaff,
  createBoardingHostel,
  endBoardingAllocation,
  endBoardingStaffAssignment,
  fetchAcademicTerms,
  fetchAcademicYears,
  fetchBoardingAllocations,
  fetchBoardingBeds,
  fetchBoardingHostels,
  fetchBoardingProfiles,
  fetchBoardingRooms,
  fetchBoardingSettings,
  fetchBoardingStaffAssignments,
  fetchBoardingStaffOptions,
  fetchBoardingStudents,
  generateBoardingRoomsAndBeds,
  setBoardingEnabled,
  setBoardingProfile,
  swapBoardingBeds,
  updateBoardingBedStatus,
  updateBoardingHostel,
} from '@/lib/api';
import { formatDate } from '@/lib/format';
import type {
  AcademicTerm,
  AcademicYear,
  BoardingBed,
  BoardingBedAllocation,
  BoardingBedRecordStatus,
  BoardingHostel,
  BoardingHostelGender,
  BoardingProfile,
  BoardingProfileStatus,
  BoardingRoom,
  BoardingRoomType,
  BoardingSettings,
  BoardingStaffAssignment,
  BoardingStaffOption,
  BoardingStaffRole,
  BoardingStudent,
  BoardingType,
} from '@/types/types';

type BoardingStepId = 'enable' | 'hostels' | 'rooms' | 'profiles' | 'allocations' | 'staff';

const STEPS: { id: BoardingStepId; label: string; description: string }[] = [
  { id: 'enable', label: 'Enable boarding', description: 'School-level access' },
  { id: 'hostels', label: 'Hostels', description: 'Gender and branch' },
  { id: 'rooms', label: 'Rooms & beds', description: 'Capacity from beds' },
  { id: 'profiles', label: 'Student profiles', description: 'Full boarder or day' },
  { id: 'allocations', label: 'Allocations', description: 'Assign or transfer beds' },
  { id: 'staff', label: 'Hostel staff', description: 'House and duty roles' },
];

const BED_STATUSES: BoardingBedRecordStatus[] = ['AVAILABLE', 'MAINTENANCE', 'RESERVED'];
const ROOM_TYPES: BoardingRoomType[] = ['DORM', 'CUBICLE', 'SICK_ROOM', 'STAFF'];
const STAFF_ROLES: BoardingStaffRole[] = [
  'HOUSE_MASTER',
  'MATRON',
  'ASSISTANT',
  'WARDEN',
  'SECURITY',
];
const PROFILE_STATUSES: BoardingProfileStatus[] = ['ACTIVE', 'SUSPENDED', 'ENDED'];
const TODAY = getLocalDateInputValue();

function getLocalDateInputValue(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function isOneOf<T extends string>(options: readonly T[], value: string): value is T {
  return options.some((option) => option === value);
}

function messageFrom(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function roomTypeLabel(type: BoardingRoomType): string {
  return {
    DORM: 'Dormitory',
    CUBICLE: 'Cubicle',
    SICK_ROOM: 'Sick room',
    STAFF: 'Staff room',
  }[type];
}

function staffRoleLabel(role: BoardingStaffRole): string {
  return role.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function studentLabel(student: BoardingStudent | undefined): string {
  if (!student) return 'Unknown student';
  return `${student.first_name} ${student.last_name} · ${student.admission_number}`;
}

function currentDateValue(terms: AcademicTerm[], yearId: string): string {
  const term = terms.find((item) => item.academic_year_id === yearId && item.is_current);
  return term?.id ?? terms.find((item) => item.academic_year_id === yearId)?.id ?? '';
}

export default function BoardingPage() {
  const {
    can,
    canManageTenantModule,
    currentBranchId,
    isAdmin,
    refresh,
    scopedBranches,
    setCurrentBranchId,
    tenant,
  } = useWorkspace();
  const hasAccess = can('boarding');
  const canManageBoarding = canManageTenantModule('boarding');
  const branchId =
    currentBranchId === ALL_BRANCHES ? scopedBranches[0]?.id ?? '' : currentBranchId;

  const [settings, setSettings] = useState<BoardingSettings | null>(null);
  const [hostels, setHostels] = useState<BoardingHostel[]>([]);
  const [rooms, setRooms] = useState<BoardingRoom[]>([]);
  const [beds, setBeds] = useState<BoardingBed[]>([]);
  const [students, setStudents] = useState<BoardingStudent[]>([]);
  const [profiles, setProfiles] = useState<BoardingProfile[]>([]);
  const [allocations, setAllocations] = useState<BoardingBedAllocation[]>([]);
  const [staffAssignments, setStaffAssignments] = useState<BoardingStaffAssignment[]>([]);
  const [staffOptions, setStaffOptions] = useState<BoardingStaffOption[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [academicTerms, setAcademicTerms] = useState<AcademicTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<BoardingStepId>('enable');

  const [hostelName, setHostelName] = useState('');
  const [hostelGender, setHostelGender] = useState<BoardingHostelGender | ''>('');
  const [hostelHeadStaff, setHostelHeadStaff] = useState('');
  const [selectedHostelId, setSelectedHostelId] = useState('');
  const [roomPrefix, setRoomPrefix] = useState('Room');
  const [firstRoomNumber, setFirstRoomNumber] = useState('1');
  const [roomCount, setRoomCount] = useState('4');
  const [bedsPerRoom, setBedsPerRoom] = useState('4');
  const [roomFloor, setRoomFloor] = useState('');
  const [roomType, setRoomType] = useState<BoardingRoomType>('DORM');
  const [profileStudentId, setProfileStudentId] = useState('');
  const [profileType, setProfileType] = useState<BoardingType>('FULL');
  const [profileStatus, setProfileStatus] = useState<BoardingProfileStatus>('ACTIVE');
  const [profileStartDate, setProfileStartDate] = useState(TODAY);
  const [profileNotes, setProfileNotes] = useState('');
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
  const [staffId, setStaffId] = useState('');
  const [staffRole, setStaffRole] = useState<BoardingStaffRole>('HOUSE_MASTER');
  const [staffStartDate, setStaffStartDate] = useState(TODAY);

  const load = useCallback(async (): Promise<boolean> => {
    if (!hasAccess) return true;

    try {
      const nextSettings = await fetchBoardingSettings();
      setError(null);
      setSettings(nextSettings);
      if (!nextSettings?.is_enabled || !branchId) {
        setHostels([]);
        setRooms([]);
        setBeds([]);
        setStudents([]);
        setProfiles([]);
        setAllocations([]);
        setStaffAssignments([]);
        setStaffOptions([]);
        setAcademicYears([]);
        setAcademicTerms([]);
        return true;
      }

      const nextHostels = await fetchBoardingHostels(branchId);
      const hostelIds = nextHostels.map((hostel) => hostel.id);
      const [
        nextRooms,
        nextBeds,
        nextStudents,
        nextProfiles,
        nextAllocations,
        nextYears,
        nextTerms,
        nextAssignments,
        nextStaffOptions,
      ] = await Promise.all([
        fetchBoardingRooms(hostelIds),
        fetchBoardingBeds(hostelIds),
        fetchBoardingStudents(branchId),
        fetchBoardingProfiles(branchId),
        fetchBoardingAllocations(branchId),
        fetchAcademicYears(),
        fetchAcademicTerms(),
        fetchBoardingStaffAssignments(hostelIds),
        canManageBoarding && branchId
          ? fetchBoardingStaffOptions(branchId)
          : Promise.resolve([] as BoardingStaffOption[]),
      ]);
      setHostels(nextHostels);
      setRooms(nextRooms);
      setBeds(nextBeds);
      setStudents(nextStudents);
      setProfiles(nextProfiles);
      setAllocations(nextAllocations);
      setAcademicYears(nextYears);
      setAcademicTerms(nextTerms);
      setStaffAssignments(nextAssignments);
      setStaffOptions(nextStaffOptions);
      return true;
    } catch (loadError) {
      setError(messageFrom(loadError, 'Could not load Boarding records.'));
      return false;
    } finally {
      setLoading(false);
    }
  }, [branchId, canManageBoarding, hasAccess]);

  useEffect(() => {
    // Fetching remote workspace data is an effect that updates local state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const activeAllocations = useMemo(
    () => allocations.filter((allocation) => allocation.end_date === null),
    [allocations]
  );
  const currentProfiles = useMemo(
    () => profiles.filter((profile) => profile.status !== 'ENDED'),
    [profiles]
  );
  const activeFullBoarders = useMemo(
    () =>
      currentProfiles.filter(
        (profile) => profile.status === 'ACTIVE' && profile.boarding_type === 'FULL'
      ),
    [currentProfiles]
  );
  const studentById = useMemo(
    () => new Map(students.map((student) => [student.id, student])),
    [students]
  );
  const hostelById = useMemo(
    () => new Map(hostels.map((hostel) => [hostel.id, hostel])),
    [hostels]
  );
  const roomById = useMemo(
    () => new Map(rooms.map((room) => [room.id, room])),
    [rooms]
  );
  const bedById = useMemo(
    () => new Map(beds.map((bed) => [bed.id, bed])),
    [beds]
  );
  const assignmentByBed = useMemo(
    () => new Map(activeAllocations.map((allocation) => [allocation.bed_id, allocation])),
    [activeAllocations]
  );
  const selectedHostel =
    hostels.find((hostel) => hostel.id === selectedHostelId) ?? hostels[0] ?? null;
  const selectedProfileStudent =
    students.find((student) => student.id === profileStudentId) ?? students[0] ?? null;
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
  const completedStepIds = STEPS.filter((item) => {
    switch (item.id) {
      case 'enable':
        return settings?.is_enabled === true;
      case 'hostels':
        return hostels.length > 0;
      case 'rooms':
        return beds.length > 0;
      case 'profiles':
        return currentProfiles.length > 0;
      case 'allocations':
        return activeAllocations.length > 0;
      case 'staff':
        return staffAssignments.some((assignment) => assignment.end_date === null);
    }
  }).map((item) => item.id);
  const boardingBedCount = beds.filter((bed) => {
    const room = roomById.get(bed.room_id);
    return room?.is_active === true && (room.type === 'DORM' || room.type === 'CUBICLE');
  }).length;
  const profileRows = useMemo(
    () => [...profiles].sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [profiles]
  );
  const hostelsPagination = usePagination(hostels);
  const profilesPagination = usePagination(profileRows);
  const allocationsPagination = usePagination(activeAllocations);
  const staffPagination = usePagination(staffAssignments);

  async function runAction(
    action: () => Promise<unknown>,
    successMessage: string
  ): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await action();
      if (!(await load())) {
        throw new Error('The change was saved, but the latest Boarding records could not be loaded.');
      }
      toast.success(successMessage);
      return true;
    } catch (actionError) {
      const message = messageFrom(actionError, 'Could not save this Boarding change.');
      setError(message);
      toast.error(message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveHostel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = hostelName.trim();
    if (!branchId || !name || (hostelGender !== 'MALE' && hostelGender !== 'FEMALE')) {
      toast.error('Choose a branch, enter a hostel name and select its gender.');
      return;
    }
    const saved = await runAction(
      () =>
        createBoardingHostel({
          branch_id: branchId,
          name,
          gender: hostelGender,
          head_staff_id: hostelHeadStaff || null,
        }),
      'Hostel created.'
    );
    if (saved) {
      setHostelName('');
      setHostelGender('');
      setHostelHeadStaff('');
    }
  }

  async function saveRoomBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const first = Number(firstRoomNumber);
    const count = Number(roomCount);
    const perRoom = Number(bedsPerRoom);
    if (!selectedHostel || !Number.isInteger(first) || !Number.isInteger(count) || !Number.isInteger(perRoom)) {
      toast.error('Choose a hostel and enter whole numbers for rooms and beds.');
      return;
    }
    await runAction(
      () =>
        generateBoardingRoomsAndBeds({
          hostel_id: selectedHostel.id,
          room_prefix: roomPrefix,
          first_room_number: first,
          room_count: count,
          beds_per_room: perRoom,
          floor: roomFloor,
          room_type: roomType,
        }),
      'Rooms and beds created.'
    );
  }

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

  async function saveAllocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAllocationStudent || !allocationBedId || !selectedYearIdResolved || !selectedTermIdResolved) {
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

  async function toggleBoarding(enabled: boolean) {
    if (!canManageBoarding) {
      toast.error('A tenant-wide Boarding permission is required to change this setting.');
      return;
    }
    await runAction(
      async () => {
        await setBoardingEnabled(enabled);
        await refresh();
      },
      enabled ? 'Boarding enabled for this school.' : 'Boarding disabled for this school.'
    );
  }

  if (!hasAccess) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Boarding"
          description="Boarding records require the Boarding module permission."
        />
        <div role="alert" className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
          Ask a tenant administrator to grant the Boarding permission in{' '}
          <Link className="font-medium text-primary underline underline-offset-4" to="/roles">
            Roles & permissions
          </Link>
          .
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Boarding foundation" description="Loading your boarding workspace." />
        <LoadingBlock label="Loading Boarding records" />
      </div>
    );
  }

  const selectedHostelRooms = rooms.filter((room) => room.hostel_id === selectedHostel?.id);
  const selectedHostelBeds = beds.filter((bed) => bed.hostel_id === selectedHostel?.id);
  const staffNameById = new Map(
    staffOptions.map((staff) => [staff.id, `${staff.first_name} ${staff.last_name}`])
  );

  function renderDisabledStep() {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Enable Boarding first</h2>
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
          Hostels, student boarding profiles and bed allocations stay hidden until the school enables
          this optional module.
        </p>
        {canManageBoarding ? (
          <Button type="button" onClick={() => setStep('enable')}>
            Go to enablement
          </Button>
        ) : (
          <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            Ask a tenant-wide Boarding manager to enable the module.
          </p>
        )}
      </div>
    );
  }

  function renderStepContent() {
    if (!settings?.is_enabled && step !== 'enable') return renderDisabledStep();

    if (step === 'enable') {
      return (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold">Boarding access</h2>
            <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
              Enable the module for this school before creating hostels or assigning beds. Staff
              still need the Boarding permission, and branch-scoped staff only see hostels assigned
              to them.
            </p>
          </div>
          <div className="flex flex-col gap-4 rounded-lg border border-border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <Label htmlFor="boarding-enabled" className="text-sm font-semibold">
                Boarding is {settings?.is_enabled ? 'enabled' : 'disabled'}
              </Label>
              <p className="text-sm text-muted-foreground">
                Day-only schools can leave this switched off. Existing records are retained if it is
                disabled later.
              </p>
            </div>
            <Switch
              id="boarding-enabled"
              checked={settings?.is_enabled ?? false}
              disabled={!canManageBoarding || saving}
              onCheckedChange={(enabled) => void toggleBoarding(enabled)}
              aria-label="Enable Boarding for this school"
            />
          </div>
          {!canManageBoarding ? (
            <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              A tenant-wide Boarding permission is required to enable or disable this module.
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            Assign module access from{' '}
            <Link className="font-medium text-primary underline underline-offset-4" to="/roles">
              Roles & permissions
            </Link>
            . Boarding status and room details are not part of public student directories.
          </p>
        </div>
      );
    }

    if (step === 'hostels') {
      return (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold">Hostels</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Keep hostels single-gender. Bed capacity is calculated from the beds created in rooms.
            </p>
          </div>
          {hostels.length ? (
            <>
              <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Hostel</th>
                    <th className="px-3 py-2 font-medium">Gender</th>
                    <th className="px-3 py-2 font-medium">Rooms</th>
                    <th className="px-3 py-2 font-medium">Boarding beds</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    {canManageBoarding ? <th className="px-3 py-2" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {hostelsPagination.pageItems.map((hostel) => {
                    const hostelRooms = rooms.filter((room) => room.hostel_id === hostel.id);
                    const hostelBedCount = beds.filter((bed) => {
                      const room = roomById.get(bed.room_id);
                      return (
                        bed.hostel_id === hostel.id &&
                        room?.is_active === true &&
                        (room.type === 'DORM' || room.type === 'CUBICLE')
                      );
                    }).length;
                    return (
                      <tr key={hostel.id} className="border-b border-border/70 last:border-0">
                        <td className="px-3 py-3 font-medium">{hostel.name}</td>
                        <td className="px-3 py-3 text-muted-foreground">
                          {hostel.gender === 'MALE' ? 'Boys' : 'Girls'}
                        </td>
                        <td className="px-3 py-3 tabular-nums">{hostelRooms.length}</td>
                        <td className="px-3 py-3 tabular-nums">{hostelBedCount}</td>
                        <td className="px-3 py-3">
                          <span className={hostel.is_active ? 'text-success' : 'text-muted-foreground'}>
                            {hostel.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        {canManageBoarding ? (
                          <td className="px-3 py-3 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={saving}
                              onClick={() =>
                                void runAction(
                                  () =>
                                    updateBoardingHostel(hostel.id, {
                                      name: hostel.name,
                                      head_staff_id: hostel.head_staff_id,
                                      is_active: !hostel.is_active,
                                    }),
                                  hostel.is_active ? 'Hostel deactivated.' : 'Hostel activated.'
                                )
                              }
                            >
                              {hostel.is_active ? 'Deactivate' : 'Activate'}
                            </Button>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={hostelsPagination.page}
              pageSize={hostelsPagination.pageSize}
              totalItems={hostelsPagination.totalItems}
              onPageChange={hostelsPagination.setPage}
              onPageSizeChange={hostelsPagination.setPageSize}
              itemLabel="hostels"
            />
            </>
          ) : (
            <EmptyState
              title="No hostels yet"
              description="Create the first hostel for this branch. Rooms and beds will define its capacity."
            />
          )}
          {canManageBoarding ? (
            <form onSubmit={(event) => void saveHostel(event)} className="grid gap-4 border-t border-border pt-5 md:grid-cols-2">
              <div className="flex flex-col justify-end">
                <FloatingInput
                  id="hostel-name"
                  label="Hostel name"
                  value={hostelName}
                  onChange={(event) => setHostelName(event.target.value)}
                  maxLength={100}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="hostel-gender">Hostel gender</Label>
                <Select
                  value={hostelGender}
                  onValueChange={(value) => {
                    if (value === 'MALE' || value === 'FEMALE') setHostelGender(value);
                  }}
                >
                  <SelectTrigger id="hostel-gender">
                    <SelectValue placeholder="Choose gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MALE">Boys’ hostel</SelectItem>
                    <SelectItem value="FEMALE">Girls’ hostel</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {staffOptions.length ? (
                <div className="space-y-2">
                  <Label htmlFor="head-staff">House master / mistress</Label>
                  <Select
                    value={hostelHeadStaff || 'none'}
                    onValueChange={(value) => setHostelHeadStaff(value === 'none' ? '' : value)}
                  >
                    <SelectTrigger id="head-staff">
                      <SelectValue placeholder="Optional" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not assigned</SelectItem>
                      {staffOptions.map((staff) => (
                        <SelectItem key={staff.id} value={staff.id}>
                          {staff.first_name} {staff.last_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              <div className="flex items-end justify-end">
                <Button type="submit" disabled={saving || !branchId}>
                  <Plus />
                  Create hostel
                </Button>
              </div>
            </form>
          ) : (
            <p className="border-t border-border pt-4 text-sm text-muted-foreground">
              Hostel records are created and deactivated by a tenant-wide Boarding manager.
            </p>
          )}
        </div>
      );
    }

    if (step === 'rooms') {
      return (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold">Rooms & beds</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Generate rooms in batches. Occupancy is derived from active allocations; it is never
              stored as a count.
            </p>
          </div>
          {hostels.length ? (
            <>
              <div className="max-w-sm space-y-2">
                <Label htmlFor="room-hostel">Hostel</Label>
                <Select
                  value={selectedHostel?.id ?? ''}
                  onValueChange={setSelectedHostelId}
                >
                  <SelectTrigger id="room-hostel">
                    <SelectValue placeholder="Choose hostel" />
                  </SelectTrigger>
                  <SelectContent>
                    {hostels.map((hostel) => (
                      <SelectItem key={hostel.id} value={hostel.id}>
                        {hostel.name} · {hostel.gender === 'MALE' ? 'Boys' : 'Girls'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <form onSubmit={(event) => void saveRoomBatch(event)} className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-3">
                <FloatingInput
                  id="room-prefix"
                  label="Room name prefix"
                  value={roomPrefix}
                  onChange={(event) => setRoomPrefix(event.target.value)}
                  required
                />
                <FloatingInput
                  id="first-room-number"
                  label="First room number"
                  type="number"
                  min="1"
                  value={firstRoomNumber}
                  onChange={(event) => setFirstRoomNumber(event.target.value)}
                  required
                />
                <FloatingInput
                  id="room-count"
                  label="Number of rooms"
                  type="number"
                  min="1"
                  max="100"
                  value={roomCount}
                  onChange={(event) => setRoomCount(event.target.value)}
                  required
                />
                <FloatingInput
                  id="beds-per-room"
                  label="Beds per room"
                  type="number"
                  min="1"
                  max="20"
                  value={bedsPerRoom}
                  onChange={(event) => setBedsPerRoom(event.target.value)}
                  required
                />
                <FloatingInput
                  id="room-floor"
                  label="Floor (optional)"
                  value={roomFloor}
                  onChange={(event) => setRoomFloor(event.target.value)}
                />
                <div className="space-y-2">
                  <Label htmlFor="room-type">Room type</Label>
                  <Select
                    value={roomType}
                    onValueChange={(value) => {
                      if (isOneOf(ROOM_TYPES, value)) setRoomType(value);
                    }}
                  >
                    <SelectTrigger id="room-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROOM_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>{roomTypeLabel(type)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                  <Button type="submit" disabled={saving || !selectedHostel?.is_active}>
                    Generate rooms and beds
                  </Button>
                </div>
              </form>
              {selectedHostelRooms.length ? (
                <div className="space-y-4">
                  {selectedHostelRooms.map((room) => {
                    const roomBeds = selectedHostelBeds.filter((bed) => bed.room_id === room.id);
                    return (
                      <section key={room.id} className="border-t border-border pt-4">
                        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-semibold">{room.name}</h3>
                          <p className="text-xs text-muted-foreground">
                            {roomTypeLabel(room.type)}{room.floor ? ` · ${room.floor}` : ''} · {roomBeds.length} beds
                          </p>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                          {roomBeds.map((bed) => {
                            const occupant = assignmentByBed.get(bed.id);
                            const occupied = Boolean(occupant);
                            return (
                              <div key={bed.id} className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
                                <div className="min-w-0">
                                  <p className="font-medium">{bed.label}</p>
                                  <p className="truncate text-xs text-muted-foreground">
                                    {occupied ? studentLabel(studentById.get(occupant?.student_id ?? '')) : bed.status.toLowerCase()}
                                  </p>
                                </div>
                                {occupied ? (
                                  <span className="shrink-0 rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                                    Occupied
                                  </span>
                                ) : (
                                  <Select
                                    value={bed.status}
                                    onValueChange={(value) => {
                                      if (isOneOf(BED_STATUSES, value)) {
                                        void runAction(
                                          () => updateBoardingBedStatus(bed.id, value),
                                          'Bed status updated.'
                                        );
                                      }
                                    }}
                                  >
                                    <SelectTrigger className="w-36" aria-label={`Status for ${bed.label}`}>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {BED_STATUSES.map((status) => (
                                        <SelectItem key={status} value={status}>
                                          {status === 'AVAILABLE' ? 'Available' : status === 'MAINTENANCE' ? 'Maintenance' : 'Reserved'}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  title="No rooms in this hostel"
                  description="Use the generator to create rooms and their beds. Bed count is the source of truth for capacity."
                />
              )}
            </>
          ) : (
            <EmptyState
              title="Create a hostel first"
              description="Room and bed records always belong to a hostel. Complete the Hostels step first."
              action={<Button type="button" variant="outline" onClick={() => setStep('hostels')}>Go to hostels</Button>}
            />
          )}
        </div>
      );
    }

    if (step === 'profiles') {
      return (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold">Student boarding profiles</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Record full boarding or day status with an effective date. A change creates a new
              history entry instead of overwriting the earlier record.
            </p>
          </div>
          {canManageBoarding ? (
            <form onSubmit={(event) => void saveProfile(event)} className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2">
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
                <Select value={profileType} onValueChange={(value) => {
                  if (value === 'FULL' || value === 'DAY') setProfileType(value);
                }}>
                  <SelectTrigger id="profile-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FULL">Full boarder</SelectItem>
                    <SelectItem value="DAY">Day student</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-status">Profile status</Label>
                <Select value={profileStatus} onValueChange={(value) => {
                  if (isOneOf(PROFILE_STATUSES, value)) setProfileStatus(value);
                }}>
                  <SelectTrigger id="profile-status"><SelectValue /></SelectTrigger>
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
                <Input id="profile-start" type="date" value={profileStartDate} onChange={(event) => setProfileStartDate(event.target.value)} required />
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
                      <td className="px-3 py-3 font-medium">{studentLabel(studentById.get(profile.student_id))}</td>
                      <td className="px-3 py-3">{profile.boarding_type === 'FULL' ? 'Full boarder' : 'Day student'}</td>
                      <td className="px-3 py-3">{profile.status.charAt(0) + profile.status.slice(1).toLowerCase()}</td>
                      <td className="px-3 py-3">{formatDate(profile.start_date)}</td>
                      <td className="px-3 py-3">{formatDate(profile.end_date)}</td>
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
        </div>
      );
    }

    if (step === 'allocations') {
      const activeFullBoarderIds = new Set(activeFullBoarders.map((profile) => profile.student_id));
      const allocationOptions = students.filter((student) => activeFullBoarderIds.has(student.id));
      const swapOptions = activeAllocations.filter((allocation) => studentById.has(allocation.student_id));
      return (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold">Bed allocations</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              One active bed per student and one active student per bed are enforced in the database.
              Transfers close the previous allocation; swaps are recorded as paired changes.
            </p>
          </div>
          {allocationOptions.length && beds.length ? (
            <form onSubmit={(event) => void saveAllocation(event)} className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 lg:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="allocation-student">Full boarder</Label>
                <Select value={allocationStudentId || selectedAllocationStudent?.id || ''} onValueChange={(value) => {
                  setAllocationStudentId(value);
                  setAllocationBedId('');
                }}>
                  <SelectTrigger id="allocation-student"><SelectValue placeholder="Choose student" /></SelectTrigger>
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
                    Current bed: {bedById.get(selectedAllocation.bed_id)?.label ?? 'Unknown'} · choose a new bed to transfer.
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="allocation-bed">Available matching bed</Label>
                <Select value={allocationBedId} onValueChange={setAllocationBedId}>
                  <SelectTrigger id="allocation-bed"><SelectValue placeholder="Choose bed" /></SelectTrigger>
                  <SelectContent>
                    {availableBeds.map((bed) => (
                      <SelectItem key={bed.id} value={bed.id}>
                        {hostelById.get(bed.hostel_id)?.name} · {roomById.get(bed.room_id)?.name} · {bed.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="allocation-year">Academic year</Label>
                <Select value={selectedYearIdResolved} onValueChange={setSelectedYearId}>
                  <SelectTrigger id="allocation-year"><SelectValue placeholder="Choose year" /></SelectTrigger>
                  <SelectContent>
                    {academicYears.map((year) => <SelectItem key={year.id} value={year.id}>{year.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="allocation-term">Term</Label>
                <Select value={selectedTermIdResolved} onValueChange={setSelectedTermId}>
                  <SelectTrigger id="allocation-term"><SelectValue placeholder="Choose term" /></SelectTrigger>
                  <SelectContent>
                    {availableTerms.map((term) => <SelectItem key={term.id} value={term.id}>{term.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="allocation-start">Effective date</Label>
                <Input id="allocation-start" type="date" value={allocationStartDate} onChange={(event) => setAllocationStartDate(event.target.value)} required />
              </div>
              <div className="flex items-end justify-end">
                <Button type="submit" disabled={saving || !allocationBedId || !selectedYearIdResolved || !selectedTermIdResolved}>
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
              title={beds.length ? 'No full boarders are ready for allocation' : 'Create beds before allocating students'}
              description={beds.length ? 'Set an active Full boarder profile in the Student profiles step.' : 'Complete the Rooms & beds step first.'}
              action={
                <Button type="button" variant="outline" onClick={() => setStep(beds.length ? 'profiles' : 'rooms')}>
                  Continue setup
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
                  <Button type="submit" variant="destructive" disabled={saving}>Confirm end</Button>
                  <Button type="button" variant="outline" onClick={() => setEndAllocationId('')}>Cancel</Button>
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
                        <td className="px-3 py-3 font-medium">{studentLabel(studentById.get(allocation.student_id))}</td>
                        <td className="px-3 py-3">
                          {hostelById.get(allocation.hostel_id)?.name ?? 'Unknown hostel'} · {bedById.get(allocation.bed_id)?.label ?? 'Unknown bed'}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">
                          {academicTerms.find((term) => term.id === allocation.term_id)?.name ?? '—'}
                        </td>
                        <td className="px-3 py-3">{formatDate(allocation.start_date)}</td>
                        <td className="px-3 py-3 text-right">
                          <Button type="button" size="sm" variant="outline" onClick={() => {
                            setEndAllocationId(allocation.id);
                            setEndAllocationReason('');
                          }}>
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
                        <SelectTrigger id="swap-student-a"><SelectValue placeholder="Choose first student" /></SelectTrigger>
                        <SelectContent>
                          {swapOptions.map((allocation) => (
                            <SelectItem key={allocation.id} value={allocation.student_id}>{studentLabel(studentById.get(allocation.student_id))}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="swap-student-b">Second student</Label>
                      <Select value={swapStudentB} onValueChange={setSwapStudentB}>
                        <SelectTrigger id="swap-student-b"><SelectValue placeholder="Choose second student" /></SelectTrigger>
                        <SelectContent>
                          {swapOptions.filter((allocation) => allocation.student_id !== swapStudentA).map((allocation) => (
                            <SelectItem key={allocation.id} value={allocation.student_id}>{studentLabel(studentById.get(allocation.student_id))}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="swap-start">Effective date</Label>
                      <Input id="swap-start" type="date" value={swapStartDate} onChange={(event) => setSwapStartDate(event.target.value)} required />
                    </div>
                    <div className="flex items-end justify-end">
                      <Button type="submit" disabled={saving || !selectedYearIdResolved || !selectedTermIdResolved}>Record bed swap</Button>
                    </div>
                  </form>
                </details>
              ) : null}
            </>
          ) : null}
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-semibold">Hostel staff</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Assign house masters, matrons, assistants, wardens and security staff. Branch-scoped
            staff permissions are limited to these active hostel assignments.
          </p>
        </div>
        {canManageBoarding ? (
          <form onSubmit={(event) => void saveStaffAssignment(event)} className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="staff-hostel">Hostel</Label>
              <Select value={selectedHostel?.id ?? ''} onValueChange={setSelectedHostelId}>
                <SelectTrigger id="staff-hostel"><SelectValue placeholder="Choose hostel" /></SelectTrigger>
                <SelectContent>
                  {hostels.filter((hostel) => hostel.is_active).map((hostel) => (
                    <SelectItem key={hostel.id} value={hostel.id}>{hostel.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-member">Staff member</Label>
              <Select value={staffId} onValueChange={setStaffId}>
                <SelectTrigger id="staff-member"><SelectValue placeholder="Choose staff member" /></SelectTrigger>
                <SelectContent>
                  {staffOptions.map((staff) => (
                    <SelectItem key={staff.id} value={staff.id}>{staff.first_name} {staff.last_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-role">Hostel role</Label>
              <Select value={staffRole} onValueChange={(value) => {
                if (isOneOf(STAFF_ROLES, value)) setStaffRole(value);
              }}>
                <SelectTrigger id="staff-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STAFF_ROLES.map((role) => <SelectItem key={role} value={role}>{staffRoleLabel(role)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-year">Academic year</Label>
              <Select value={selectedYearIdResolved} onValueChange={setSelectedYearId}>
                <SelectTrigger id="staff-year"><SelectValue placeholder="Choose year" /></SelectTrigger>
                <SelectContent>
                  {academicYears.map((year) => <SelectItem key={year.id} value={year.id}>{year.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff-start">Start date</Label>
              <Input id="staff-start" type="date" value={staffStartDate} onChange={(event) => setStaffStartDate(event.target.value)} required />
            </div>
            <div className="flex items-end justify-end">
              <Button type="submit" disabled={saving || !hostels.length || !staffOptions.length || !selectedYearIdResolved}>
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
                    <td className="px-3 py-3 font-medium">{staffNameById.get(assignment.staff_id) ?? 'Assigned staff'}</td>
                    <td className="px-3 py-3">{hostelById.get(assignment.hostel_id)?.name ?? 'Unknown hostel'}</td>
                    <td className="px-3 py-3">{staffRoleLabel(assignment.role)}</td>
                    <td className="px-3 py-3">{formatDate(assignment.start_date)}</td>
                    <td className="px-3 py-3">{assignment.end_date ? 'Ended' : 'Active'}</td>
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
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Boarding foundation"
        description="Set up hostels, define bed capacity and connect active boarders to safe, auditable allocations."
        actions={
          scopedBranches.length > 1 ? (
            <Select
              value={branchId}
              onValueChange={(value) => setCurrentBranchId(value)}
            >
              <SelectTrigger className="w-48" aria-label="Boarding branch">
                <SelectValue placeholder="Choose branch" />
              </SelectTrigger>
              <SelectContent>
                {scopedBranches.map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span className="text-sm text-muted-foreground">
              {branchId ? scopedBranches.find((branch) => branch.id === branchId)?.name ?? 'Branch' : 'No branch available'}
            </span>
          )
        }
      />

      {error ? (
        <div role="alert" className="flex flex-col gap-3 rounded-lg border border-error-border bg-error-soft px-4 py-3 text-sm text-error sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            Try again
          </Button>
        </div>
      ) : null}

      {!settings?.is_enabled && !canManageBoarding ? (
        <div role="status" className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Boarding is not enabled for this school. Ask a tenant-wide Boarding manager to enable it.
        </div>
      ) : null}

      <BoardingProgressOverview
        enabled={settings?.is_enabled === true}
        schoolName={tenant?.name ?? 'School'}
        completedSteps={completedStepIds.length}
        totalSteps={STEPS.length}
        hostels={hostels.length}
        rooms={rooms.filter((room) => room.is_active).length}
        beds={boardingBedCount}
        occupiedBeds={activeAllocations.length}
      />

      <div className="space-y-4">
        <BoardingStepNavigation
          steps={STEPS}
          activeStep={step}
          completedSteps={completedStepIds}
          onStepChange={setStep}
        />

        <Card className="min-w-0">
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="text-base">
              {STEPS.find((item) => item.id === step)?.label}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 p-4 sm:p-6">
            {renderStepContent()}
          </CardContent>
        </Card>
      </div>

      {isAdmin ? (
        <p className="text-xs text-muted-foreground">
          Module access is assigned separately in Roles & permissions; turning Boarding on does not grant staff access.
        </p>
      ) : null}
    </div>
  );
}
