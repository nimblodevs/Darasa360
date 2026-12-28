import { localData } from '@/lib/local-data';
import type {
  ApprovalStatus,
  MyTimetableResponse,
  ParentChildTimetableResponse,
  SubjectAllocation,
  SubstitutionStatus,
  TeacherAvailability,
  TeacherAvailabilityType,
  TimetableChangeLog,
  TimetableConflictItem,
  TimetableEntry,
  TimetableMeta,
  TimetablePeriod,
  TimetablePeriodType,
  TimetableReportData,
  TimetableRoom,
  TimetableRoomType,
  TimetableSettings,
  TimetableStreamOption,
  TimetableSubstitution,
  TimetableTeacherOption,
  TimetableValidationReport,
  TimetableVersion,
  WeekdayKey,
} from '@/types/types';

function fail(message: string): never {
  throw new Error(message);
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface RawSettingsRow {
  tenant_id: string;
  days_of_week: WeekdayKey[];
  default_periods_per_day: number;
  allow_double_periods: boolean;
  max_consecutive_lessons_per_teacher: number;
  max_lessons_per_teacher_per_day: number;
  require_lab_for_practical: boolean;
}

interface RawPeriodRow {
  id: string;
  tenant_id: string;
  name: string;
  start_time: string;
  end_time: string;
  type: TimetablePeriodType;
  sort_order: number;
  day_of_week: WeekdayKey | null;
  is_active: boolean;
}

interface RawRoomRow {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  name: string;
  code: string | null;
  type: TimetableRoomType;
  capacity: number | null;
  is_active: boolean;
}

interface RawVersionRow {
  id: string;
  tenant_id: string;
  term_id: string;
  name: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  published_at: string | null;
  created_by: string | null;
  created_at: string;
}

interface RawAllocationRow {
  id: string;
  tenant_id: string;
  term_id: string;
  stream_id: string;
  subject_id: string;
  teacher_id: string;
  lessons_per_week: number;
  requires_double: boolean;
  preferred_room_type: TimetableRoomType | null;
}

interface RawEntryRow {
  id: string;
  tenant_id: string;
  version_id: string;
  day_of_week: WeekdayKey;
  period_id: string;
  stream_id: string;
  subject_id: string;
  teacher_id: string;
  room_id: string | null;
  is_double: boolean;
  double_group_id: string | null;
  locked_by_admin: boolean;
  notes: string | null;
}

interface RawAvailabilityRow {
  id: string;
  tenant_id: string;
  teacher_id: string;
  term_id: string;
  day_of_week: WeekdayKey;
  period_id: string;
  availability: TeacherAvailabilityType;
  reason: string | null;
  approval_status: ApprovalStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

interface RawSubstitutionRow {
  id: string;
  tenant_id: string;
  date: string;
  timetable_entry_id: string;
  absent_teacher_id: string;
  cover_teacher_id: string | null;
  status: SubstitutionStatus;
  reason: string | null;
}

interface RawChangeLogRow {
  id: string;
  tenant_id: string;
  version_id: string;
  action: string;
  reason: string | null;
  changed_by: string | null;
  changed_at: string;
}

const DEFAULT_DAYS: WeekdayKey[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];

async function loadTimetablePrimitives(schoolId: string) {
  const [
    termsRes,
    classroomsRes,
    gradesRes,
    subjectsRes,
    profilesRes,
    settingsRes,
    periodsRes,
    roomsRes,
    versionsRes,
    allocsRes,
    entriesRes,
    availsRes,
    subsRes,
    logsRes,
  ] = await Promise.all([
    localData.from('academic_terms').select('*').eq('tenant_id', schoolId).order('start_date', { ascending: true }).limit(200),
    localData.from('classrooms').select('*').eq('tenant_id', schoolId).order('name', { ascending: true }).limit(200),
    localData.from('grade_levels').select('*').eq('tenant_id', schoolId).limit(200),
    localData.from('subjects').select('*').eq('tenant_id', schoolId).order('name', { ascending: true }).limit(200),
    localData.from('profiles').select('*').eq('tenant_id', schoolId).limit(200),
    localData.from('timetable_settings').select('*').eq('tenant_id', schoolId).limit(10),
    localData.from('timetable_periods').select('*').eq('tenant_id', schoolId).limit(200),
    localData.from('timetable_rooms').select('*').eq('tenant_id', schoolId).limit(200),
    localData.from('timetable_versions').select('*').eq('tenant_id', schoolId).limit(200),
    localData.from('subject_allocations').select('*').eq('tenant_id', schoolId).limit(500),
    localData.from('timetable_entries').select('*').eq('tenant_id', schoolId).limit(2000),
    localData.from('teacher_availabilities').select('*').eq('tenant_id', schoolId).limit(500),
    localData.from('timetable_substitutions').select('*').eq('tenant_id', schoolId).limit(500),
    localData.from('timetable_change_logs').select('*').eq('tenant_id', schoolId).limit(500),
  ]);

  const rawSettings = (settingsRes.data?.[0] as RawSettingsRow | undefined) ?? {
    tenant_id: schoolId,
    days_of_week: DEFAULT_DAYS,
    default_periods_per_day: 6,
    allow_double_periods: true,
    max_consecutive_lessons_per_teacher: 3,
    max_lessons_per_teacher_per_day: 6,
    require_lab_for_practical: true,
  };

  const settings: TimetableSettings = {
    tenant_id: schoolId,
    daysOfWeek: Array.isArray(rawSettings.days_of_week) && rawSettings.days_of_week.length > 0 ? rawSettings.days_of_week : DEFAULT_DAYS,
    defaultPeriodsPerDay: rawSettings.default_periods_per_day ?? 6,
    allowDoublePeriods: Boolean(rawSettings.allow_double_periods ?? true),
    maxConsecutiveLessonsPerTeacher: rawSettings.max_consecutive_lessons_per_teacher ?? 3,
    maxLessonsPerTeacherPerDay: rawSettings.max_lessons_per_teacher_per_day ?? 6,
    requireLabForPractical: Boolean(rawSettings.require_lab_for_practical ?? true),
  };

  const grades = (gradesRes.data ?? []) as Array<{ id: string; name: string }>;
  const gradeMap = new Map(grades.map((g) => [g.id, g.name]));

  const streams: TimetableStreamOption[] = ((classroomsRes.data ?? []) as Array<{
    id: string;
    name: string;
    branch_id: string;
    grade_level_id: string;
  }>).map((c) => {
    const gradeName = gradeMap.get(c.grade_level_id);
    const label = gradeName && !c.name.toLowerCase().includes(gradeName.toLowerCase()) ? `${gradeName} — ${c.name}` : c.name;
    return { id: c.id, label, branchId: c.branch_id, gradeLevelId: c.grade_level_id };
  });

  const teachers: TimetableTeacherOption[] = ((profilesRes.data ?? []) as Array<{
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    is_active: boolean;
  }>)
    .filter((p) => p.is_active !== false)
    .map((p, idx) => ({
      id: p.id,
      fullName: `${p.first_name} ${p.last_name}`.trim() || p.email,
      email: p.email,
      employeeNumber: `STF-${String(idx + 1).padStart(3, '0')}`,
    }));

  const periods: TimetablePeriod[] = ((periodsRes.data ?? []) as RawPeriodRow[])
    .map((p) => ({
      id: p.id,
      tenant_id: p.tenant_id,
      name: p.name,
      startTime: p.start_time,
      endTime: p.end_time,
      type: p.type,
      sortOrder: p.sort_order,
      dayOfWeek: p.day_of_week,
      isActive: p.is_active !== false,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.startTime.localeCompare(b.startTime));

  const rooms: TimetableRoom[] = ((roomsRes.data ?? []) as RawRoomRow[])
    .map((r) => ({
      id: r.id,
      tenant_id: r.tenant_id,
      branch_id: r.branch_id,
      name: r.name,
      code: r.code,
      type: r.type,
      capacity: r.capacity,
      isActive: r.is_active !== false,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const terms = ((termsRes.data ?? []) as Array<{
    id: string;
    name: string;
    start_date: string;
    end_date: string;
    is_current: boolean;
  }>).map((t) => ({
    id: t.id,
    name: t.name,
    startDate: t.start_date,
    endDate: t.end_date,
    isCurrent: Boolean(t.is_current),
  }));

  const subjects = ((subjectsRes.data ?? []) as Array<{
    id: string;
    name: string;
    code: string;
    is_core: boolean;
  }>).map((s) => ({
    id: s.id,
    name: s.name,
    code: s.code,
    isCore: Boolean(s.is_core),
  }));

  const termMap = new Map(terms.map((t) => [t.id, t.name]));
  const versions: TimetableVersion[] = ((versionsRes.data ?? []) as RawVersionRow[])
    .map((v) => ({
      id: v.id,
      tenant_id: v.tenant_id,
      termId: v.term_id,
      termName: termMap.get(v.term_id),
      name: v.name,
      status: v.status,
      publishedAt: v.published_at,
      createdBy: v.created_by,
      createdAt: v.created_at,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    terms,
    streams,
    subjects,
    teachers,
    settings,
    periods,
    rooms,
    versions,
    rawAllocations: (allocsRes.data ?? []) as RawAllocationRow[],
    rawEntries: (entriesRes.data ?? []) as RawEntryRow[],
    rawAvailabilities: (availsRes.data ?? []) as RawAvailabilityRow[],
    rawSubstitutions: (subsRes.data ?? []) as RawSubstitutionRow[],
    rawChangeLogs: (logsRes.data ?? []) as RawChangeLogRow[],
  };
}

function hydrateEntries(
  rawEntries: RawEntryRow[],
  periods: TimetablePeriod[],
  streams: TimetableStreamOption[],
  subjects: Array<{ id: string; name: string }>,
  teachers: TimetableTeacherOption[],
  rooms: TimetableRoom[]
): TimetableEntry[] {
  const periodMap = new Map(periods.map((p) => [p.id, p]));
  const streamMap = new Map(streams.map((s) => [s.id, s]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  return rawEntries.map((e) => {
    const period = periodMap.get(e.period_id);
    const stream = streamMap.get(e.stream_id);
    const subject = subjectMap.get(e.subject_id);
    const teacher = teacherMap.get(e.teacher_id);
    const room = e.room_id ? roomMap.get(e.room_id) : undefined;
    return {
      id: e.id,
      tenant_id: e.tenant_id,
      versionId: e.version_id,
      dayOfWeek: e.day_of_week,
      periodId: e.period_id,
      periodName: period?.name ?? 'Period',
      startTime: period?.startTime ?? '',
      endTime: period?.endTime ?? '',
      streamId: e.stream_id,
      streamLabel: stream?.label ?? 'Class',
      subjectId: e.subject_id,
      subjectName: subject?.name ?? 'Subject',
      teacherId: e.teacher_id,
      teacherName: teacher?.fullName ?? 'Teacher',
      roomId: e.room_id,
      roomName: room?.name ?? null,
      roomType: room?.type ?? null,
      isDouble: Boolean(e.is_double),
      doubleGroupId: e.double_group_id,
      lockedByAdmin: Boolean(e.locked_by_admin),
      notes: e.notes,
    };
  });
}

async function appendChangeLog(
  schoolId: string,
  versionId: string,
  action: string,
  reason: string | null,
  actorId?: string | null
) {
  await localData.from('timetable_change_logs').insert({
    tenant_id: schoolId,
    version_id: versionId,
    action,
    reason,
    changed_by: actorId ?? null,
    changed_at: new Date().toISOString(),
  });
}

export async function getTimetableMeta(params: {
  schoolId: string;
  actorId?: string | null;
}): Promise<TimetableMeta> {
  const data = await loadTimetablePrimitives(params.schoolId);
  const teacherProfile = params.actorId
    ? data.teachers.find((t) => t.id === params.actorId) ?? null
    : null;

  return {
    terms: data.terms,
    streams: data.streams,
    subjects: data.subjects,
    teachers: data.teachers,
    rooms: data.rooms,
    periods: data.periods,
    settings: data.settings,
    teacherProfile,
  };
}

export async function listTimetableVersions(params: {
  schoolId: string;
  termId?: string;
}): Promise<TimetableVersion[]> {
  const data = await loadTimetablePrimitives(params.schoolId);
  return params.termId
    ? data.versions.filter((v) => v.termId === params.termId)
    : data.versions;
}

export async function createTimetableVersion(
  payload: { termId: string; name: string },
  options: { schoolId: string; actorId?: string | null }
): Promise<TimetableVersion> {
  const { data, error } = await localData
    .from('timetable_versions')
    .insert({
      tenant_id: options.schoolId,
      term_id: payload.termId,
      name: payload.name.trim(),
      status: 'DRAFT',
      published_at: null,
      created_by: options.actorId ?? null,
    })
    .select()
    .single();
  if (error) fail(error.message);
  const row = data as RawVersionRow;
  await appendChangeLog(options.schoolId, row.id, 'VERSION_CREATED', `Created draft "${row.name}"`, options.actorId);
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    termId: row.term_id,
    name: row.name,
    status: row.status,
    publishedAt: row.published_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export async function cloneTimetableVersion(
  versionId: string,
  options: { schoolId: string; actorId?: string | null }
): Promise<TimetableVersion> {
  const data = await loadTimetablePrimitives(options.schoolId);
  const source = data.versions.find((v) => v.id === versionId);
  if (!source) fail('Source timetable version not found.');

  const cloned = await createTimetableVersion(
    { termId: source.termId, name: `${source.name} (Copy)` },
    options
  );

  const sourceEntries = data.rawEntries.filter((e) => e.version_id === versionId);
  if (sourceEntries.length > 0) {
    const clones = sourceEntries.map((e) => ({
      tenant_id: options.schoolId,
      version_id: cloned.id,
      day_of_week: e.day_of_week,
      period_id: e.period_id,
      stream_id: e.stream_id,
      subject_id: e.subject_id,
      teacher_id: e.teacher_id,
      room_id: e.room_id,
      is_double: e.is_double,
      double_group_id: e.double_group_id,
      locked_by_admin: e.locked_by_admin,
      notes: e.notes,
    }));
    const { error } = await localData.from('timetable_entries').insert(clones);
    if (error) fail(error.message);
  }

  return cloned;
}

export async function archiveTimetableVersion(
  versionId: string,
  options: { schoolId: string; actorId?: string | null }
): Promise<void> {
  const { error } = await localData
    .from('timetable_versions')
    .update({ status: 'ARCHIVED' })
    .eq('id', versionId);
  if (error) fail(error.message);
  await appendChangeLog(options.schoolId, versionId, 'VERSION_ARCHIVED', 'Archived timetable version', options.actorId);
}

function evaluateConflicts(
  allEntriesForVersion: TimetableEntry[],
  allocationsForTerm: RawAllocationRow[],
  periods: TimetablePeriod[],
  settings: TimetableSettings,
  rooms: TimetableRoom[],
  subjects: Array<{ id: string; name: string }>,
  availabilities: RawAvailabilityRow[],
  candidate?: {
    dayOfWeek: WeekdayKey;
    periodId: string;
    streamId: string;
    subjectId: string;
    teacherId: string;
    roomId: string | null;
    isDouble?: boolean;
    ignoreEntryIds?: string[];
  }
): TimetableValidationReport {
  const hardConflicts: TimetableConflictItem[] = [];
  const softWarnings: TimetableConflictItem[] = [];
  const lessonPeriods = periods.filter((p) => p.type === 'LESSON' && p.isActive);
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  if (candidate) {
    const ignored = new Set(candidate.ignoreEntryIds ?? []);
    const activeEntries = allEntriesForVersion.filter((e) => !ignored.has(e.id));

    const checkSlot = (periodId: string, labelPrefix = '') => {
      const sameSlot = activeEntries.filter((e) => e.dayOfWeek === candidate.dayOfWeek && e.periodId === periodId);
      const classClash = sameSlot.find((e) => e.streamId === candidate.streamId);
      if (classClash) {
        hardConflicts.push({
          code: 'STREAM_CLASH',
          message: `${labelPrefix}This class stream already has ${classClash.subjectName} scheduled in this slot.`,
          entryId: classClash.id,
        });
      }
      const teacherClash = sameSlot.find((e) => e.teacherId === candidate.teacherId);
      if (teacherClash) {
        hardConflicts.push({
          code: 'TEACHER_CLASH',
          message: `${labelPrefix}${teacherClash.teacherName} is already teaching ${teacherClash.streamLabel} during this slot.`,
          entryId: teacherClash.id,
        });
      }
      if (candidate.roomId) {
        const roomClash = sameSlot.find((e) => e.roomId === candidate.roomId);
        if (roomClash) {
          hardConflicts.push({
            code: 'ROOM_CLASH',
            message: `${labelPrefix}${roomClash.roomName ?? 'Selected room'} is already booked by ${roomClash.streamLabel}.`,
            entryId: roomClash.id,
          });
        }
      }

      const av = availabilities.find(
        (a) =>
          a.teacher_id === candidate.teacherId &&
          a.day_of_week === candidate.dayOfWeek &&
          a.period_id === periodId &&
          a.approval_status !== 'REJECTED'
      );
      if (av?.availability === 'UNAVAILABLE') {
        hardConflicts.push({
          code: 'TEACHER_UNAVAILABLE',
          message: `${labelPrefix}Teacher is marked UNAVAILABLE for this slot${av.reason ? ` (${av.reason})` : ''}.`,
        });
      } else if (av?.availability === 'PREFERRED_OFF') {
        softWarnings.push({
          code: 'TEACHER_PREFERRED_OFF',
          message: `${labelPrefix}Teacher requested Preferred Off for this slot${av.reason ? ` (${av.reason})` : ''}.`,
        });
      }
    };

    checkSlot(candidate.periodId);

    if (candidate.isDouble) {
      const idx = lessonPeriods.findIndex((p) => p.id === candidate.periodId);
      const nextPeriod = idx >= 0 ? lessonPeriods[idx + 1] : undefined;
      if (!nextPeriod) {
        hardConflicts.push({
          code: 'DOUBLE_NO_NEXT_PERIOD',
          message: 'No consecutive lesson period follows the chosen period for a double lesson.',
        });
      } else {
        checkSlot(nextPeriod.id, 'Second period: ');
      }
    }

    const subj = subjectMap.get(candidate.subjectId);
    const room = candidate.roomId ? roomMap.get(candidate.roomId) : undefined;
    if (
      settings.requireLabForPractical &&
      subj &&
      /lab|biology|chemistry|physics|practical|ict|computer/i.test(subj.name) &&
      room &&
      room.type === 'CLASSROOM'
    ) {
      softWarnings.push({
        code: 'LAB_RECOMMENDED',
        message: `${subj.name} usually requires a Science Lab or ICT room rather than a standard classroom.`,
      });
    }

    const teacherDayCount = activeEntries.filter(
      (e) => e.teacherId === candidate.teacherId && e.dayOfWeek === candidate.dayOfWeek
    ).length;
    if (teacherDayCount + (candidate.isDouble ? 2 : 1) > settings.maxLessonsPerTeacherPerDay) {
      softWarnings.push({
        code: 'TEACHER_DAILY_CAP',
        message: `Exceeds daily teacher cap of ${settings.maxLessonsPerTeacherPerDay} lessons on ${candidate.dayOfWeek}.`,
      });
    }
  } else {
    // Validate whole version
    const slotGroups = new Map<string, TimetableEntry[]>();
    for (const entry of allEntriesForVersion) {
      const key = `${entry.dayOfWeek}:${entry.periodId}`;
      const bucket = slotGroups.get(key) ?? [];
      bucket.push(entry);
      slotGroups.set(key, bucket);
    }

    for (const [, group] of slotGroups) {
      const seenStreams = new Set<string>();
      const seenTeachers = new Set<string>();
      const seenRooms = new Set<string>();
      for (const e of group) {
        if (seenStreams.has(e.streamId)) {
          hardConflicts.push({ code: 'STREAM_CLASH', message: `${e.streamLabel} has double-booked lessons on ${e.dayOfWeek} (${e.periodName}).`, entryId: e.id });
        }
        seenStreams.add(e.streamId);

        if (seenTeachers.has(e.teacherId)) {
          hardConflicts.push({ code: 'TEACHER_CLASH', message: `${e.teacherName} is double-booked on ${e.dayOfWeek} (${e.periodName}).`, entryId: e.id });
        }
        seenTeachers.add(e.teacherId);

        if (e.roomId) {
          if (seenRooms.has(e.roomId)) {
            hardConflicts.push({ code: 'ROOM_CLASH', message: `${e.roomName ?? 'Room'} is double-booked on ${e.dayOfWeek} (${e.periodName}).`, entryId: e.id });
          }
          seenRooms.add(e.roomId);
        }
      }
    }
  }

  let unplacedAllocationCount = 0;
  for (const alloc of allocationsForTerm) {
    const placed = allEntriesForVersion.filter(
      (e) => e.streamId === alloc.stream_id && e.subjectId === alloc.subject_id
    ).length;
    if (placed < alloc.lessons_per_week) {
      unplacedAllocationCount += 1;
    }
  }

  return {
    totalEntries: allEntriesForVersion.length,
    hardConflictCount: hardConflicts.length,
    softWarningCount: softWarnings.length,
    unplacedAllocationCount,
    hardConflicts,
    softWarnings,
  };
}

export async function checkTimetablePlacement(
  versionId: string,
  placement: {
    dayOfWeek: WeekdayKey;
    periodId: string;
    streamId: string;
    subjectId: string;
    teacherId: string;
    roomId: string | null;
    isDouble?: boolean;
    ignoreEntryIds?: string[];
  },
  options: { schoolId: string }
): Promise<TimetableValidationReport> {
  const data = await loadTimetablePrimitives(options.schoolId);
  const version = data.versions.find((v) => v.id === versionId);
  const versionEntries = hydrateEntries(
    data.rawEntries.filter((e) => e.version_id === versionId),
    data.periods,
    data.streams,
    data.subjects,
    data.teachers,
    data.rooms
  );
  const termAllocs = version
    ? data.rawAllocations.filter((a) => a.term_id === version.termId)
    : [];
  const termAvails = version
    ? data.rawAvailabilities.filter((a) => a.term_id === version.termId)
    : [];

  return evaluateConflicts(
    versionEntries,
    termAllocs,
    data.periods,
    data.settings,
    data.rooms,
    data.subjects,
    termAvails,
    placement
  );
}

export async function validateTimetableVersionApi(
  versionId: string,
  options: { schoolId: string }
): Promise<TimetableValidationReport> {
  const data = await loadTimetablePrimitives(options.schoolId);
  const version = data.versions.find((v) => v.id === versionId);
  const versionEntries = hydrateEntries(
    data.rawEntries.filter((e) => e.version_id === versionId),
    data.periods,
    data.streams,
    data.subjects,
    data.teachers,
    data.rooms
  );
  const termAllocs = version
    ? data.rawAllocations.filter((a) => a.term_id === version.termId)
    : [];
  const termAvails = version
    ? data.rawAvailabilities.filter((a) => a.term_id === version.termId)
    : [];

  return evaluateConflicts(
    versionEntries,
    termAllocs,
    data.periods,
    data.settings,
    data.rooms,
    data.subjects,
    termAvails
  );
}

export async function publishTimetableVersion(
  versionId: string,
  payload: { notifyTeachers?: boolean; overrideReason?: string },
  options: { schoolId: string; actorId?: string | null }
): Promise<{ notificationsSent: number }> {
  const report = await validateTimetableVersionApi(versionId, { schoolId: options.schoolId });
  if (report.hardConflictCount > 0) {
    fail('Resolve all hard conflicts before publishing.');
  }
  const data = await loadTimetablePrimitives(options.schoolId);
  const version = data.versions.find((v) => v.id === versionId);
  if (!version) fail('Timetable version not found.');

  // Archive previous published versions in the same term
  const priorPublished = data.versions.filter(
    (v) => v.termId === version.termId && v.status === 'PUBLISHED' && v.id !== versionId
  );
  for (const oldVer of priorPublished) {
    await localData.from('timetable_versions').update({ status: 'ARCHIVED' }).eq('id', oldVer.id);
  }

  const { error } = await localData
    .from('timetable_versions')
    .update({ status: 'PUBLISHED', published_at: new Date().toISOString() })
    .eq('id', versionId);
  if (error) fail(error.message);

  await appendChangeLog(
    options.schoolId,
    versionId,
    'VERSION_PUBLISHED',
    payload.overrideReason ? `Published with override: ${payload.overrideReason}` : 'Timetable published',
    options.actorId
  );

  const uniqueTeachers = new Set(
    data.rawEntries.filter((e) => e.version_id === versionId).map((e) => e.teacher_id)
  );
  return { notificationsSent: payload.notifyTeachers ? uniqueTeachers.size : 0 };
}

export async function listTimetableEntries(
  versionId: string,
  params: { schoolId: string; streamId?: string; teacherId?: string; roomId?: string }
): Promise<{ entries: TimetableEntry[]; validation: TimetableValidationReport }> {
  const data = await loadTimetablePrimitives(params.schoolId);
  const version = data.versions.find((v) => v.id === versionId);
  const allEntries = hydrateEntries(
    data.rawEntries.filter((e) => e.version_id === versionId),
    data.periods,
    data.streams,
    data.subjects,
    data.teachers,
    data.rooms
  );

  const termAllocs = version ? data.rawAllocations.filter((a) => a.term_id === version.termId) : [];
  const termAvails = version ? data.rawAvailabilities.filter((a) => a.term_id === version.termId) : [];
  const validation = evaluateConflicts(
    allEntries,
    termAllocs,
    data.periods,
    data.settings,
    data.rooms,
    data.subjects,
    termAvails
  );

  let filtered = allEntries;
  if (params.streamId) filtered = filtered.filter((e) => e.streamId === params.streamId);
  if (params.teacherId) filtered = filtered.filter((e) => e.teacherId === params.teacherId);
  if (params.roomId) filtered = filtered.filter((e) => e.roomId === params.roomId);

  return { entries: filtered, validation };
}

export async function createTimetableEntry(
  versionId: string,
  payload: {
    dayOfWeek: WeekdayKey;
    periodId: string;
    streamId: string;
    subjectId: string;
    teacherId: string;
    roomId: string | null;
    isDouble?: boolean;
    lockedByAdmin?: boolean;
    notes?: string | null;
    reason?: string;
  },
  options: { schoolId: string; actorId?: string | null }
): Promise<{ softWarnings: TimetableConflictItem[] }> {
  const check = await checkTimetablePlacement(
    versionId,
    {
      dayOfWeek: payload.dayOfWeek,
      periodId: payload.periodId,
      streamId: payload.streamId,
      subjectId: payload.subjectId,
      teacherId: payload.teacherId,
      roomId: payload.roomId,
      isDouble: payload.isDouble,
    },
    { schoolId: options.schoolId }
  );

  if (check.hardConflicts.length > 0) {
    const err = new Error(check.hardConflicts[0]?.message ?? 'Hard scheduling conflict detected.') as Error & {
      details?: TimetableValidationReport;
    };
    err.details = check;
    throw err;
  }

  const data = await loadTimetablePrimitives(options.schoolId);
  const lessonPeriods = data.periods.filter((p) => p.type === 'LESSON' && p.isActive);
  const rowsToInsert: Array<Record<string, unknown>> = [
    {
      tenant_id: options.schoolId,
      version_id: versionId,
      day_of_week: payload.dayOfWeek,
      period_id: payload.periodId,
      stream_id: payload.streamId,
      subject_id: payload.subjectId,
      teacher_id: payload.teacherId,
      room_id: payload.roomId || null,
      is_double: Boolean(payload.isDouble),
      double_group_id: null,
      locked_by_admin: Boolean(payload.lockedByAdmin),
      notes: payload.notes ?? null,
    },
  ];

  if (payload.isDouble) {
    const idx = lessonPeriods.findIndex((p) => p.id === payload.periodId);
    const nextPeriod = idx >= 0 ? lessonPeriods[idx + 1] : undefined;
    if (nextPeriod) {
      rowsToInsert.push({
        tenant_id: options.schoolId,
        version_id: versionId,
        day_of_week: payload.dayOfWeek,
        period_id: nextPeriod.id,
        stream_id: payload.streamId,
        subject_id: payload.subjectId,
        teacher_id: payload.teacherId,
        room_id: payload.roomId || null,
        is_double: true,
        double_group_id: null,
        locked_by_admin: Boolean(payload.lockedByAdmin),
        notes: payload.notes ?? null,
      });
    }
  }

  const { error } = await localData.from('timetable_entries').insert(rowsToInsert);
  if (error) fail(error.message);

  await appendChangeLog(
    options.schoolId,
    versionId,
    'ENTRY_CREATED',
    payload.reason ?? 'Scheduled lesson slot',
    options.actorId
  );

  return { softWarnings: check.softWarnings };
}

export async function updateTimetableEntry(
  versionId: string,
  entryId: string,
  payload: {
    dayOfWeek: WeekdayKey;
    periodId: string;
    subjectId: string;
    teacherId: string;
    roomId: string | null;
    notes?: string | null;
    reason?: string;
  },
  options: { schoolId: string; actorId?: string | null }
): Promise<{ softWarnings: TimetableConflictItem[] }> {
  const data = await loadTimetablePrimitives(options.schoolId);
  const existing = data.rawEntries.find((e) => e.id === entryId);
  if (!existing) fail('Lesson entry not found.');

  const check = await checkTimetablePlacement(
    versionId,
    {
      dayOfWeek: payload.dayOfWeek,
      periodId: payload.periodId,
      streamId: existing.stream_id,
      subjectId: payload.subjectId,
      teacherId: payload.teacherId,
      roomId: payload.roomId,
      ignoreEntryIds: [entryId],
    },
    { schoolId: options.schoolId }
  );

  if (check.hardConflicts.length > 0) {
    const err = new Error(check.hardConflicts[0]?.message ?? 'Hard scheduling conflict detected.') as Error & {
      details?: TimetableValidationReport;
    };
    err.details = check;
    throw err;
  }

  const { error } = await localData
    .from('timetable_entries')
    .update({
      day_of_week: payload.dayOfWeek,
      period_id: payload.periodId,
      subject_id: payload.subjectId,
      teacher_id: payload.teacherId,
      room_id: payload.roomId || null,
      notes: payload.notes ?? null,
    })
    .eq('id', entryId);
  if (error) fail(error.message);

  await appendChangeLog(
    options.schoolId,
    versionId,
    'ENTRY_UPDATED',
    payload.reason ?? 'Updated lesson slot',
    options.actorId
  );

  return { softWarnings: check.softWarnings };
}

export async function deleteTimetableEntry(
  versionId: string,
  entryId: string,
  options: { schoolId: string; actorId?: string | null; reason?: string }
): Promise<void> {
  const { error } = await localData.from('timetable_entries').delete().eq('id', entryId);
  if (error) fail(error.message);
  await appendChangeLog(
    options.schoolId,
    versionId,
    'ENTRY_DELETED',
    options.reason ?? 'Removed lesson from grid',
    options.actorId
  );
}

export async function lockTimetableEntry(
  versionId: string,
  entryId: string,
  payload: { locked: boolean },
  options: { schoolId: string; actorId?: string | null }
): Promise<void> {
  const { error } = await localData
    .from('timetable_entries')
    .update({ locked_by_admin: payload.locked })
    .eq('id', entryId);
  if (error) fail(error.message);
  await appendChangeLog(
    options.schoolId,
    versionId,
    payload.locked ? 'ENTRY_LOCKED' : 'ENTRY_UNLOCKED',
    payload.locked ? 'Locked lesson slot' : 'Unlocked lesson slot',
    options.actorId
  );
}

export async function swapTimetableEntries(
  versionId: string,
  payload: { sourceEntryId: string; targetEntryId: string; reason?: string },
  options: { schoolId: string; actorId?: string | null }
): Promise<void> {
  const data = await loadTimetablePrimitives(options.schoolId);
  const source = data.rawEntries.find((e) => e.id === payload.sourceEntryId);
  const target = data.rawEntries.find((e) => e.id === payload.targetEntryId);
  if (!source || !target) fail('Both lesson slots must exist to swap.');
  if (source.locked_by_admin || target.locked_by_admin) {
    fail('Locked slots cannot be swapped. Unlock them first.');
  }

  await localData
    .from('timetable_entries')
    .update({ day_of_week: target.day_of_week, period_id: target.period_id })
    .eq('id', source.id);
  await localData
    .from('timetable_entries')
    .update({ day_of_week: source.day_of_week, period_id: source.period_id })
    .eq('id', target.id);

  await appendChangeLog(
    options.schoolId,
    versionId,
    'ENTRIES_SWAPPED',
    payload.reason ?? 'Swapped two lesson slots',
    options.actorId
  );
}

export async function listSubjectAllocations(params: {
  schoolId: string;
  termId?: string;
  versionId?: string;
  streamId?: string;
  teacherId?: string;
}): Promise<SubjectAllocation[]> {
  const data = await loadTimetablePrimitives(params.schoolId);
  const streamMap = new Map(data.streams.map((s) => [s.id, s.label]));
  const subjectMap = new Map(data.subjects.map((s) => [s.id, s.name]));
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t.fullName]));

  const versionEntries = params.versionId
    ? data.rawEntries.filter((e) => e.version_id === params.versionId)
    : [];

  return data.rawAllocations
    .filter((a) => !params.termId || a.term_id === params.termId)
    .filter((a) => !params.streamId || a.stream_id === params.streamId)
    .filter((a) => !params.teacherId || a.teacher_id === params.teacherId)
    .map((a) => {
      const placedLessons = versionEntries.filter(
        (e) => e.stream_id === a.stream_id && e.subject_id === a.subject_id
      ).length;
      return {
        id: a.id,
        tenant_id: a.tenant_id,
        termId: a.term_id,
        streamId: a.stream_id,
        streamLabel: streamMap.get(a.stream_id) ?? 'Class',
        subjectId: a.subject_id,
        subjectName: subjectMap.get(a.subject_id) ?? 'Subject',
        teacherId: a.teacher_id,
        teacherName: teacherMap.get(a.teacher_id) ?? 'Teacher',
        lessonsPerWeek: a.lessons_per_week,
        requiresDouble: Boolean(a.requires_double),
        preferredRoomType: a.preferred_room_type,
        placedLessons,
        remainingLessons: Math.max(0, a.lessons_per_week - placedLessons),
      };
    });
}

export async function createSubjectAllocation(
  payload: {
    termId: string;
    streamId: string;
    subjectId: string;
    teacherId: string;
    lessonsPerWeek: number;
    requiresDouble: boolean;
    preferredRoomType: TimetableRoomType | null;
  },
  options: { schoolId: string }
): Promise<void> {
  const { error } = await localData.from('subject_allocations').upsert(
    {
      tenant_id: options.schoolId,
      term_id: payload.termId,
      stream_id: payload.streamId,
      subject_id: payload.subjectId,
      teacher_id: payload.teacherId,
      lessons_per_week: payload.lessonsPerWeek,
      requires_double: payload.requiresDouble,
      preferred_room_type: payload.preferredRoomType || null,
    },
    { onConflict: 'tenant_id,term_id,stream_id,subject_id' }
  );
  if (error) fail(error.message);
}

export async function deleteSubjectAllocation(id: string): Promise<void> {
  const { error } = await localData.from('subject_allocations').delete().eq('id', id);
  if (error) fail(error.message);
}

export async function copySubjectAllocationsFromTerm(
  payload: { sourceTermId: string; targetTermId: string; overwriteExisting?: boolean },
  options: { schoolId: string }
): Promise<{ createdCount: number }> {
  const data = await loadTimetablePrimitives(options.schoolId);
  const sourceAllocs = data.rawAllocations.filter((a) => a.term_id === payload.sourceTermId);
  const existingTargetKeys = new Set(
    data.rawAllocations
      .filter((a) => a.term_id === payload.targetTermId)
      .map((a) => `${a.stream_id}:${a.subject_id}`)
  );

  const toInsert = sourceAllocs
    .filter((a) => payload.overwriteExisting || !existingTargetKeys.has(`${a.stream_id}:${a.subject_id}`))
    .map((a) => ({
      tenant_id: options.schoolId,
      term_id: payload.targetTermId,
      stream_id: a.stream_id,
      subject_id: a.subject_id,
      teacher_id: a.teacher_id,
      lessons_per_week: a.lessons_per_week,
      requires_double: a.requires_double,
      preferred_room_type: a.preferred_room_type,
    }));

  if (toInsert.length > 0) {
    const { error } = await localData.from('subject_allocations').upsert(toInsert, {
      onConflict: 'tenant_id,term_id,stream_id,subject_id',
    });
    if (error) fail(error.message);
  }
  return { createdCount: toInsert.length };
}

export async function updateTimetableSettings(
  payload: Partial<TimetableSettings>,
  options: { schoolId: string }
): Promise<void> {
  const { error } = await localData.from('timetable_settings').upsert(
    {
      tenant_id: options.schoolId,
      days_of_week: payload.daysOfWeek ?? DEFAULT_DAYS,
      default_periods_per_day: payload.defaultPeriodsPerDay ?? 6,
      allow_double_periods: payload.allowDoublePeriods ?? true,
      max_consecutive_lessons_per_teacher: payload.maxConsecutiveLessonsPerTeacher ?? 3,
      max_lessons_per_teacher_per_day: payload.maxLessonsPerTeacherPerDay ?? 6,
      require_lab_for_practical: payload.requireLabForPractical ?? true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'tenant_id' }
  );
  if (error) fail(error.message);
}

export async function createTimetablePeriod(
  payload: {
    name: string;
    startTime: string;
    endTime: string;
    type: TimetablePeriodType;
    sortOrder: number;
    dayOfWeek: WeekdayKey | null;
  },
  options: { schoolId: string }
): Promise<void> {
  const { error } = await localData.from('timetable_periods').insert({
    tenant_id: options.schoolId,
    name: payload.name.trim(),
    start_time: payload.startTime,
    end_time: payload.endTime,
    type: payload.type,
    sort_order: payload.sortOrder,
    day_of_week: payload.dayOfWeek || null,
    is_active: true,
  });
  if (error) fail(error.message);
}

export async function deleteTimetablePeriod(periodId: string): Promise<void> {
  const { error } = await localData.from('timetable_periods').delete().eq('id', periodId);
  if (error) fail(error.message);
}

export async function createTimetableRoom(
  payload: {
    name: string;
    code: string | null;
    type: TimetableRoomType;
    capacity: number | null;
    branchId?: string | null;
  },
  options: { schoolId: string }
): Promise<void> {
  const { error } = await localData.from('timetable_rooms').insert({
    tenant_id: options.schoolId,
    branch_id: payload.branchId || null,
    name: payload.name.trim(),
    code: payload.code?.trim() || null,
    type: payload.type,
    capacity: payload.capacity,
    is_active: true,
  });
  if (error) fail(error.message);
}

export async function deleteTimetableRoom(roomId: string): Promise<void> {
  const { error } = await localData.from('timetable_rooms').delete().eq('id', roomId);
  if (error) fail(error.message);
}

export async function listTeacherAvailabilities(params: {
  schoolId: string;
  termId?: string;
  teacherId?: string;
}): Promise<{
  availabilities: TeacherAvailability[];
  approvedLeaves: Array<{ id: string; teacherName: string; startDate: string; endDate: string; reason: string | null; leaveType?: string }>;
}> {
  const data = await loadTimetablePrimitives(params.schoolId);
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t.fullName]));
  const periodMap = new Map(data.periods.map((p) => [p.id, p.name]));

  const availabilities: TeacherAvailability[] = data.rawAvailabilities
    .filter((a) => !params.termId || a.term_id === params.termId)
    .filter((a) => !params.teacherId || a.teacher_id === params.teacherId)
    .map((a) => ({
      id: a.id,
      tenant_id: a.tenant_id,
      teacherId: a.teacher_id,
      teacherName: teacherMap.get(a.teacher_id) ?? 'Teacher',
      termId: a.term_id,
      dayOfWeek: a.day_of_week,
      periodId: a.period_id,
      periodName: periodMap.get(a.period_id) ?? 'Period',
      availability: a.availability,
      reason: a.reason,
      approvalStatus: a.approval_status,
      reviewedBy: a.reviewed_by,
      reviewedAt: a.reviewed_at,
    }));

  return { availabilities, approvedLeaves: [] };
}

export async function saveTeacherAvailability(
  payload: {
    teacherId: string;
    termId: string;
    dayOfWeek: WeekdayKey;
    periodId: string;
    availability: TeacherAvailabilityType;
    reason: string | null;
  },
  options: { schoolId: string; isAdmin?: boolean }
): Promise<void> {
  const { error } = await localData.from('teacher_availabilities').upsert(
    {
      tenant_id: options.schoolId,
      teacher_id: payload.teacherId,
      term_id: payload.termId,
      day_of_week: payload.dayOfWeek,
      period_id: payload.periodId,
      availability: payload.availability,
      reason: payload.reason,
      approval_status: options.isAdmin ? 'APPROVED' : 'PENDING',
    },
    { onConflict: 'tenant_id,teacher_id,term_id,day_of_week,period_id' }
  );
  if (error) fail(error.message);
}

export async function reviewTeacherAvailability(
  availabilityId: string,
  payload: { approvalStatus: 'APPROVED' | 'REJECTED' },
  options: { actorId?: string | null }
): Promise<void> {
  const { error } = await localData
    .from('teacher_availabilities')
    .update({
      approval_status: payload.approvalStatus,
      reviewed_by: options.actorId ?? null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', availabilityId);
  if (error) fail(error.message);
}

function getWeekdayForIsoDate(isoDate: string): WeekdayKey {
  const parsed = new Date(`${isoDate}T00:00:00.000Z`);
  const dayIndex = parsed.getUTCDay();
  const map: Record<number, WeekdayKey> = {
    1: 'MONDAY',
    2: 'TUESDAY',
    3: 'WEDNESDAY',
    4: 'THURSDAY',
    5: 'FRIDAY',
    6: 'SATURDAY',
  };
  return map[dayIndex] ?? 'MONDAY';
}

export async function listTimetableSubstitutions(params: {
  schoolId: string;
  date: string;
  versionId?: string;
}): Promise<{
  absentTeachers: Array<{ teacherId: string; teacherName: string; reason: string }>;
  affectedLessons: Array<{
    timetableEntryId: string;
    subjectName: string;
    streamLabel: string;
    periodName: string;
    startTime: string;
    endTime: string;
    roomName: string | null;
    absentTeacherId: string;
    absentTeacherName: string;
    absenceReason: string;
    substitution: TimetableSubstitution | null;
    suggestedCovers: Array<{ teacherId: string; teacherName: string; qualified: boolean; coverCount: number }>;
  }>;
}> {
  const data = await loadTimetablePrimitives(params.schoolId);
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t]));
  const versionId =
    params.versionId ||
    data.versions.find((v) => v.status === 'PUBLISHED')?.id ||
    data.versions[0]?.id ||
    '';
  const dayOfWeek = getWeekdayForIsoDate(params.date);
  const versionEntries = hydrateEntries(
    data.rawEntries.filter((e) => e.version_id === versionId && e.day_of_week === dayOfWeek),
    data.periods,
    data.streams,
    data.subjects,
    data.teachers,
    data.rooms
  );

  // Surface any teachers marked UNAVAILABLE on this weekday or teachers who already have substitution records on this date
  const dateSubs = data.rawSubstitutions.filter((s) => s.date === params.date);
  const unavailableIds = new Set<string>(
    data.rawAvailabilities
      .filter((a) => a.day_of_week === dayOfWeek && a.availability === 'UNAVAILABLE' && a.approval_status === 'APPROVED')
      .map((a) => a.teacher_id)
  );
  for (const sub of dateSubs) unavailableIds.add(sub.absent_teacher_id);

  // If no explicit unavailability records exist yet for today's schedule, surface today's scheduled lessons as cover-eligible so admins can assign ad-hoc cover anytime
  const absentTeachers = Array.from(unavailableIds).map((id) => ({
    teacherId: id,
    teacherName: teacherMap.get(id)?.fullName ?? 'Staff',
    reason: 'Approved unavailability / leave',
  }));

  const targetEntries =
    unavailableIds.size > 0
      ? versionEntries.filter((e) => unavailableIds.has(e.teacherId))
      : versionEntries;

  const coverCountByTeacher = new Map<string, number>();
  for (const s of data.rawSubstitutions) {
    if (s.cover_teacher_id && s.status === 'ASSIGNED') {
      coverCountByTeacher.set(s.cover_teacher_id, (coverCountByTeacher.get(s.cover_teacher_id) ?? 0) + 1);
    }
  }

  const affectedLessons = targetEntries.map((entry) => {
    const subRow = dateSubs.find((s) => s.timetable_entry_id === entry.id);
    const busyInPeriod = new Set(
      versionEntries.filter((e) => e.periodId === entry.periodId).map((e) => e.teacherId)
    );
    const qualifiedTeacherIds = new Set(
      data.rawAllocations.filter((a) => a.subject_id === entry.subjectId).map((a) => a.teacher_id)
    );

    const suggestedCovers = data.teachers
      .filter((t) => t.id !== entry.teacherId && !busyInPeriod.has(t.id))
      .map((t) => ({
        teacherId: t.id,
        teacherName: t.fullName,
        qualified: qualifiedTeacherIds.has(t.id),
        coverCount: coverCountByTeacher.get(t.id) ?? 0,
      }))
      .sort((a, b) => Number(b.qualified) - Number(a.qualified) || a.coverCount - b.coverCount);

    const substitution: TimetableSubstitution | null = subRow
      ? {
          id: subRow.id,
          tenant_id: subRow.tenant_id,
          date: subRow.date,
          timetableEntryId: subRow.timetable_entry_id,
          absentTeacherId: subRow.absent_teacher_id,
          absentTeacherName: teacherMap.get(subRow.absent_teacher_id)?.fullName ?? 'Teacher',
          coverTeacherId: subRow.cover_teacher_id,
          coverTeacherName: subRow.cover_teacher_id ? (teacherMap.get(subRow.cover_teacher_id)?.fullName ?? 'Cover Teacher') : null,
          status: subRow.status,
          reason: subRow.reason,
          subjectName: entry.subjectName,
          streamLabel: entry.streamLabel,
          periodName: entry.periodName,
          startTime: entry.startTime,
          endTime: entry.endTime,
          roomName: entry.roomName,
        }
      : null;

    return {
      timetableEntryId: entry.id,
      subjectName: entry.subjectName,
      streamLabel: entry.streamLabel,
      periodName: entry.periodName,
      startTime: entry.startTime,
      endTime: entry.endTime,
      roomName: entry.roomName,
      absentTeacherId: entry.teacherId,
      absentTeacherName: entry.teacherName,
      absenceReason: unavailableIds.has(entry.teacherId) ? 'Unavailable / Leave' : 'On-demand cover option',
      substitution,
      suggestedCovers,
    };
  });

  return { absentTeachers, affectedLessons };
}

export async function assignTimetableSubstitution(
  payload: {
    date: string;
    timetableEntryId: string;
    absentTeacherId: string;
    coverTeacherId: string | null;
    status: SubstitutionStatus;
    reason?: string;
  },
  options: { schoolId: string }
): Promise<void> {
  const { error } = await localData.from('timetable_substitutions').upsert(
    {
      tenant_id: options.schoolId,
      date: payload.date,
      timetable_entry_id: payload.timetableEntryId,
      absent_teacher_id: payload.absentTeacherId,
      cover_teacher_id: payload.coverTeacherId || null,
      status: payload.status,
      reason: payload.reason || null,
    },
    { onConflict: 'tenant_id,date,timetable_entry_id' }
  );
  if (error) fail(error.message);
}

export async function listTimetableChangeLogs(params: {
  schoolId: string;
  versionId?: string;
}): Promise<TimetableChangeLog[]> {
  const data = await loadTimetablePrimitives(params.schoolId);
  const versionMap = new Map(data.versions.map((v) => [v.id, v.name]));
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t.fullName]));

  return data.rawChangeLogs
    .filter((l) => !params.versionId || l.version_id === params.versionId)
    .map((l) => ({
      id: l.id,
      tenant_id: l.tenant_id,
      versionId: l.version_id,
      versionName: versionMap.get(l.version_id) ?? 'Timetable',
      action: l.action,
      reason: l.reason,
      changedBy: l.changed_by,
      changedByName: l.changed_by ? (teacherMap.get(l.changed_by) ?? 'Admin') : 'System',
      changedAt: l.changed_at,
    }))
    .sort((a, b) => b.changedAt.localeCompare(a.changedAt));
}

export async function getTimetableReports(params: {
  schoolId: string;
  termId?: string;
  versionId?: string;
}): Promise<TimetableReportData> {
  const data = await loadTimetablePrimitives(params.schoolId);
  const activeVersion =
    (params.versionId ? data.versions.find((v) => v.id === params.versionId) : undefined) ??
    data.versions.find((v) => v.termId === params.termId && v.status === 'PUBLISHED') ??
    data.versions.find((v) => v.termId === params.termId) ??
    data.versions[0] ??
    null;

  const versionEntries = activeVersion
    ? hydrateEntries(
        data.rawEntries.filter((e) => e.version_id === activeVersion.id),
        data.periods,
        data.streams,
        data.subjects,
        data.teachers,
        data.rooms
      )
    : [];

  const termId = activeVersion?.termId ?? params.termId ?? '';
  const termAllocs = data.rawAllocations.filter((a) => !termId || a.term_id === termId);
  const termAvails = data.rawAvailabilities.filter((a) => !termId || a.term_id === termId);

  const validation = evaluateConflicts(
    versionEntries,
    termAllocs,
    data.periods,
    data.settings,
    data.rooms,
    data.subjects,
    termAvails
  );

  const teacherLoads = data.teachers.map((t) => {
    const teacherEntries = versionEntries.filter((e) => e.teacherId === t.id);
    const byDay: Record<string, number> = {};
    for (const day of data.settings.daysOfWeek) {
      byDay[day] = teacherEntries.filter((e) => e.dayOfWeek === day).length;
    }
    const maxDay = Math.max(0, ...Object.values(byDay));
    const assignedCovers = data.rawSubstitutions.filter(
      (s) => s.cover_teacher_id === t.id && s.status === 'ASSIGNED'
    ).length;

    return {
      teacherId: t.id,
      teacherName: t.fullName,
      employeeNumber: t.employeeNumber,
      weeklyLessons: teacherEntries.length,
      byDay,
      assignedCovers,
      exceedsMaxDaily: maxDay > data.settings.maxLessonsPerTeacherPerDay,
    };
  });

  const lessonPeriodCount = data.periods.filter((p) => p.type === 'LESSON' && p.isActive).length;
  const totalAvailableSlots = Math.max(1, lessonPeriodCount * data.settings.daysOfWeek.length);

  const roomUtilization = data.rooms.map((r) => {
    const bookedSlots = versionEntries.filter((e) => e.roomId === r.id).length;
    return {
      roomId: r.id,
      name: r.name,
      type: r.type,
      capacity: r.capacity,
      bookedSlots,
      totalAvailableSlots,
      utilizationPercent: Math.round((bookedSlots / totalAvailableSlots) * 100),
    };
  });

  const streamMap = new Map(data.streams.map((s) => [s.id, s.label]));
  const subjectMap = new Map(data.subjects.map((s) => [s.id, s.name]));
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t.fullName]));

  const unplacedAllocations = termAllocs
    .map((a) => {
      const placedLessons = versionEntries.filter(
        (e) => e.streamId === a.stream_id && e.subjectId === a.subject_id
      ).length;
      const remainingLessons = Math.max(0, a.lessons_per_week - placedLessons);
      return {
        allocationId: a.id,
        streamLabel: streamMap.get(a.stream_id) ?? 'Class',
        subjectName: subjectMap.get(a.subject_id) ?? 'Subject',
        teacherName: teacherMap.get(a.teacher_id) ?? 'Teacher',
        placedLessons,
        requiredLessons: a.lessons_per_week,
        remainingLessons,
      };
    })
    .filter((item) => item.remainingLessons > 0);

  return {
    version: activeVersion,
    summary: {
      totalScheduledLessons: versionEntries.length,
      hardConflictCount: validation.hardConflictCount,
      softWarningCount: validation.softWarningCount,
      unplacedAllocationCount: unplacedAllocations.length,
      assignedSubstitutions: data.rawSubstitutions.filter((s) => s.status === 'ASSIGNED').length,
      pendingSubstitutions: data.rawSubstitutions.filter((s) => s.status === 'PENDING').length,
    },
    teacherLoads,
    roomUtilization,
    unplacedAllocations,
  };
}

export async function getMyTimetable(params: {
  schoolId: string;
  actorId?: string | null;
  termId?: string;
}): Promise<MyTimetableResponse> {
  const data = await loadTimetablePrimitives(params.schoolId);
  const term =
    (params.termId ? data.terms.find((t) => t.id === params.termId) : undefined) ??
    data.terms.find((t) => t.isCurrent) ??
    data.terms[0];
  const version =
    data.versions.find((v) => (!term || v.termId === term.id) && v.status === 'PUBLISHED') ??
    data.versions.find((v) => !term || v.termId === term.id) ??
    data.versions[0] ??
    null;

  const entries = version
    ? hydrateEntries(
        data.rawEntries.filter(
          (e) => e.version_id === version.id && (!params.actorId || e.teacher_id === params.actorId)
        ),
        data.periods,
        data.streams,
        data.subjects,
        data.teachers,
        data.rooms
      )
    : [];

  const teacher = params.actorId ? data.teachers.find((t) => t.id === params.actorId) ?? null : null;
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t.fullName]));
  const allHydrated = version
    ? hydrateEntries(
        data.rawEntries.filter((e) => e.version_id === version.id),
        data.periods,
        data.streams,
        data.subjects,
        data.teachers,
        data.rooms
      )
    : [];
  const entryMap = new Map(allHydrated.map((e) => [e.id, e]));

  const substitutions: TimetableSubstitution[] = data.rawSubstitutions
    .filter((s) => params.actorId && s.cover_teacher_id === params.actorId && s.status === 'ASSIGNED')
    .map((s) => {
      const entry = entryMap.get(s.timetable_entry_id);
      return {
        id: s.id,
        tenant_id: s.tenant_id,
        date: s.date,
        timetableEntryId: s.timetable_entry_id,
        absentTeacherId: s.absent_teacher_id,
        absentTeacherName: teacherMap.get(s.absent_teacher_id) ?? 'Teacher',
        coverTeacherId: s.cover_teacher_id,
        coverTeacherName: s.cover_teacher_id ? (teacherMap.get(s.cover_teacher_id) ?? 'Cover') : null,
        status: s.status,
        reason: s.reason,
        subjectName: entry?.subjectName ?? 'Subject',
        streamLabel: entry?.streamLabel ?? 'Class',
        periodName: entry?.periodName ?? 'Period',
        startTime: entry?.startTime ?? '',
        endTime: entry?.endTime ?? '',
        roomName: entry?.roomName ?? null,
      };
    });

  return {
    version,
    settings: data.settings,
    periods: data.periods,
    entries,
    substitutions,
    teacher,
  };
}

export async function getParentChildTimetable(
  studentId: string,
  params: { schoolId: string }
): Promise<ParentChildTimetableResponse> {
  const data = await loadTimetablePrimitives(params.schoolId);
  const { data: enrRows } = await localData
    .from('enrollments')
    .select('classroom_id, is_active')
    .eq('student_id', studentId)
    .limit(10);
  const activeEnrollment = ((enrRows ?? []) as Array<{ classroom_id: string | null; is_active: boolean }>).find(
    (e) => e.is_active && e.classroom_id
  );
  const stream =
    (activeEnrollment?.classroom_id
      ? data.streams.find((s) => s.id === activeEnrollment.classroom_id)
      : undefined) ??
    data.streams[0] ??
    null;

  const version =
    data.versions.find((v) => v.status === 'PUBLISHED') ??
    data.versions[0] ??
    null;

  const entries =
    version && stream
      ? hydrateEntries(
          data.rawEntries.filter((e) => e.version_id === version.id && e.stream_id === stream.id),
          data.periods,
          data.streams,
          data.subjects,
          data.teachers,
          data.rooms
        )
      : [];

  return {
    version,
    settings: data.settings,
    periods: data.periods,
    entries,
    stream,
    child: null,
  };
}

export async function exportTimetableFile(
  versionId: string,
  options: {
    format: 'csv' | 'html';
    schoolId: string;
    streamId?: string;
    teacherId?: string;
    roomId?: string;
  }
): Promise<{ content: string; filename: string; mimeType: string }> {
  const { entries } = await listTimetableEntries(versionId, {
    schoolId: options.schoolId,
    streamId: options.streamId,
    teacherId: options.teacherId,
    roomId: options.roomId,
  });

  if (options.format === 'html') {
    const rowsHtml = entries
      .map(
        (e) =>
          `<tr><td>${escapeHtml(e.dayOfWeek)}</td><td>${escapeHtml(e.periodName)} (${escapeHtml(e.startTime)}-${escapeHtml(e.endTime)})</td><td>${escapeHtml(e.streamLabel)}</td><td>${escapeHtml(e.subjectName)}</td><td>${escapeHtml(e.teacherName)}</td><td>${escapeHtml(e.roomName ?? '—')}</td></tr>`
      )
      .join('');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Timetable Export</title><style>body{font-family:system-ui,sans-serif;padding:24px;color:#141d19}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #d4dfd8;padding:8px 10px;text-align:left;font-size:13px}th{background:#ecf2ee}</style></head><body><h1>Class & School Timetable</h1><table><thead><tr><th>Day</th><th>Period</th><th>Class</th><th>Subject</th><th>Teacher</th><th>Room</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`;
    return {
      content: html,
      filename: `timetable-${versionId.slice(0, 8)}.html`,
      mimeType: 'text/html;charset=utf-8',
    };
  }

  const header = ['Day', 'Period', 'Time', 'Class', 'Subject', 'Teacher', 'Room', 'Double'];
  const csvCell = (val: string) => (/[",\r\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val);
  const lines = [
    header.join(','),
    ...entries.map((e) =>
      [
        e.dayOfWeek,
        e.periodName,
        `${e.startTime}-${e.endTime}`,
        e.streamLabel,
        e.subjectName,
        e.teacherName,
        e.roomName ?? '',
        e.isDouble ? 'Yes' : 'No',
      ]
        .map((c) => csvCell(String(c)))
        .join(',')
    ),
  ];

  return {
    content: `\uFEFF${lines.join('\r\n')}`,
    filename: `timetable-${versionId.slice(0, 8)}.csv`,
    mimeType: 'text/csv;charset=utf-8;',
  };
}
