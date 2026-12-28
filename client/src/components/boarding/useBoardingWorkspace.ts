import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import {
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
} from '@/lib/api';
import type {
  AcademicTerm,
  AcademicYear,
  BoardingBed,
  BoardingBedAllocation,
  BoardingHostel,
  BoardingProfile,
  BoardingRoom,
  BoardingSettings,
  BoardingStaffAssignment,
  BoardingStaffOption,
  BoardingStudent,
} from '@/types/types';

export function getLocalDateInputValue(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

export function messageFrom(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function studentLabel(student: BoardingStudent | undefined): string {
  if (!student) return 'Unknown student';
  return `${student.first_name} ${student.last_name} · ${student.admission_number}`;
}

export function useBoardingWorkspace() {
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

  const load = useCallback(async (): Promise<boolean> => {
    if (!hasAccess) {
      setLoading(false);
      return true;
    }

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

  const boardingBedCount = useMemo(
    () =>
      beds.filter((bed) => {
        const room = roomById.get(bed.room_id);
        return room?.is_active === true && (room.type === 'DORM' || room.type === 'CUBICLE');
      }).length,
    [beds, roomById]
  );

  const completedStepsCount = useMemo(() => {
    let count = 0;
    if (settings?.is_enabled) count += 1;
    if (hostels.length > 0) count += 1;
    if (beds.length > 0) count += 1;
    if (currentProfiles.length > 0) count += 1;
    if (activeAllocations.length > 0) count += 1;
    if (staffAssignments.some((a) => a.end_date === null)) count += 1;
    return count;
  }, [
    settings?.is_enabled,
    hostels.length,
    beds.length,
    currentProfiles.length,
    activeAllocations.length,
    staffAssignments,
  ]);

  async function runAction(
    action: () => Promise<unknown>,
    successMessage: string
  ): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await action();
      if (!(await load())) {
        throw new Error(
          'The change was saved, but the latest Boarding records could not be loaded.'
        );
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

  return {
    tenant,
    isAdmin,
    hasAccess,
    canManageBoarding,
    branchId,
    scopedBranches,
    setCurrentBranchId,
    refresh,
    settings,
    hostels,
    rooms,
    beds,
    students,
    profiles,
    allocations,
    activeAllocations,
    currentProfiles,
    activeFullBoarders,
    staffAssignments,
    staffOptions,
    academicYears,
    academicTerms,
    studentById,
    hostelById,
    roomById,
    bedById,
    assignmentByBed,
    boardingBedCount,
    completedStepsCount,
    loading,
    saving,
    error,
    load,
    runAction,
  };
}

export type BoardingWorkspaceState = ReturnType<typeof useBoardingWorkspace>;
