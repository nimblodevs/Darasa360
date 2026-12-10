import { supabase } from '@/lib/supabase';
import type {
  Assessment,
  AssessmentAnalysis,
  AssessmentMode,
  AssessmentScore,
  AssessmentScoreHistoryItem,
  AssessmentScoreStatus,
  AssessmentType,
  AttendanceCorrectionItem,
  AttendanceCorrectionRequest,
  AttendanceSession,
  AttendanceSessionType,
  AttendanceStatus,
  ExamSession,
  HodCoverageGapRow,
  HodSupervisionDashboard,
  HodTeacherSupervisionRow,
  ImportPreviewResult,
  ImportPreviewRow,
  LessonDeliveryOutcome,
  LessonFlowStage,
  LessonPlan,
  LessonPlanContent,
  LessonPlanReview,
  MarkChangeItem,
  MarkChangeRequest,
  MessageTemplateKey,
  ParentMessageLog,
  PortalAnnouncement,
  PortalSettings,
  RemarkAuthorType,
  RemarkSnippet,
  RemarkSnippetCategory,
  ReportRemark,
  RubricLevel,
  RubricScale,
  SchemeOfWork,
  SchemeStatus,
  SchemeTopic,
  SchemeWeek,
  ScoreRowInput,
  ScoreRowResult,
  StaffDocument,
  StaffLeaveBalance,
  StaffLeaveRequest,
  StaffPayslip,
  StaffRoleAssignment,
  StaffScopedRole,
  StudentAttendanceRecord,
  TeacherClassRoster,
  TeacherScope,
  TeacherSelfProfile,
  TeacherTodayDashboard,
  TeacherTodayTask,
  TeachingNote,
  TimetableSwapRequest,
  TopicDeliveryStatus,
  WeeklyLessonSlot,
  WorkCoveredEntry,
} from '@/types/types';

function fail(message: string): never {
  throw new Error(message);
}

async function writeAuditLog(params: {
  schoolId: string;
  branchId?: string | null;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
}): Promise<void> {
  try {
    await supabase.from('audit_logs').insert({
      tenant_id: params.schoolId,
      branch_id: params.branchId ?? null,
      actor_id: params.actorId,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId,
      old_values: params.oldValues ?? null,
      new_values: params.newValues ?? null,
    });
  } catch {
    // audit log best-effort in client fallback
  }
}

const WEEKDAY_KEYS = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

function weekdayKeyForDate(dateIso: string): string {
  const dt = new Date(`${dateIso}T12:00:00Z`);
  return WEEKDAY_KEYS[dt.getUTCDay()] ?? 'MONDAY';
}

// -----------------------------------------------------------------------------
// Scope, Portal Settings & Today Dashboard
// -----------------------------------------------------------------------------

export async function getPortalSettings(schoolId: string): Promise<PortalSettings> {
  const { data } = await supabase
    .from('portal_settings')
    .select('*')
    .eq('tenant_id', schoolId)
    .maybeSingle();

  if (data) return data as PortalSettings;
  return {
    tenant_id: schoolId,
    parent_messaging: 'TEMPLATES_ONLY',
    quiet_hours_start: '20:00',
    quiet_hours_end: '06:00',
    messages_per_teacher_per_hour: 30,
    marks_lock_grace_hours: 0,
    remarks_open_at: null,
    remarks_close_at: null,
    register_open_time: '07:30',
    register_due_time: '09:00',
    lesson_attendance_enabled: true,
    cbc_rubrics_enabled: true,
    updated_at: new Date().toISOString(),
  };
}

export async function updatePortalSettings(
  schoolId: string,
  actorId: string,
  patch: Partial<PortalSettings>
): Promise<PortalSettings> {
  const current = await getPortalSettings(schoolId);
  const next = {
    ...current,
    ...patch,
    tenant_id: schoolId,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from('portal_settings')
    .upsert(next, { onConflict: 'tenant_id' })
    .select()
    .single();
  if (error) fail(error.message);
  await writeAuditLog({
    schoolId,
    actorId,
    action: 'PORTAL_SETTINGS_UPDATED',
    entityType: 'portal_settings',
    entityId: schoolId,
    newValues: patch as Record<string, unknown>,
  });
  return data as PortalSettings;
}

export async function getTeacherScope(params: {
  schoolId: string;
  staffId: string;
  isAdmin?: boolean;
}): Promise<TeacherScope> {
  const { schoolId, staffId, isAdmin = false } = params;
  const todayIso = new Date().toISOString().slice(0, 10);

  const [assignRes, classroomsRes, allocsRes, entriesRes, subsRes, actStaffRes, boardingStaffRes] =
    await Promise.all([
      supabase
        .from('staff_role_assignments')
        .select('*')
        .eq('tenant_id', schoolId)
        .eq('staff_id', staffId),
      supabase.from('classrooms').select('id, class_teacher_id').eq('tenant_id', schoolId),
      supabase
        .from('subject_allocations')
        .select('stream_id')
        .eq('tenant_id', schoolId)
        .eq('teacher_id', staffId),
      supabase
        .from('timetable_entries')
        .select('id, stream_id')
        .eq('tenant_id', schoolId)
        .eq('teacher_id', staffId),
      supabase
        .from('timetable_substitutions')
        .select('timetable_entry_id')
        .eq('tenant_id', schoolId)
        .eq('cover_teacher_id', staffId)
        .eq('date', todayIso)
        .eq('status', 'ASSIGNED'),
      supabase
        .from('activity_staff')
        .select('activity_id')
        .eq('tenant_id', schoolId)
        .eq('profile_id', staffId),
      supabase
        .from('boarding_staff_assignments')
        .select('hostel_id')
        .eq('tenant_id', schoolId)
        .eq('staff_id', staffId)
        .eq('is_active', true),
    ]);

  const assignments = ((assignRes.data ?? []) as StaffRoleAssignment[]).filter(
    (a) => !a.end_date || a.end_date >= todayIso
  );
  const roles = Array.from(new Set(assignments.map((a) => a.role))) as StaffScopedRole[];

  const classTeacherIds = new Set<string>(
    assignments
      .filter((a) => a.role === 'CLASS_TEACHER' && a.stream_id)
      .map((a) => a.stream_id as string)
  );
  ((classroomsRes.data ?? []) as Array<{ id: string; class_teacher_id?: string | null }>).forEach(
    (c) => {
      if (c.class_teacher_id === staffId) classTeacherIds.add(c.id);
    }
  );
  if (classTeacherIds.size > 0 && !roles.includes('CLASS_TEACHER')) {
    roles.push('CLASS_TEACHER');
  }

  const teachingStreamIds = new Set<string>([
    ...((allocsRes.data ?? []) as Array<{ stream_id: string }>).map((a) => a.stream_id),
    ...((entriesRes.data ?? []) as Array<{ stream_id: string }>).map((e) => e.stream_id),
    ...classTeacherIds,
  ]);

  const allEntriesRes = await supabase
    .from('timetable_entries')
    .select('id, stream_id')
    .eq('tenant_id', schoolId);
  const entryStreamMap = new Map(
    ((allEntriesRes.data ?? []) as Array<{ id: string; stream_id: string }>).map((e) => [
      e.id,
      e.stream_id,
    ])
  );
  const coverStreamIds = ((subsRes.data ?? []) as Array<{ timetable_entry_id: string }>)
    .map((s) => entryStreamMap.get(s.timetable_entry_id))
    .filter((x): x is string => Boolean(x));

  return {
    staff_id: staffId,
    is_admin: isAdmin,
    roles,
    assignments,
    class_teacher_stream_ids: Array.from(classTeacherIds),
    teaching_stream_ids: Array.from(teachingStreamIds),
    hod_departments: assignments
      .filter((a) => a.role === 'HOD' && a.department_name)
      .map((a) => a.department_name as string),
    cover_stream_ids_today: Array.from(new Set(coverStreamIds)),
    activity_ids: ((actStaffRes.data ?? []) as Array<{ activity_id: string }>).map(
      (a) => a.activity_id
    ),
    hostel_ids: ((boardingStaffRes.data ?? []) as Array<{ hostel_id: string }>).map(
      (b) => b.hostel_id
    ),
  };
}

export async function getTeacherTodayDashboard(params: {
  schoolId: string;
  teacherId: string;
  rosters: TeacherClassRoster[];
  dateIso?: string;
}): Promise<TeacherTodayDashboard> {
  const dateIso = params.dateIso ?? new Date().toISOString().slice(0, 10);
  const dayKey = weekdayKeyForDate(dateIso);
  const widgetErrors: TeacherTodayDashboard['widgetErrors'] = {};

  const [timetableResult, tasksResult, alertsResult, dutiesResult, noticesResult] =
    await Promise.allSettled([
      (async () => {
        const [
          versionsRes,
          entriesRes,
          periodsRes,
          subsRes,
          subjectsRes,
          classroomsRes,
          roomsRes,
          profilesRes,
          sessionsRes,
        ] = await Promise.all([
          supabase
            .from('timetable_versions')
            .select('id, status')
            .eq('tenant_id', params.schoolId)
            .eq('status', 'PUBLISHED'),
          supabase.from('timetable_entries').select('*').eq('tenant_id', params.schoolId),
          supabase.from('timetable_periods').select('*').eq('tenant_id', params.schoolId),
          supabase
            .from('timetable_substitutions')
            .select('*')
            .eq('tenant_id', params.schoolId)
            .eq('date', dateIso)
            .eq('cover_teacher_id', params.teacherId)
            .eq('status', 'ASSIGNED'),
          supabase.from('subjects').select('id, name').eq('tenant_id', params.schoolId),
          supabase.from('classrooms').select('id, name').eq('tenant_id', params.schoolId),
          supabase.from('timetable_rooms').select('id, name').eq('tenant_id', params.schoolId),
          supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', params.schoolId),
          supabase
            .from('attendance_sessions')
            .select('id, classroom_id, timetable_entry_id, status')
            .eq('tenant_id', params.schoolId)
            .eq('session_date', dateIso),
        ]);

        const publishedIds = new Set(
          ((versionsRes.data ?? []) as Array<{ id: string }>).map((v) => v.id)
        );
        const periodMap = new Map(
          ((periodsRes.data ?? []) as Array<{
            id: string;
            name: string;
            start_time: string;
            end_time: string;
            sort_order: number;
          }>).map((p) => [p.id, p])
        );
        const subjectMap = new Map(
          ((subjectsRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name])
        );
        const classMap = new Map(
          ((classroomsRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
        );
        const roomMap = new Map(
          ((roomsRes.data ?? []) as Array<{ id: string; name: string }>).map((r) => [r.id, r.name])
        );
        const profileMap = new Map(
          ((profilesRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
            (p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]
          )
        );

        const allEntries = (entriesRes.data ?? []) as Array<{
          id: string;
          version_id: string;
          day_of_week: string;
          period_id: string;
          stream_id: string;
          subject_id: string;
          teacher_id: string;
          room_id: string | null;
        }>;

        const ownToday = allEntries
          .filter(
            (e) =>
              (publishedIds.size === 0 || publishedIds.has(e.version_id)) &&
              e.teacher_id === params.teacherId &&
              e.day_of_week === dayKey
          )
          .map((e) => {
            const p = periodMap.get(e.period_id);
            return {
              timetable_entry_id: e.id,
              subject_id: e.subject_id,
              subject_name: subjectMap.get(e.subject_id) ?? 'Lesson',
              classroom_id: e.stream_id,
              classroom_name: classMap.get(e.stream_id) ?? 'Class',
              period_name: p?.name ?? 'Period',
              start_time: p?.start_time ?? '08:00',
              end_time: p?.end_time ?? '08:40',
              room_name: e.room_id ? roomMap.get(e.room_id) ?? null : null,
              sort_order: p?.sort_order ?? 1,
              is_cover: false,
            };
          });

        const entryById = new Map(allEntries.map((e) => [e.id, e]));
        const coverToday = ((subsRes.data ?? []) as Array<{
          id: string;
          timetable_entry_id: string;
          original_teacher_id: string;
          note: string | null;
        }>)
          .map((sub) => {
            const e = entryById.get(sub.timetable_entry_id);
            if (!e) return null;
            const p = periodMap.get(e.period_id);
            return {
              id: sub.id,
              timetable_entry_id: sub.timetable_entry_id,
              classroom_name: classMap.get(e.stream_id) ?? 'Class',
              subject_name: subjectMap.get(e.subject_id) ?? 'Subject',
              period_name: p?.name ?? 'Cover',
              start_time: p?.start_time ?? '09:00',
              end_time: p?.end_time ?? '09:40',
              original_teacher_name: profileMap.get(sub.original_teacher_id) ?? 'Colleague',
              note: sub.note,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        const sessions = (sessionsRes.data ?? []) as Array<{
          classroom_id: string;
          timetable_entry_id: string | null;
          status: AttendanceSession['status'];
        }>;

        // If today is weekend (no scheduled Monday-Friday lessons), preview next Monday lesson cleanly as fallback
        const sortedLessons = [...ownToday].sort((a, b) => a.start_time.localeCompare(b.start_time));
        const candidateNext =
          sortedLessons[0] ??
          allEntries
            .filter(
              (e) =>
                (publishedIds.size === 0 || publishedIds.has(e.version_id)) &&
                e.teacher_id === params.teacherId
            )
            .map((e) => {
              const p = periodMap.get(e.period_id);
              return {
                timetable_entry_id: e.id,
                subject_id: e.subject_id,
                subject_name: subjectMap.get(e.subject_id) ?? 'Lesson',
                classroom_id: e.stream_id,
                classroom_name: classMap.get(e.stream_id) ?? 'Class',
                period_name: `${e.day_of_week.slice(0, 3)} • ${p?.name ?? 'Period'}`,
                start_time: p?.start_time ?? '08:00',
                end_time: p?.end_time ?? '08:40',
                room_name: e.room_id ? roomMap.get(e.room_id) ?? null : null,
              };
            })[0] ??
          null;

        const nextSession = candidateNext
          ? sessions.find(
              (s) =>
                s.classroom_id === candidateNext.classroom_id &&
                (s.timetable_entry_id === candidateNext.timetable_entry_id || !s.timetable_entry_id)
            )
          : undefined;

        return {
          nextLesson: candidateNext
            ? {
                timetable_entry_id: candidateNext.timetable_entry_id,
                subject_name: candidateNext.subject_name,
                classroom_id: candidateNext.classroom_id,
                classroom_name: candidateNext.classroom_name,
                period_name: candidateNext.period_name,
                start_time: candidateNext.start_time,
                end_time: candidateNext.end_time,
                room_name: candidateNext.room_name,
                register_status: (nextSession?.status ?? 'UNOPENED') as
                  | AttendanceSession['status']
                  | 'UNOPENED',
              }
            : null,
          todayLessons: sortedLessons,
          coverToday,
        };
      })(),
      (async () => {
        const tasks: TeacherTodayTask[] = [];
        const [sessionsRes, assessmentsRes, markReqsRes, swapReqsRes] = await Promise.all([
          supabase
            .from('attendance_sessions')
            .select('classroom_id, status')
            .eq('tenant_id', params.schoolId)
            .eq('session_date', dateIso)
            .eq('type', 'DAILY'),
          supabase
            .from('assessments')
            .select('id, title, classroom_id, status, due_date')
            .eq('tenant_id', params.schoolId)
            .eq('created_by', params.teacherId),
          supabase
            .from('mark_change_requests')
            .select('id, requested_by, status')
            .eq('tenant_id', params.schoolId)
            .eq('status', 'PENDING'),
          supabase
            .from('swap_requests')
            .select('id, partner_staff_id, partner_accepted, status')
            .eq('tenant_id', params.schoolId)
            .eq('status', 'PENDING'),
        ]);

        const dailySessionByClass = new Map(
          ((sessionsRes.data ?? []) as Array<{ classroom_id: string; status: string }>).map((s) => [
            s.classroom_id,
            s.status,
          ])
        );
        for (const roster of params.rosters.filter((r) => r.is_class_teacher)) {
          const st = dailySessionByClass.get(roster.classroom_id);
          if (!st || st === 'OPEN') {
            tasks.push({
              id: `reg-${roster.classroom_id}`,
              type: 'REGISTER_DUE',
              title: `Take Daily Register — ${roster.classroom_name}`,
              subtitle: st === 'OPEN' ? 'Register saved as draft — submit before lock.' : 'Not opened yet today.',
              href: '/teacher/attendance',
              priority: 'HIGH',
            });
          }
        }

        for (const a of (assessmentsRes.data ?? []) as Array<{
          id: string;
          title: string;
          status?: string;
          due_date?: string | null;
        }>) {
          if (a.status === 'OPEN' || a.status === 'DRAFT') {
            tasks.push({
              id: `ass-${a.id}`,
              type: 'MARKS_DUE',
              title: `Marks Open: ${a.title}`,
              subtitle: a.due_date ? `Due ${a.due_date} — submit when complete.` : 'Submit marks for moderation.',
              href: '/teacher/gradebook',
              priority: 'NORMAL',
            });
          }
        }

        const pendingApprovals = ((markReqsRes.data ?? []) as Array<{
          id: string;
          requested_by: string;
        }>).filter((r) => r.requested_by !== params.teacherId);
        if (pendingApprovals.length > 0) {
          tasks.push({
            id: 'mark-change-approvals',
            type: 'APPROVAL',
            title: `${pendingApprovals.length} Mark Change Request(s) Awaiting Review`,
            subtitle: 'HOD / Exams peer verification required.',
            href: '/teacher/gradebook',
            priority: 'HIGH',
          });
        }

        const pendingSwaps = ((swapReqsRes.data ?? []) as Array<{
          id: string;
          partner_staff_id: string;
          partner_accepted: string | null;
        }>).filter((s) => s.partner_staff_id === params.teacherId && !s.partner_accepted);
        if (pendingSwaps.length > 0) {
          tasks.push({
            id: 'swap-approvals',
            type: 'APPROVAL',
            title: `${pendingSwaps.length} Lesson Swap Request(s)`,
            subtitle: 'Colleague requested a timetable slot swap.',
            href: '/teacher/timetable',
            priority: 'NORMAL',
          });
        }

        return tasks;
      })(),
      (async () => {
        const classIds = params.rosters.map((r) => r.classroom_id);
        if (classIds.length === 0) return [];
        const { data } = await supabase
          .from('student_attendance')
          .select('student_id, classroom_id, attendance_date, status')
          .eq('tenant_id', params.schoolId)
          .in('classroom_id', classIds)
          .order('attendance_date', { ascending: false })
          .limit(500);

        const studentMeta = new Map<string, { name: string; classroomName: string; classroomId: string }>();
        params.rosters.forEach((r) => {
          r.students.forEach((s) => {
            studentMeta.set(s.student_id, {
              name: `${s.first_name} ${s.last_name}`.trim(),
              classroomName: r.classroom_name,
              classroomId: r.classroom_id,
            });
          });
        });

        const byStudent = new Map<string, Array<{ date: string; status: string }>>();
        ((data ?? []) as Array<{ student_id: string; attendance_date: string; status: string }>).forEach(
          (row) => {
            const list = byStudent.get(row.student_id) ?? [];
            list.push({ date: row.attendance_date, status: row.status });
            byStudent.set(row.student_id, list);
          }
        );

        const alerts: TeacherTodayDashboard['alerts'] = [];
        byStudent.forEach((rows, studentId) => {
          const sorted = [...rows].sort((a, b) => b.date.localeCompare(a.date));
          let streak = 0;
          for (const item of sorted) {
            if (item.status === 'ABSENT') streak += 1;
            else break;
          }
          if (streak >= 3) {
            const meta = studentMeta.get(studentId);
            if (meta) {
              alerts.push({
                student_id: studentId,
                student_name: meta.name,
                classroom_id: meta.classroomId,
                classroom_name: meta.classroomName,
                consecutive_absences: streak,
                last_absent_date: sorted[0]?.date ?? dateIso,
              });
            }
          }
        });
        return alerts;
      })(),
      (async () => {
        const { data } = await supabase
          .from('staff_role_assignments')
          .select('*')
          .eq('tenant_id', params.schoolId)
          .eq('staff_id', params.teacherId);
        return ((data ?? []) as StaffRoleAssignment[]).filter(
          (d) =>
            (!d.end_date || d.end_date >= dateIso) &&
            (d.duty_date === dateIso || d.role === 'CLASS_TEACHER' || d.role === 'HOD' || d.role === 'DUTY_TEACHER')
        );
      })(),
      (async () => {
        const [annRes, readsRes] = await Promise.all([
          supabase
            .from('portal_announcements')
            .select('*')
            .eq('tenant_id', params.schoolId)
            .order('created_at', { ascending: false })
            .limit(25),
          supabase
            .from('notice_reads')
            .select('announcement_id')
            .eq('tenant_id', params.schoolId)
            .eq('user_id', params.teacherId),
        ]);
        const readSet = new Set(
          ((readsRes.data ?? []) as Array<{ announcement_id: string }>).map((r) => r.announcement_id)
        );
        const classSet = new Set(params.rosters.map((r) => r.classroom_id));
        const visible = ((annRes.data ?? []) as PortalAnnouncement[]).filter(
          (a) =>
            a.target_audience === 'ALL' ||
            a.target_audience === 'TEACHERS' ||
            (a.target_audience === 'CLASSROOM' && a.classroom_id && classSet.has(a.classroom_id))
        );
        return {
          recent: visible.slice(0, 5),
          unreadCount: visible.filter((a) => !readSet.has(a.id)).length,
        };
      })(),
    ]);

  if (timetableResult.status === 'rejected') {
    widgetErrors.timetable = 'Unable to load timetable and cover lessons.';
  }
  if (tasksResult.status === 'rejected') {
    widgetErrors.tasks = 'Unable to load due tasks.';
  }
  if (alertsResult.status === 'rejected') {
    widgetErrors.alerts = 'Unable to load consecutive absence alerts.';
  }
  if (dutiesResult.status === 'rejected') {
    widgetErrors.duties = 'Unable to load duty roster.';
  }
  if (noticesResult.status === 'rejected') {
    widgetErrors.notices = 'Unable to load recent notices.';
  }

  const tt =
    timetableResult.status === 'fulfilled'
      ? timetableResult.value
      : { nextLesson: null, todayLessons: [], coverToday: [] };
  const tasks = tasksResult.status === 'fulfilled' ? [...tasksResult.value] : [];
  tt.coverToday.forEach((c) => {
    tasks.unshift({
      id: `cover-${c.id}`,
      type: 'COVER',
      title: `Cover Lesson: ${c.subject_name} (${c.classroom_name})`,
      subtitle: `${c.period_name} (${c.start_time}–${c.end_time}) covering ${c.original_teacher_name}`,
      href: '/teacher/timetable',
      priority: 'HIGH',
    });
  });

  return {
    date: dateIso,
    nextLesson: tt.nextLesson,
    todayLessons: tt.todayLessons,
    coverToday: tt.coverToday,
    tasks,
    alerts: alertsResult.status === 'fulfilled' ? alertsResult.value : [],
    duties: dutiesResult.status === 'fulfilled' ? dutiesResult.value : [],
    recentNotices: noticesResult.status === 'fulfilled' ? noticesResult.value.recent : [],
    unreadNoticesCount: noticesResult.status === 'fulfilled' ? noticesResult.value.unreadCount : 0,
    widgetErrors,
  };
}

// -----------------------------------------------------------------------------
// Scoped Student Detail & Consolidated Results
// -----------------------------------------------------------------------------

export async function getScopedStudentDetail(params: {
  schoolId: string;
  studentId: string;
  rosters: TeacherClassRoster[];
}) {
  const inRoster = params.rosters.find((r) =>
    r.students.some((s) => s.student_id === params.studentId)
  );
  if (!inRoster) {
    fail('NOT_FOUND: Student is not in your assigned classes.');
  }
  const student = inRoster.students.find((s) => s.student_id === params.studentId)!;

  const [attRes, scoresRes, assessRes, subjRes, behaviorRes, remarksRes] = await Promise.all([
    supabase
      .from('student_attendance')
      .select('*')
      .eq('tenant_id', params.schoolId)
      .eq('student_id', params.studentId)
      .order('attendance_date', { ascending: false })
      .limit(30),
    supabase
      .from('assessment_scores')
      .select('*')
      .eq('tenant_id', params.schoolId)
      .eq('student_id', params.studentId),
    supabase
      .from('assessments')
      .select('id, title, type, subject_id, max_score, due_date')
      .eq('tenant_id', params.schoolId)
      .eq('classroom_id', inRoster.classroom_id),
    supabase.from('subjects').select('id, name').eq('tenant_id', params.schoolId),
    supabase
      .from('student_behavior_notes')
      .select('*')
      .eq('tenant_id', params.schoolId)
      .eq('student_id', params.studentId)
      .order('incident_date', { ascending: false })
      .limit(20),
    supabase
      .from('report_remarks')
      .select('*')
      .eq('tenant_id', params.schoolId)
      .eq('student_id', params.studentId),
  ]);

  const subjectMap = new Map(
    ((subjRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name])
  );
  const scoreMap = new Map(
    ((scoresRes.data ?? []) as AssessmentScore[]).map((s) => [s.assessment_id, s])
  );

  // If class teacher: show all classroom subjects; if subject teacher: restrict to subjects taught in that stream
  const allowedSubjectIds = inRoster.is_class_teacher
    ? null
    : new Set(inRoster.subjects.map((s) => s.subject_id));

  const marks = ((assessRes.data ?? []) as Array<{
    id: string;
    title: string;
    type: AssessmentType;
    subject_id: string;
    max_score: number;
    due_date: string | null;
  }>)
    .filter((a) => !allowedSubjectIds || allowedSubjectIds.has(a.subject_id))
    .map((a) => {
      const sc = scoreMap.get(a.id);
      return {
        assessment_id: a.id,
        title: a.title,
        type: a.type,
        subject_name: subjectMap.get(a.subject_id) ?? 'Subject',
        max_score: Number(a.max_score),
        score: sc?.score ?? null,
        status: sc?.status ?? 'SCORED',
        grade_symbol: sc?.grade_symbol ?? null,
        due_date: a.due_date,
      };
    });

  const attRows = (attRes.data ?? []) as StudentAttendanceRecord[];
  return {
    classroom: inRoster,
    student: {
      ...student,
      masked_guardian_phone:
        student.masked_guardian_phone ??
        (student.primary_guardian_phone
          ? `${student.primary_guardian_phone.slice(0, 4)}***${student.primary_guardian_phone.slice(-3)}`
          : null),
    },
    attendanceSummary: {
      total: attRows.length,
      present: attRows.filter((r) => r.status === 'PRESENT').length,
      late: attRows.filter((r) => r.status === 'LATE').length,
      absent: attRows.filter((r) => r.status === 'ABSENT').length,
      excused: attRows.filter((r) => r.status === 'EXCUSED').length,
    },
    attendanceRecords: attRows,
    marks,
    behaviorNotes: (behaviorRes.data ?? []) as Array<{
      id: string;
      category: string;
      title: string;
      notes: string;
      incident_date: string;
      recorded_by_name: string | null;
    }>,
    remarks: (remarksRes.data ?? []) as ReportRemark[],
  };
}

export async function getClassConsolidatedResults(params: {
  schoolId: string;
  classroomId: string;
  students: TeacherClassRoster['students'];
}) {
  const [assessRes, scoresRes, subjectsRes] = await Promise.all([
    supabase
      .from('assessments')
      .select('id, title, subject_id, max_score, weight_percent, type')
      .eq('tenant_id', params.schoolId)
      .eq('classroom_id', params.classroomId),
    supabase.from('assessment_scores').select('*').eq('tenant_id', params.schoolId),
    supabase.from('subjects').select('id, name, code').eq('tenant_id', params.schoolId),
  ]);

  const subjectMap = new Map(
    ((subjectsRes.data ?? []) as Array<{ id: string; name: string; code: string }>).map((s) => [s.id, s])
  );
  const assessments = (assessRes.data ?? []) as Array<{
    id: string;
    title: string;
    subject_id: string;
    max_score: number;
    weight_percent: number;
  }>;
  const assessIds = new Set(assessments.map((a) => a.id));
  const scores = ((scoresRes.data ?? []) as AssessmentScore[]).filter((s) =>
    assessIds.has(s.assessment_id)
  );

  const subjectIds = Array.from(new Set(assessments.map((a) => a.subject_id)));
  const subjectColumns = subjectIds.map((id) => ({
    subject_id: id,
    subject_name: subjectMap.get(id)?.name ?? 'Subject',
    subject_code: subjectMap.get(id)?.code ?? '',
  }));

  const rows = params.students.map((st) => {
    const bySubject: Record<string, number | null> = {};
    const averages: number[] = [];
    for (const col of subjectColumns) {
      const subjAss = assessments.filter((a) => a.subject_id === col.subject_id);
      const percents = subjAss
        .map((a) => {
          const sc = scores.find((s) => s.assessment_id === a.id && s.student_id === st.student_id);
          if (!sc || sc.score === null || sc.status === 'ABSENT' || sc.status === 'EXCUSED') {
            return null;
          }
          return (Number(sc.score) / Number(a.max_score || 100)) * 100;
        })
        .filter((p): p is number => p !== null);
      if (percents.length > 0) {
        const avg = Math.round((percents.reduce((a, b) => a + b, 0) / percents.length) * 10) / 10;
        bySubject[col.subject_id] = avg;
        averages.push(avg);
      } else {
        bySubject[col.subject_id] = null;
      }
    }
    const overall =
      averages.length > 0
        ? Math.round((averages.reduce((a, b) => a + b, 0) / averages.length) * 10) / 10
        : null;
    return {
      student_id: st.student_id,
      admission_number: st.admission_number,
      student_name: `${st.first_name} ${st.last_name}`.trim(),
      bySubject,
      overallPercent: overall,
    };
  });

  return { subjectColumns, rows };
}

// -----------------------------------------------------------------------------
// Attendance Sessions, Prefill & Corrections
// -----------------------------------------------------------------------------

export async function openAttendanceSession(params: {
  schoolId: string;
  branchId: string | null;
  classroomId: string;
  date: string;
  type: AttendanceSessionType;
  timetableEntryId?: string | null;
  openedBy: string;
  students: TeacherClassRoster['students'];
}): Promise<{
  session: AttendanceSession;
  records: Array<{
    student_id: string;
    status: AttendanceStatus;
    arrival_time: string | null;
    prefill_source: string | null;
    remarks: string;
  }>;
}> {
  const { schoolId, branchId, classroomId, date, type, timetableEntryId = null, openedBy, students } = params;

  let query = supabase
    .from('attendance_sessions')
    .select('*')
    .eq('tenant_id', schoolId)
    .eq('classroom_id', classroomId)
    .eq('session_date', date)
    .eq('type', type);
  if (timetableEntryId) query = query.eq('timetable_entry_id', timetableEntryId);

  const { data: existingList } = await query;
  const existingSession = ((existingList ?? []) as AttendanceSession[]).find((s) =>
    timetableEntryId ? s.timetable_entry_id === timetableEntryId : !s.timetable_entry_id
  );

  const nowIso = new Date().toISOString();
  let session: AttendanceSession;

  if (existingSession) {
    session = existingSession;
  } else {
    const newSessionPayload = {
      tenant_id: schoolId,
      branch_id: branchId,
      classroom_id: classroomId,
      session_date: date,
      type,
      timetable_entry_id: timetableEntryId,
      status: 'OPEN' as const,
      version: 1,
      opened_by: openedBy,
      submitted_by: null,
      submitted_at: null,
      locked_at: null,
      edited_after_submit: false,
      created_at: nowIso,
      updated_at: nowIso,
    };
    const { data: inserted, error } = await supabase
      .from('attendance_sessions')
      .insert(newSessionPayload)
      .select()
      .single();
    if (error) fail(error.message);
    session = inserted as AttendanceSession;
  }

  // Load existing attendance marks + passouts (exeat) + activity events for prefill
  const [attRes, passoutRes, actPartRes, actEventsRes] = await Promise.all([
    supabase
      .from('student_attendance')
      .select('*')
      .eq('tenant_id', schoolId)
      .eq('classroom_id', classroomId)
      .eq('attendance_date', date),
    supabase
      .from('visitor_student_passouts')
      .select('student_id, reason, status, expected_return_at')
      .eq('tenant_id', schoolId)
      .in('status', ['APPROVED', 'CHECKED_OUT']),
    supabase
      .from('activity_event_participants')
      .select('event_id, student_id, status')
      .eq('tenant_id', schoolId),
    supabase
      .from('activity_events')
      .select('id, title, event_date')
      .eq('tenant_id', schoolId)
      .eq('event_date', date),
  ]);

  const existingRecords = (attRes.data ?? []) as StudentAttendanceRecord[];
  const passoutByStudent = new Map(
    ((passoutRes.data ?? []) as Array<{ student_id: string; reason: string; status: string }>).map(
      (p) => [p.student_id, p]
    )
  );
  const todayEventMap = new Map(
    ((actEventsRes.data ?? []) as Array<{ id: string; title: string }>).map((ev) => [ev.id, ev.title])
  );
  const activityByStudent = new Map<string, string>();
  ((actPartRes.data ?? []) as Array<{ event_id: string; student_id: string; status: string }>).forEach(
    (part) => {
      const title = todayEventMap.get(part.event_id);
      if (title && part.status !== 'WITHDRAWN') {
        activityByStudent.set(part.student_id, title);
      }
    }
  );

  const records = students.map((st) => {
    const existing = existingRecords.find(
      (r) => r.student_id === st.student_id && (!r.session_id || r.session_id === session.id)
    );
    if (existing) {
      return {
        student_id: st.student_id,
        status: existing.status,
        arrival_time: existing.arrival_time ?? null,
        prefill_source: existing.prefill_source ?? null,
        remarks: existing.remarks ?? '',
      };
    }
    const passout = passoutByStudent.get(st.student_id);
    if (passout) {
      return {
        student_id: st.student_id,
        status: 'EXCUSED' as AttendanceStatus,
        arrival_time: null,
        prefill_source: `On exeat (${passout.reason})`,
        remarks: `Exeat: ${passout.reason}`,
      };
    }
    const activity = activityByStudent.get(st.student_id);
    if (activity) {
      return {
        student_id: st.student_id,
        status: 'EXCUSED' as AttendanceStatus,
        arrival_time: null,
        prefill_source: `School activity: ${activity}`,
        remarks: `Co-curricular event: ${activity}`,
      };
    }
    if (String(st.status) === 'SUSPENDED') {
      return {
        student_id: st.student_id,
        status: 'SUSPENDED' as AttendanceStatus,
        arrival_time: null,
        prefill_source: 'Student suspended',
        remarks: 'Suspension record active',
      };
    }
    return {
      student_id: st.student_id,
      status: 'PRESENT' as AttendanceStatus,
      arrival_time: null,
      prefill_source: null,
      remarks: '',
    };
  });

  return { session, records };
}

export async function saveAttendanceSessionRecords(params: {
  schoolId: string;
  branchId: string | null;
  session: AttendanceSession;
  recordedBy: string;
  entries: Array<{
    student_id: string;
    status: AttendanceStatus;
    arrival_time?: string | null;
    prefill_source?: string | null;
    remarks?: string | null;
  }>;
}): Promise<AttendanceSession> {
  if (params.session.status === 'LOCKED') {
    fail('Session is locked. Please submit an attendance correction request.');
  }
  const nowIso = new Date().toISOString();
  const payload = params.entries.map((entry) => ({
    tenant_id: params.schoolId,
    branch_id: params.branchId,
    academic_term_id: null,
    classroom_id: params.session.classroom_id,
    session_id: params.session.id,
    student_id: entry.student_id,
    attendance_date: params.session.session_date,
    status: entry.status,
    arrival_time: entry.status === 'LATE' ? entry.arrival_time || '08:15' : null,
    prefill_source: entry.prefill_source ?? null,
    remarks: entry.remarks?.trim() || null,
    recorded_by: params.recordedBy,
    updated_at: nowIso,
  }));

  const { error } = await supabase
    .from('student_attendance')
    .upsert(payload, { onConflict: 'tenant_id,classroom_id,student_id,attendance_date' });
  if (error) fail(error.message);

  const editedAfterSubmit = params.session.status === 'SUBMITTED';
  const nextVersion = params.session.version + 1;
  const { data: updatedSession, error: sessErr } = await supabase
    .from('attendance_sessions')
    .update({
      version: nextVersion,
      edited_after_submit: params.session.edited_after_submit || editedAfterSubmit,
      updated_at: nowIso,
    })
    .eq('id', params.session.id)
    .select()
    .single();
  if (sessErr) fail(sessErr.message);

  await writeAuditLog({
    schoolId: params.schoolId,
    branchId: params.branchId,
    actorId: params.recordedBy,
    action: 'ATTENDANCE_SAVED',
    entityType: 'attendance_session',
    entityId: params.session.id,
    newValues: { count: payload.length, edited_after_submit: editedAfterSubmit },
  });

  return updatedSession as AttendanceSession;
}

export async function submitAttendanceSession(params: {
  schoolId: string;
  sessionId: string;
  submittedBy: string;
}): Promise<AttendanceSession> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('attendance_sessions')
    .update({
      status: 'SUBMITTED',
      submitted_by: params.submittedBy,
      submitted_at: nowIso,
      updated_at: nowIso,
    })
    .eq('tenant_id', params.schoolId)
    .eq('id', params.sessionId)
    .select()
    .single();
  if (error) fail(error.message);
  await writeAuditLog({
    schoolId: params.schoolId,
    actorId: params.submittedBy,
    action: 'ATTENDANCE_SUBMITTED',
    entityType: 'attendance_session',
    entityId: params.sessionId,
  });
  return data as AttendanceSession;
}

export async function lockAttendanceSession(params: {
  schoolId: string;
  sessionId: string;
  actorId: string;
}): Promise<AttendanceSession> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('attendance_sessions')
    .update({
      status: 'LOCKED',
      locked_at: nowIso,
      updated_at: nowIso,
    })
    .eq('tenant_id', params.schoolId)
    .eq('id', params.sessionId)
    .select()
    .single();
  if (error) fail(error.message);
  return data as AttendanceSession;
}

export async function requestAttendanceCorrection(params: {
  schoolId: string;
  sessionId: string;
  requestedBy: string;
  reason: string;
  changes: AttendanceCorrectionItem[];
}): Promise<AttendanceCorrectionRequest> {
  if (!params.reason.trim()) fail('Please enter a justification for the correction request.');
  if (params.changes.length === 0) fail('Select at least one student mark change.');
  const { data, error } = await supabase
    .from('attendance_correction_requests')
    .insert({
      tenant_id: params.schoolId,
      session_id: params.sessionId,
      requested_by: params.requestedBy,
      reason: params.reason.trim(),
      changes: params.changes,
      status: 'PENDING',
    })
    .select()
    .single();
  if (error) fail(error.message);
  await writeAuditLog({
    schoolId: params.schoolId,
    actorId: params.requestedBy,
    action: 'ATTENDANCE_CORRECTION_REQUESTED',
    entityType: 'attendance_correction_request',
    entityId: (data as AttendanceCorrectionRequest).id,
  });
  return data as AttendanceCorrectionRequest;
}

export async function listAttendanceCorrections(params: {
  schoolId: string;
  classroomId?: string;
}): Promise<AttendanceCorrectionRequest[]> {
  const [reqsRes, sessionsRes, classroomsRes, profilesRes] = await Promise.all([
    supabase
      .from('attendance_correction_requests')
      .select('*')
      .eq('tenant_id', params.schoolId)
      .order('created_at', { ascending: false }),
    supabase
      .from('attendance_sessions')
      .select('id, classroom_id, session_date')
      .eq('tenant_id', params.schoolId),
    supabase.from('classrooms').select('id, name').eq('tenant_id', params.schoolId),
    supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', params.schoolId),
  ]);

  const sessionMap = new Map(
    ((sessionsRes.data ?? []) as Array<{ id: string; classroom_id: string; session_date: string }>).map(
      (s) => [s.id, s]
    )
  );
  const classMap = new Map(
    ((classroomsRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
  );
  const profileMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]
    )
  );

  return ((reqsRes.data ?? []) as AttendanceCorrectionRequest[])
    .map((r) => {
      const sess = sessionMap.get(r.session_id);
      return {
        ...r,
        classroom_id: sess?.classroom_id,
        classroom_name: sess ? classMap.get(sess.classroom_id) ?? 'Class' : 'Class',
        session_date: sess?.session_date,
        requested_by_name: profileMap.get(r.requested_by) ?? 'Teacher',
      };
    })
    .filter((r) => !params.classroomId || r.classroom_id === params.classroomId);
}

export async function reviewAttendanceCorrection(params: {
  schoolId: string;
  requestId: string;
  reviewerId: string;
  decision: 'APPROVED' | 'REJECTED';
  reviewNote?: string;
}): Promise<AttendanceCorrectionRequest> {
  const { data: existing, error: getErr } = await supabase
    .from('attendance_correction_requests')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .eq('id', params.requestId)
    .single();
  if (getErr || !existing) fail('Correction request not found.');
  const reqRow = existing as AttendanceCorrectionRequest;
  if (reqRow.requested_by === params.reviewerId) {
    fail('SOD_VIOLATION: You cannot approve or reject your own attendance correction request.');
  }
  if (reqRow.status !== 'PENDING') {
    fail('Correction request has already been reviewed.');
  }

  const nowIso = new Date().toISOString();
  if (params.decision === 'APPROVED') {
    const { data: session } = await supabase
      .from('attendance_sessions')
      .select('*')
      .eq('id', reqRow.session_id)
      .single();
    if (session) {
      const sess = session as AttendanceSession;
      for (const ch of reqRow.changes) {
        await supabase
          .from('student_attendance')
          .upsert(
            {
              tenant_id: params.schoolId,
              branch_id: sess.branch_id,
              classroom_id: sess.classroom_id,
              session_id: sess.id,
              student_id: ch.student_id,
              attendance_date: sess.session_date,
              status: ch.to_status,
              arrival_time: ch.to_status === 'LATE' ? ch.arrival_time || '08:15' : null,
              remarks: ch.remarks ?? null,
              recorded_by: params.reviewerId,
              updated_at: nowIso,
            },
            { onConflict: 'tenant_id,classroom_id,student_id,attendance_date' }
          );
      }
      await supabase
        .from('attendance_sessions')
        .update({ edited_after_submit: true, updated_at: nowIso })
        .eq('id', sess.id);
    }
  }

  const { data: updated, error: updErr } = await supabase
    .from('attendance_correction_requests')
    .update({
      status: params.decision,
      reviewed_by: params.reviewerId,
      reviewed_at: nowIso,
      review_note: params.reviewNote?.trim() || null,
    })
    .eq('id', params.requestId)
    .select()
    .single();
  if (updErr) fail(updErr.message);

  await writeAuditLog({
    schoolId: params.schoolId,
    actorId: params.reviewerId,
    action:
      params.decision === 'APPROVED'
        ? 'ATTENDANCE_CORRECTION_APPROVED'
        : 'ATTENDANCE_CORRECTION_REJECTED',
    entityType: 'attendance_correction_request',
    entityId: params.requestId,
  });

  return updated as AttendanceCorrectionRequest;
}

// -----------------------------------------------------------------------------
// Enterprise Gradebook: CBC Rubrics, Assessment Lifecycle, Versioned Upsert RPC,
// Excel/CSV Preview+Commit, Class Analysis, Score History & Mark Change Requests (SoD)
// -----------------------------------------------------------------------------

export async function listRubricScales(schoolId: string): Promise<RubricScale[]> {
  const [scalesRes, levelsRes] = await Promise.all([
    supabase.from('rubric_scales').select('*').eq('tenant_id', schoolId).order('name'),
    supabase.from('rubric_levels').select('*').eq('tenant_id', schoolId).order('sort_order'),
  ]);
  const levels = (levelsRes.data ?? []) as RubricLevel[];
  return ((scalesRes.data ?? []) as Array<{ id: string; tenant_id: string; name: string; created_at: string }>).map(
    (sc) => ({
      ...sc,
      levels: levels.filter((lv) => lv.scale_id === sc.id).sort((a, b) => a.sort_order - b.sort_order),
    })
  );
}

export async function createEnterpriseAssessment(params: {
  schoolId: string;
  branchId: string | null;
  classroomId: string;
  subjectId: string;
  title: string;
  type: AssessmentType;
  mode: 'NUMERIC' | 'RUBRIC';
  rubricScaleId?: string | null;
  maxScore: number;
  weightPercent: number;
  dueDate?: string | null;
  createdBy: string;
}): Promise<Assessment> {
  if (!params.title.trim()) fail('Assessment title is required.');
  if (params.mode === 'NUMERIC' && params.maxScore <= 0) {
    fail('Maximum score must be greater than zero.');
  }
  if (params.mode === 'RUBRIC' && !params.rubricScaleId) {
    fail('Select a CBC rubric scale for rubric-mode assessments.');
  }
  const nowIso = new Date().toISOString();
  const row = {
    tenant_id: params.schoolId,
    branch_id: params.branchId,
    academic_term_id: null,
    classroom_id: params.classroomId,
    subject_id: params.subjectId,
    title: params.title.trim(),
    type: params.type,
    mode: params.mode,
    rubric_scale_id: params.mode === 'RUBRIC' ? params.rubricScaleId : null,
    status: 'OPEN',
    version: 1,
    max_score: params.mode === 'RUBRIC' ? 4 : params.maxScore,
    weight_percent: params.weightPercent,
    due_date: params.dueDate || null,
    published: true,
    created_by: params.createdBy,
    created_at: nowIso,
    updated_at: nowIso,
  };
  const { data, error } = await supabase.from('assessments').insert(row).select().single();
  if (error) fail(error.message);
  return data as Assessment;
}

export async function cloneAssessment(params: {
  schoolId: string;
  sourceAssessment: Assessment;
  targetClassroomId?: string;
  newTitle?: string;
  createdBy: string;
}): Promise<Assessment> {
  const nowIso = new Date().toISOString();
  const payload = {
    tenant_id: params.schoolId,
    branch_id: params.sourceAssessment.branch_id,
    academic_term_id: params.sourceAssessment.academic_term_id,
    classroom_id: params.targetClassroomId ?? params.sourceAssessment.classroom_id,
    subject_id: params.sourceAssessment.subject_id,
    title: (params.newTitle ?? `${params.sourceAssessment.title} (Copy)`).trim(),
    type: params.sourceAssessment.type,
    mode: params.sourceAssessment.mode ?? 'NUMERIC',
    rubric_scale_id: params.sourceAssessment.rubric_scale_id ?? null,
    status: 'DRAFT',
    version: 1,
    max_score: params.sourceAssessment.max_score,
    weight_percent: params.sourceAssessment.weight_percent,
    due_date: params.sourceAssessment.due_date,
    published: true,
    created_by: params.createdBy,
    created_at: nowIso,
    updated_at: nowIso,
  };
  const { data, error } = await supabase.from('assessments').insert(payload).select().single();
  if (error) fail(error.message);
  return data as Assessment;
}

export async function updateAssessmentWorkflowStatus(params: {
  schoolId: string;
  assessmentId: string;
  actorId: string;
  status: 'SUBMITTED' | 'LOCKED' | 'OPEN';
}): Promise<Assessment> {
  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: params.status,
    updated_at: nowIso,
  };
  if (params.status === 'SUBMITTED') patch.submitted_at = nowIso;
  if (params.status === 'LOCKED') patch.locked_at = nowIso;

  const { data, error } = await supabase
    .from('assessments')
    .update(patch)
    .eq('tenant_id', params.schoolId)
    .eq('id', params.assessmentId)
    .select()
    .single();
  if (error) fail(error.message);

  await writeAuditLog({
    schoolId: params.schoolId,
    actorId: params.actorId,
    action: `ASSESSMENT_${params.status}`,
    entityType: 'assessment',
    entityId: params.assessmentId,
  });

  return data as Assessment;
}

export async function upsertAssessmentScores(params: {
  schoolId: string;
  assessmentId: string;
  rows: ScoreRowInput[];
  via?: 'GRID' | 'IMPORT' | 'CHANGE_REQUEST';
  reason?: string;
  changeRequestId?: string;
}): Promise<ScoreRowResult[]> {
  const { data, error } = await supabase.rpc('upsert_assessment_scores', {
    p_tenant_id: params.schoolId,
    p_assessment_id: params.assessmentId,
    p_rows: params.rows,
    p_via: params.via ?? 'GRID',
    p_reason: params.reason ?? null,
    p_change_request_id: params.changeRequestId ?? null,
  });

  if (error) fail(error.message);
  const payload = data as { results?: ScoreRowResult[] } | null;
  return payload?.results ?? [];
}

export async function listScoreHistory(params: {
  schoolId: string;
  assessmentId: string;
}): Promise<AssessmentScoreHistoryItem[]> {
  const [histRes, studentsRes, profilesRes] = await Promise.all([
    supabase
      .from('assessment_score_history')
      .select('*')
      .eq('tenant_id', params.schoolId)
      .eq('assessment_id', params.assessmentId)
      .order('changed_at', { ascending: false })
      .limit(200),
    supabase.from('students').select('id, first_name, last_name').eq('tenant_id', params.schoolId),
    supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', params.schoolId),
  ]);

  const studentMap = new Map(
    ((studentsRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (s) => [s.id, `${s.first_name} ${s.last_name}`.trim()]
    )
  );
  const profileMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]
    )
  );

  return ((histRes.data ?? []) as AssessmentScoreHistoryItem[]).map((h) => ({
    ...h,
    student_name: studentMap.get(h.student_id) ?? 'Student',
    changed_by_name: h.changed_by ? profileMap.get(h.changed_by) ?? 'Staff' : 'System',
  }));
}

export async function createMarkChangeRequest(params: {
  schoolId: string;
  assessmentId: string;
  requestedBy: string;
  reason: string;
  changes: MarkChangeItem[];
}): Promise<MarkChangeRequest> {
  if (!params.reason.trim()) fail('Provide a clear justification for modifying locked marks.');
  if (params.changes.length === 0) fail('Specify at least one mark adjustment.');

  const { data, error } = await supabase
    .from('mark_change_requests')
    .insert({
      tenant_id: params.schoolId,
      assessment_id: params.assessmentId,
      requested_by: params.requestedBy,
      reason: params.reason.trim(),
      changes: params.changes,
      status: 'PENDING',
    })
    .select()
    .single();
  if (error) fail(error.message);

  await writeAuditLog({
    schoolId: params.schoolId,
    actorId: params.requestedBy,
    action: 'MARK_CHANGE_REQUESTED',
    entityType: 'mark_change_request',
    entityId: (data as MarkChangeRequest).id,
    newValues: { assessment_id: params.assessmentId, count: params.changes.length },
  });

  return data as MarkChangeRequest;
}

export async function listMarkChangeRequests(params: {
  schoolId: string;
  assessmentId?: string;
}): Promise<MarkChangeRequest[]> {
  let q = supabase
    .from('mark_change_requests')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .order('created_at', { ascending: false });
  if (params.assessmentId) q = q.eq('assessment_id', params.assessmentId);

  const [reqsRes, assessRes, profilesRes] = await Promise.all([
    q,
    supabase.from('assessments').select('id, title').eq('tenant_id', params.schoolId),
    supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', params.schoolId),
  ]);

  const assessMap = new Map(
    ((assessRes.data ?? []) as Array<{ id: string; title: string }>).map((a) => [a.id, a.title])
  );
  const profileMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]
    )
  );

  return ((reqsRes.data ?? []) as MarkChangeRequest[]).map((r) => ({
    ...r,
    assessment_title: assessMap.get(r.assessment_id) ?? 'Assessment',
    requested_by_name: profileMap.get(r.requested_by) ?? 'Teacher',
    reviewed_by_name: r.reviewed_by ? profileMap.get(r.reviewed_by) ?? 'Reviewer' : null,
  }));
}

export async function reviewMarkChangeRequest(params: {
  schoolId: string;
  requestId: string;
  decision: 'APPROVED' | 'REJECTED';
  reviewNote?: string;
}): Promise<MarkChangeRequest> {
  const { data, error } = await supabase.rpc('review_mark_change_request', {
    p_tenant_id: params.schoolId,
    p_request_id: params.requestId,
    p_decision: params.decision,
    p_review_note: params.reviewNote?.trim() || null,
  });
  if (error) fail(error.message);
  return data as MarkChangeRequest;
}

export function computeAssessmentAnalysis(params: {
  assessment: Assessment;
  students: TeacherClassRoster['students'];
  scores: AssessmentScore[];
  rubricLevels?: RubricLevel[];
}): AssessmentAnalysis {
  const scoreMap = new Map(params.scores.map((s) => [s.student_id, s]));
  const scoredRows: Array<{ student_id: string; student_name: string; admission_number: string; score: number }> = [];
  const missingStudents: AssessmentAnalysis['missing_students'] = [];
  let absentCount = 0;
  let excusedCount = 0;
  let notSatCount = 0;

  for (const st of params.students) {
    const name = `${st.first_name} ${st.last_name}`.trim();
    const sc = scoreMap.get(st.student_id);
    if (!sc) {
      missingStudents.push({ student_id: st.student_id, student_name: name, admission_number: st.admission_number });
      continue;
    }
    const status = sc.status ?? 'SCORED';
    if (status === 'ABSENT') {
      absentCount += 1;
      continue;
    }
    if (status === 'EXCUSED') {
      excusedCount += 1;
      continue;
    }
    if (status === 'NOT_SAT') {
      notSatCount += 1;
      continue;
    }
    if (sc.score !== null && sc.score !== undefined) {
      scoredRows.push({
        student_id: st.student_id,
        student_name: name,
        admission_number: st.admission_number,
        score: Number(sc.score),
      });
    } else if (sc.rubric_level_id && params.rubricLevels) {
      const lv = params.rubricLevels.find((l) => l.id === sc.rubric_level_id);
      if (lv) {
        scoredRows.push({
          student_id: st.student_id,
          student_name: name,
          admission_number: st.admission_number,
          score: lv.points,
        });
      } else {
        missingStudents.push({ student_id: st.student_id, student_name: name, admission_number: st.admission_number });
      }
    } else {
      missingStudents.push({ student_id: st.student_id, student_name: name, admission_number: st.admission_number });
    }
  }

  const values = scoredRows.map((r) => r.score).sort((a, b) => a - b);
  const count = values.length;
  const mean = count > 0 ? Math.round((values.reduce((a, b) => a + b, 0) / count) * 100) / 100 : null;
  const median =
    count === 0
      ? null
      : count % 2 === 1
        ? values[(count - 1) / 2]
        : Math.round(((values[count / 2 - 1] + values[count / 2]) / 2) * 100) / 100;
  const min = count > 0 ? values[0] : null;
  const max = count > 0 ? values[count - 1] : null;
  const stdDev =
    count > 0 && mean !== null
      ? Math.round(
          Math.sqrt(values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count) * 100
        ) / 100
      : null;

  const maxScore = Number(params.assessment.max_score || 100);
  const passThreshold = maxScore * 0.5;
  const passCount = scoredRows.filter((r) => r.score >= passThreshold).length;
  const passRatePercent = count > 0 ? Math.round((passCount / count) * 100) : null;

  const bucketCounts = new Map<string, number>([
    ['80-100%', 0],
    ['65-79%', 0],
    ['50-64%', 0],
    ['Below 50%', 0],
  ]);
  scoredRows.forEach((r) => {
    const pct = maxScore > 0 ? (r.score / maxScore) * 100 : 0;
    const label = pct >= 80 ? '80-100%' : pct >= 65 ? '65-79%' : pct >= 50 ? '50-64%' : 'Below 50%';
    bucketCounts.set(label, (bucketCounts.get(label) ?? 0) + 1);
  });

  const sortedDesc = [...scoredRows].sort((a, b) => b.score - a.score);
  const sortedAsc = [...scoredRows].sort((a, b) => a.score - b.score);

  return {
    assessment_id: params.assessment.id,
    enrolled_count: params.students.length,
    scored_count: count,
    missing_count: missingStudents.length,
    absent_count: absentCount,
    excused_count: excusedCount,
    not_sat_count: notSatCount,
    mean,
    median,
    min,
    max,
    std_dev: stdDev,
    pass_rate_percent: passRatePercent,
    grade_buckets: Array.from(bucketCounts.entries()).map(([label, bCount]) => ({
      label,
      count: bCount,
    })),
    top_students: sortedDesc.slice(0, 5),
    bottom_students: sortedAsc.slice(0, 5),
    missing_students: missingStudents,
  };
}

export function previewAssessmentImportGrid(params: {
  assessment: Assessment;
  students: TeacherClassRoster['students'];
  existingScores: AssessmentScore[];
  grid: string[][];
  rubricLevels?: RubricLevel[];
}): ImportPreviewResult {
  if (params.grid.length === 0) {
    return { assessment_id: params.assessment.id, valid_count: 0, error_count: 0, conflict_count: 0, rows: [] };
  }

  const firstRow = params.grid[0].map((c) => c.toLowerCase());
  const hasHeader = firstRow.some(
    (c) => c.includes('admission') || c.includes('adm') || c.includes('score') || c.includes('mark') || c.includes('student')
  );
  const admCol = hasHeader
    ? Math.max(0, firstRow.findIndex((c) => c.includes('admission') || c.includes('adm')))
    : 0;
  const scoreCol = hasHeader
    ? (() => {
        const idx = firstRow.findIndex((c) => c.includes('score') || c.includes('mark') || c.includes('level'));
        return idx >= 0 ? idx : Math.min(2, firstRow.length - 1);
      })()
    : params.grid[0].length >= 3
      ? 2
      : 1;
  const commentCol = hasHeader
    ? firstRow.findIndex((c) => c.includes('comment') || c.includes('remark'))
    : params.grid[0].length >= 4
      ? 3
      : -1;

  const dataRows = hasHeader ? params.grid.slice(1) : params.grid;
  const studentByAdm = new Map(
    params.students.map((s) => [s.admission_number.trim().toLowerCase(), s])
  );
  const existingByStudent = new Map(params.existingScores.map((s) => [s.student_id, s]));
  const seenStudents = new Set<string>();
  const rows: ImportPreviewRow[] = [];

  dataRows.forEach((cols, index) => {
    const rowNumber = hasHeader ? index + 2 : index + 1;
    const identifier = (cols[admCol] ?? '').trim();
    const rawValue = (cols[scoreCol] ?? '').trim();
    const comment = commentCol >= 0 ? (cols[commentCol] ?? '').trim() || null : null;

    if (!identifier && !rawValue) return;
    const student = studentByAdm.get(identifier.toLowerCase());
    if (!student) {
      rows.push({
        row_number: rowNumber,
        identifier,
        student_id: null,
        student_name: null,
        raw_value: rawValue,
        parsed_score: null,
        parsed_status: null,
        parsed_rubric_level_id: null,
        comment,
        status: 'UNMATCHED',
        error_message: `Admission number "${identifier}" is not enrolled in this class.`,
      });
      return;
    }

    const studentName = `${student.first_name} ${student.last_name}`.trim();
    if (seenStudents.has(student.student_id)) {
      rows.push({
        row_number: rowNumber,
        identifier,
        student_id: student.student_id,
        student_name: studentName,
        raw_value: rawValue,
        parsed_score: null,
        parsed_status: null,
        parsed_rubric_level_id: null,
        comment,
        status: 'DUPLICATE',
        error_message: 'Duplicate row for the same learner in import file.',
      });
      return;
    }
    seenStudents.add(student.student_id);

    const upper = rawValue.toUpperCase();
    let parsedScore: number | null = null;
    let parsedStatus: AssessmentScoreStatus;
    let parsedRubricLevelId: string | null = null;

    if (upper === 'A' || upper === 'ABSENT') {
      parsedStatus = 'ABSENT';
    } else if (upper === 'E' || upper === 'EXCUSED') {
      parsedStatus = 'EXCUSED';
    } else if (upper === 'N' || upper === 'NOT_SAT') {
      parsedStatus = 'NOT_SAT';
    } else if ((params.assessment.mode ?? 'NUMERIC') === 'RUBRIC') {
      const level = (params.rubricLevels ?? []).find(
        (l) => l.code.toUpperCase() === upper || l.label.toUpperCase() === upper
      );
      if (!level) {
        rows.push({
          row_number: rowNumber,
          identifier,
          student_id: student.student_id,
          student_name: studentName,
          raw_value: rawValue,
          parsed_score: null,
          parsed_status: null,
          parsed_rubric_level_id: null,
          comment,
          status: 'ERROR',
          error_message: `Invalid rubric code "${rawValue}".`,
        });
        return;
      }
      parsedStatus = 'SCORED';
      parsedRubricLevelId = level.id;
    } else {
      const num = Number(rawValue);
      if (!rawValue || !Number.isFinite(num) || num < 0 || num > params.assessment.max_score) {
        rows.push({
          row_number: rowNumber,
          identifier,
          student_id: student.student_id,
          student_name: studentName,
          raw_value: rawValue,
          parsed_score: null,
          parsed_status: null,
          parsed_rubric_level_id: null,
          comment,
          status: 'ERROR',
          error_message: `Must be 0–${params.assessment.max_score} or A/E/N.`,
        });
        return;
      }
      parsedStatus = 'SCORED';
      parsedScore = Math.round(num * 100) / 100;
    }

    const existing = existingByStudent.get(student.student_id);
    const hasConflict = Boolean(
      existing &&
        ((existing.score !== null && existing.score !== parsedScore) ||
          (existing.status && existing.status !== parsedStatus))
    );

    rows.push({
      row_number: rowNumber,
      identifier,
      student_id: student.student_id,
      student_name: studentName,
      raw_value: rawValue,
      parsed_score: parsedScore,
      parsed_status: parsedStatus,
      parsed_rubric_level_id: parsedRubricLevelId,
      comment,
      status: hasConflict ? 'CONFLICT' : 'VALID',
      error_message: hasConflict ? `Overwrites existing score (${existing?.score ?? existing?.status})` : null,
    });
  });

  return {
    assessment_id: params.assessment.id,
    valid_count: rows.filter((r) => r.status === 'VALID').length,
    error_count: rows.filter((r) => r.status === 'ERROR' || r.status === 'DUPLICATE' || r.status === 'UNMATCHED').length,
    conflict_count: rows.filter((r) => r.status === 'CONFLICT').length,
    rows,
  };
}

// -----------------------------------------------------------------------------
// Report Remarks & Comment Snippet Bank
// -----------------------------------------------------------------------------

export function renderRemarkSnippet(
  template: string,
  studentFirstName: string,
  subjectName = 'classwork'
): string {
  return template
    .replace(/\{firstName\}/gi, studentFirstName)
    .replace(/\{subject\}/gi, subjectName);
}

export function suggestRemarkCategory(params: {
  averagePercent: number | null;
  attendanceRatePercent: number | null;
}): RemarkSnippetCategory {
  if (params.attendanceRatePercent !== null && params.attendanceRatePercent < 80) {
    return 'ATTENDANCE';
  }
  if (params.averagePercent === null) return 'GOOD';
  if (params.averagePercent >= 80) return 'EXCELLENT';
  if (params.averagePercent >= 65) return 'GOOD';
  if (params.averagePercent >= 50) return 'IMPROVING';
  return 'NEEDS_SUPPORT';
}

export async function listRemarkSnippets(schoolId: string, staffId: string): Promise<RemarkSnippet[]> {
  const { data } = await supabase
    .from('remark_snippets')
    .select('*')
    .eq('tenant_id', schoolId)
    .order('category');
  return ((data ?? []) as RemarkSnippet[]).filter(
    (s) => !s.owner_staff_id || s.owner_staff_id === staffId
  );
}

export async function createRemarkSnippet(params: {
  schoolId: string;
  staffId: string;
  category: RemarkSnippetCategory;
  body: string;
}): Promise<RemarkSnippet> {
  if (!params.body.trim()) fail('Snippet body is required.');
  const { data, error } = await supabase
    .from('remark_snippets')
    .insert({
      tenant_id: params.schoolId,
      owner_staff_id: params.staffId,
      category: params.category,
      body: params.body.trim(),
    })
    .select()
    .single();
  if (error) fail(error.message);
  return data as RemarkSnippet;
}

export async function listClassReportRemarks(params: {
  schoolId: string;
  classroomId: string;
  authorType?: RemarkAuthorType;
  subjectId?: string | null;
}): Promise<ReportRemark[]> {
  let q = supabase
    .from('report_remarks')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .eq('classroom_id', params.classroomId);
  if (params.authorType) q = q.eq('author_type', params.authorType);
  if (params.subjectId) q = q.eq('subject_id', params.subjectId);

  const [remarksRes, studentsRes] = await Promise.all([
    q,
    supabase.from('students').select('id, first_name, last_name, admission_number').eq('tenant_id', params.schoolId),
  ]);
  const studentMap = new Map(
    ((studentsRes.data ?? []) as Array<{
      id: string;
      first_name: string;
      last_name: string;
      admission_number: string;
    }>).map((s) => [s.id, s])
  );

  return ((remarksRes.data ?? []) as ReportRemark[]).map((r) => {
    const st = studentMap.get(r.student_id);
    return {
      ...r,
      student_name: st ? `${st.first_name} ${st.last_name}`.trim() : 'Student',
      admission_number: st?.admission_number ?? '',
    };
  });
}

export async function saveReportRemark(params: {
  schoolId: string;
  classroomId: string;
  studentId: string;
  authorType: RemarkAuthorType;
  subjectId?: string | null;
  authorStaffId: string;
  text: string;
}): Promise<ReportRemark> {
  const { data: existingList } = await supabase
    .from('report_remarks')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .eq('student_id', params.studentId)
    .eq('author_type', params.authorType);

  const existing = ((existingList ?? []) as ReportRemark[]).find((r) =>
    params.subjectId ? r.subject_id === params.subjectId : !r.subject_id
  );
  if (existing && existing.status === 'APPROVED') {
    fail('Approved remarks cannot be edited directly.');
  }
  const nowIso = new Date().toISOString();

  if (existing) {
    const { data, error } = await supabase
      .from('report_remarks')
      .update({
        text: params.text.trim(),
        status: existing.status === 'RETURNED' ? 'DRAFT' : existing.status,
        version: existing.version + 1,
        updated_at: nowIso,
      })
      .eq('id', existing.id)
      .select()
      .single();
    if (error) fail(error.message);
    return data as ReportRemark;
  }

  const { data, error } = await supabase
    .from('report_remarks')
    .insert({
      tenant_id: params.schoolId,
      classroom_id: params.classroomId,
      student_id: params.studentId,
      academic_term_id: null,
      author_type: params.authorType,
      subject_id: params.subjectId ?? null,
      author_staff_id: params.authorStaffId,
      text: params.text.trim(),
      status: 'DRAFT',
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select()
    .single();
  if (error) fail(error.message);
  return data as ReportRemark;
}

export async function submitClassRemarks(params: {
  schoolId: string;
  classroomId: string;
  authorType: RemarkAuthorType;
  actorId: string;
}): Promise<number> {
  const nowIso = new Date().toISOString();
  const { data } = await supabase
    .from('report_remarks')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .eq('classroom_id', params.classroomId)
    .eq('author_type', params.authorType);

  const targets = ((data ?? []) as ReportRemark[]).filter(
    (r) => (r.status === 'DRAFT' || r.status === 'RETURNED') && r.text.trim().length > 0
  );
  for (const r of targets) {
    await supabase
      .from('report_remarks')
      .update({ status: 'SUBMITTED', updated_at: nowIso })
      .eq('id', r.id);
  }
  await writeAuditLog({
    schoolId: params.schoolId,
    actorId: params.actorId,
    action: 'REMARKS_SUBMITTED',
    entityType: 'classroom',
    entityId: params.classroomId,
    newValues: { count: targets.length, author_type: params.authorType },
  });
  return targets.length;
}

export async function reviewReportRemark(params: {
  schoolId: string;
  remarkId: string;
  reviewerId: string;
  decision: 'APPROVED' | 'RETURNED';
  reviewNote?: string;
}): Promise<ReportRemark> {
  const { data, error } = await supabase
    .from('report_remarks')
    .update({
      status: params.decision,
      review_note: params.reviewNote?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('tenant_id', params.schoolId)
    .eq('id', params.remarkId)
    .select()
    .single();
  if (error) fail(error.message);
  return data as ReportRemark;
}

// -----------------------------------------------------------------------------
// Planning: Schemes of Work, Lesson Plans & Work Covered
// -----------------------------------------------------------------------------

export async function listSchemesOfWork(schoolId: string): Promise<Array<SchemeOfWork & { weeks: SchemeWeek[] }>> {
  const [schemesRes, weeksRes, subjectsRes, gradesRes, profilesRes] = await Promise.all([
    supabase.from('schemes_of_work').select('*').eq('tenant_id', schoolId).order('created_at', { ascending: false }),
    supabase.from('scheme_weeks').select('*').eq('tenant_id', schoolId).order('week_no'),
    supabase.from('subjects').select('id, name').eq('tenant_id', schoolId),
    supabase.from('grade_levels').select('id, name').eq('tenant_id', schoolId),
    supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', schoolId),
  ]);

  const subjectMap = new Map(((subjectsRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
  const gradeMap = new Map(((gradesRes.data ?? []) as Array<{ id: string; name: string }>).map((g) => [g.id, g.name]));
  const profileMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]
    )
  );
  const weeks = (weeksRes.data ?? []) as SchemeWeek[];

  return ((schemesRes.data ?? []) as SchemeOfWork[]).map((sc) => ({
    ...sc,
    subject_name: subjectMap.get(sc.subject_id) ?? 'Subject',
    grade_level_name: gradeMap.get(sc.grade_level_id) ?? 'Grade',
    teacher_name: profileMap.get(sc.teacher_id) ?? 'Teacher',
    weeks: weeks.filter((w) => w.scheme_id === sc.id).sort((a, b) => a.week_no - b.week_no),
  }));
}

export async function createSchemeOfWork(params: {
  schoolId: string;
  teacherId: string;
  subjectId: string;
  gradeLevelId: string;
  title: string;
}): Promise<SchemeOfWork> {
  if (!params.title.trim()) fail('Scheme title is required.');
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('schemes_of_work')
    .insert({
      tenant_id: params.schoolId,
      teacher_id: params.teacherId,
      subject_id: params.subjectId,
      grade_level_id: params.gradeLevelId,
      academic_term_id: null,
      title: params.title.trim(),
      status: 'DRAFT',
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select()
    .single();
  if (error) fail(error.message);
  return data as SchemeOfWork;
}

export async function saveSchemeWeek(params: {
  schoolId: string;
  schemeId: string;
  weekNo: number;
  topic: string;
  subtopic?: string;
  objectives?: string;
  activities?: string;
  resources?: string;
  assessmentNote?: string;
}): Promise<SchemeWeek> {
  if (!params.topic.trim()) fail('Week topic is required.');
  const { data, error } = await supabase
    .from('scheme_weeks')
    .upsert(
      {
        tenant_id: params.schoolId,
        scheme_id: params.schemeId,
        week_no: params.weekNo,
        topic: params.topic.trim(),
        subtopic: params.subtopic?.trim() || null,
        objectives: params.objectives?.trim() || null,
        activities: params.activities?.trim() || null,
        resources: params.resources?.trim() || null,
        assessment_note: params.assessmentNote?.trim() || null,
      },
      { onConflict: 'scheme_id,week_no' }
    )
    .select()
    .single();
  if (error) fail(error.message);
  return data as SchemeWeek;
}

export async function copySchemeToNewDraft(params: {
  schoolId: string;
  sourceScheme: SchemeOfWork & { weeks: SchemeWeek[] };
  teacherId: string;
  newTitle: string;
}): Promise<SchemeOfWork> {
  const created = await createSchemeOfWork({
    schoolId: params.schoolId,
    teacherId: params.teacherId,
    subjectId: params.sourceScheme.subject_id,
    gradeLevelId: params.sourceScheme.grade_level_id,
    title: params.newTitle,
  });
  for (const wk of params.sourceScheme.weeks) {
    await saveSchemeWeek({
      schoolId: params.schoolId,
      schemeId: created.id,
      weekNo: wk.week_no,
      topic: wk.topic,
      subtopic: wk.subtopic ?? undefined,
      objectives: wk.objectives ?? undefined,
      activities: wk.activities ?? undefined,
      resources: wk.resources ?? undefined,
      assessmentNote: wk.assessment_note ?? undefined,
    });
  }
  return created;
}

export async function updateSchemeStatus(params: {
  schoolId: string;
  schemeId: string;
  actorId: string;
  status: 'SUBMITTED' | 'APPROVED' | 'RETURNED';
  reviewNote?: string;
}): Promise<SchemeOfWork> {
  const patch: Record<string, unknown> = {
    status: params.status,
    updated_at: new Date().toISOString(),
  };
  if (params.status === 'APPROVED' || params.status === 'RETURNED') {
    patch.reviewed_by = params.actorId;
    patch.review_note = params.reviewNote?.trim() || null;
  }
  const { data, error } = await supabase
    .from('schemes_of_work')
    .update(patch)
    .eq('tenant_id', params.schoolId)
    .eq('id', params.schemeId)
    .select()
    .single();
  if (error) fail(error.message);
  return data as SchemeOfWork;
}

export async function listLessonPlans(schoolId: string, teacherId: string): Promise<LessonPlan[]> {
  const [plansRes, classesRes, subjRes] = await Promise.all([
    supabase
      .from('lesson_plans')
      .select('*')
      .eq('tenant_id', schoolId)
      .eq('teacher_id', teacherId)
      .order('plan_date', { ascending: false }),
    supabase.from('classrooms').select('id, name').eq('tenant_id', schoolId),
    supabase.from('subjects').select('id, name').eq('tenant_id', schoolId),
  ]);
  const classMap = new Map(((classesRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]));
  const subjMap = new Map(((subjRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
  return ((plansRes.data ?? []) as LessonPlan[]).map((lp) => ({
    ...lp,
    classroom_name: lp.classroom_id ? classMap.get(lp.classroom_id) ?? 'Class' : 'Class',
    subject_name: lp.subject_id ? subjMap.get(lp.subject_id) ?? 'Subject' : 'Subject',
  }));
}

export async function saveLessonPlan(params: {
  schoolId: string;
  teacherId: string;
  classroomId?: string | null;
  subjectId?: string | null;
  schemeWeekId?: string | null;
  planDate: string;
  title: string;
  content: LessonPlan['content'];
}): Promise<LessonPlan> {
  if (!params.title.trim()) fail('Lesson plan title is required.');
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('lesson_plans')
    .insert({
      tenant_id: params.schoolId,
      teacher_id: params.teacherId,
      classroom_id: params.classroomId ?? null,
      subject_id: params.subjectId ?? null,
      scheme_week_id: params.schemeWeekId ?? null,
      timetable_entry_id: null,
      plan_date: params.planDate,
      title: params.title.trim(),
      content: params.content,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select()
    .single();
  if (error) fail(error.message);
  return data as LessonPlan;
}

export async function listWorkCovered(schoolId: string): Promise<WorkCoveredEntry[]> {
  const [rowsRes, classesRes, subjRes] = await Promise.all([
    supabase
      .from('work_covered')
      .select('*')
      .eq('tenant_id', schoolId)
      .order('covered_date', { ascending: false }),
    supabase.from('classrooms').select('id, name').eq('tenant_id', schoolId),
    supabase.from('subjects').select('id, name').eq('tenant_id', schoolId),
  ]);
  const classMap = new Map(((classesRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]));
  const subjMap = new Map(((subjRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
  return ((rowsRes.data ?? []) as WorkCoveredEntry[]).map((w) => ({
    ...w,
    classroom_name: classMap.get(w.classroom_id) ?? 'Class',
    subject_name: subjMap.get(w.subject_id) ?? 'Subject',
  }));
}

export async function recordWorkCovered(params: {
  schoolId: string;
  teacherId: string;
  classroomId: string;
  subjectId: string;
  schemeWeekId?: string | null;
  coveredDate: string;
  topicCovered: string;
  notes?: string;
}): Promise<WorkCoveredEntry> {
  if (!params.topicCovered.trim()) fail('Topic covered is required.');
  const { data, error } = await supabase
    .from('work_covered')
    .insert({
      tenant_id: params.schoolId,
      teacher_id: params.teacherId,
      timetable_entry_id: null,
      classroom_id: params.classroomId,
      subject_id: params.subjectId,
      scheme_week_id: params.schemeWeekId ?? null,
      covered_date: params.coveredDate,
      topic_covered: params.topicCovered.trim(),
      notes: params.notes?.trim() || null,
      created_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (error) fail(error.message);
  return data as WorkCoveredEntry;
}

// -----------------------------------------------------------------------------
// Communication: Notice Read Receipts & Guardrailed Parent Messaging
// -----------------------------------------------------------------------------

export const PARENT_MESSAGE_TEMPLATES: Record<
  MessageTemplateKey,
  { label: string; body: string }
> = {
  ABSENCE_CHECK_IN: {
    label: 'Absence Check-In',
    body: 'Hello {guardianName}, {studentName} was marked absent today. Kindly confirm all is well.',
  },
  ACADEMIC_PROGRESS_UPDATE: {
    label: 'Academic Progress Update',
    body: 'Hello {guardianName}, {studentName} has an academic progress update in {subject}. Please check the Parent Portal.',
  },
  HOMEWORK_REMINDER: {
    label: 'Homework / Coursework Reminder',
    body: 'Hello {guardianName}, kindly remind {studentName} to complete pending {subject} coursework.',
  },
  MEETING_INVITE: {
    label: 'Academic Consultation Invite',
    body: 'Hello {guardianName}, you are invited for a brief academic check-in regarding {studentName}.',
  },
};

export async function listNoticeReadIds(schoolId: string, userId: string): Promise<string[]> {
  const { data } = await supabase
    .from('notice_reads')
    .select('announcement_id')
    .eq('tenant_id', schoolId)
    .eq('user_id', userId);
  return ((data ?? []) as Array<{ announcement_id: string }>).map((r) => r.announcement_id);
}

export async function markNoticeRead(params: {
  schoolId: string;
  announcementId: string;
  userId: string;
}): Promise<void> {
  await supabase.from('notice_reads').upsert(
    {
      tenant_id: params.schoolId,
      announcement_id: params.announcementId,
      user_id: params.userId,
      read_at: new Date().toISOString(),
    },
    { onConflict: 'announcement_id,user_id' }
  );
}

function isWithinQuietHours(now: Date, startHm: string, endHm: string): boolean {
  const [sh, sm] = startHm.split(':').map(Number);
  const [eh, em] = endHm.split(':').map(Number);
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const startMins = (sh || 20) * 60 + (sm || 0);
  const endMins = (eh || 6) * 60 + (em || 0);
  if (startMins <= endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  return currentMins >= startMins || currentMins < endMins;
}

export async function sendParentMessage(params: {
  schoolId: string;
  senderStaffId: string;
  studentId: string;
  channel: 'SMS' | 'EMAIL' | 'IN_APP';
  templateKey?: MessageTemplateKey | null;
  subjectName?: string;
  freeTextBody?: string;
  now?: Date;
}): Promise<ParentMessageLog> {
  const settings = await getPortalSettings(params.schoolId);
  if (settings.parent_messaging === 'OFF') {
    fail('Parent messaging is disabled by school policy.');
  }

  // Verify guardian link & extract student/guardian names
  const [gsRes, guardiansRes, studentRes, recentLogsRes] = await Promise.all([
    supabase
      .from('guardian_students')
      .select('guardian_id, is_primary, access_revoked_at')
      .eq('tenant_id', params.schoolId)
      .eq('student_id', params.studentId),
    supabase.from('guardians').select('id, first_name, last_name').eq('tenant_id', params.schoolId),
    supabase.from('students').select('id, first_name, last_name').eq('id', params.studentId).maybeSingle(),
    supabase
      .from('parent_message_log')
      .select('id, created_at')
      .eq('tenant_id', params.schoolId)
      .eq('sender_staff_id', params.senderStaffId),
  ]);

  const activeLinks = ((gsRes.data ?? []) as Array<{
    guardian_id: string;
    is_primary: boolean;
    access_revoked_at: string | null;
  }>).filter((l) => !l.access_revoked_at);
  const primaryLink = activeLinks.find((l) => l.is_primary) ?? activeLinks[0];
  if (!primaryLink) {
    fail('No active guardian contact is linked to this student.');
  }

  const now = params.now ?? new Date();
  const oneHourAgo = now.getTime() - 3600_000;
  const recentHourCount = ((recentLogsRes.data ?? []) as Array<{ created_at: string }>).filter(
    (l) => new Date(l.created_at).getTime() >= oneHourAgo
  ).length;
  if (recentHourCount >= settings.messages_per_teacher_per_hour) {
    fail(
      `RATE_LIMITED: Hourly limit of ${settings.messages_per_teacher_per_hour} parent messages reached.`
    );
  }

  let body: string;
  const guardian = ((guardiansRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).find(
    (g) => g.id === primaryLink.guardian_id
  );
  const student = studentRes.data as { first_name: string; last_name: string } | null;
  const guardianName = guardian ? `${guardian.first_name} ${guardian.last_name}`.trim() : 'Parent/Guardian';
  const studentName = student ? `${student.first_name} ${student.last_name}`.trim() : 'your child';

  if (settings.parent_messaging === 'TEMPLATES_ONLY') {
    if (!params.templateKey || !PARENT_MESSAGE_TEMPLATES[params.templateKey]) {
      fail('TEMPLATE_REQUIRED: School policy requires selecting an approved message template.');
    }
    body = PARENT_MESSAGE_TEMPLATES[params.templateKey].body
      .replace(/\{guardianName\}/g, guardianName)
      .replace(/\{studentName\}/g, studentName)
      .replace(/\{subject\}/g, params.subjectName?.trim() || 'classwork');
  } else {
    body =
      params.freeTextBody?.trim() ||
      (params.templateKey
        ? PARENT_MESSAGE_TEMPLATES[params.templateKey].body
            .replace(/\{guardianName\}/g, guardianName)
            .replace(/\{studentName\}/g, studentName)
            .replace(/\{subject\}/g, params.subjectName?.trim() || 'classwork')
        : '');
    if (!body) fail('Message text is required.');
  }

  if (params.channel === 'SMS' && body.length > 320) {
    fail(`SMS body exceeds maximum length of 320 characters (${body.length}).`);
  }

  const quiet = isWithinQuietHours(now, settings.quiet_hours_start, settings.quiet_hours_end);
  const status = quiet ? 'QUEUED' : 'SENT';
  const nextMorning = new Date(now);
  if (quiet) {
    const [eh, em] = settings.quiet_hours_end.split(':').map(Number);
    if (now.getHours() >= Number(settings.quiet_hours_start.split(':')[0] || 20)) {
      nextMorning.setDate(nextMorning.getDate() + 1);
    }
    nextMorning.setHours(eh || 6, em || 0, 0, 0);
  }

  const { data, error } = await supabase
    .from('parent_message_log')
    .insert({
      tenant_id: params.schoolId,
      sender_staff_id: params.senderStaffId,
      student_id: params.studentId,
      guardian_id: primaryLink.guardian_id,
      channel: params.channel,
      template_key: params.templateKey ?? null,
      body,
      status,
      blocked_reason: null,
      not_before: quiet ? nextMorning.toISOString() : null,
      sent_at: quiet ? null : now.toISOString(),
      created_at: now.toISOString(),
    })
    .select()
    .single();
  if (error) fail(error.message);

  await writeAuditLog({
    schoolId: params.schoolId,
    actorId: params.senderStaffId,
    action: 'PARENT_MESSAGE_LOGGED',
    entityType: 'parent_message_log',
    entityId: (data as ParentMessageLog).id,
    newValues: { channel: params.channel, status, student_id: params.studentId },
  });

  return {
    ...(data as ParentMessageLog),
    student_name: studentName,
    guardian_name: guardianName,
  };
}

export async function listParentMessageLog(
  schoolId: string,
  senderStaffId: string
): Promise<ParentMessageLog[]> {
  const [logsRes, studentsRes, guardiansRes] = await Promise.all([
    supabase
      .from('parent_message_log')
      .select('*')
      .eq('tenant_id', schoolId)
      .eq('sender_staff_id', senderStaffId)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase.from('students').select('id, first_name, last_name').eq('tenant_id', schoolId),
    supabase.from('guardians').select('id, first_name, last_name').eq('tenant_id', schoolId),
  ]);
  const studentMap = new Map(
    ((studentsRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (s) => [s.id, `${s.first_name} ${s.last_name}`.trim()]
    )
  );
  const guardianMap = new Map(
    ((guardiansRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (g) => [g.id, `${g.first_name} ${g.last_name}`.trim()]
    )
  );
  return ((logsRes.data ?? []) as ParentMessageLog[]).map((l) => ({
    ...l,
    student_name: studentMap.get(l.student_id) ?? 'Student',
    guardian_name: guardianMap.get(l.guardian_id) ?? 'Guardian',
  }));
}

// -----------------------------------------------------------------------------
// Timetable Cover & Lesson Swap Requests
// -----------------------------------------------------------------------------

export async function listSwapRequests(schoolId: string): Promise<TimetableSwapRequest[]> {
  const [swapsRes, profilesRes, entriesRes, subjectsRes, periodsRes, classesRes] =
    await Promise.all([
      supabase
        .from('swap_requests')
        .select('*')
        .eq('tenant_id', schoolId)
        .order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', schoolId),
      supabase
        .from('timetable_entries')
        .select('id, day_of_week, period_id, stream_id, subject_id')
        .eq('tenant_id', schoolId),
      supabase.from('subjects').select('id, name').eq('tenant_id', schoolId),
      supabase.from('timetable_periods').select('id, name').eq('tenant_id', schoolId),
      supabase.from('classrooms').select('id, name').eq('tenant_id', schoolId),
    ]);

  const profileMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]
    )
  );
  const subjMap = new Map(((subjectsRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
  const periodMap = new Map(((periodsRes.data ?? []) as Array<{ id: string; name: string }>).map((p) => [p.id, p.name]));
  const classMap = new Map(((classesRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]));
  const entryMap = new Map(
    ((entriesRes.data ?? []) as Array<{
      id: string;
      day_of_week: string;
      period_id: string;
      stream_id: string;
      subject_id: string;
    }>).map((e) => [
      e.id,
      `${e.day_of_week.slice(0, 3)} ${periodMap.get(e.period_id) ?? ''} • ${subjMap.get(e.subject_id) ?? ''} (${classMap.get(e.stream_id) ?? ''})`,
    ])
  );

  return ((swapsRes.data ?? []) as TimetableSwapRequest[]).map((sw) => ({
    ...sw,
    requester_name: profileMap.get(sw.requester_staff_id) ?? 'Teacher',
    partner_name: profileMap.get(sw.partner_staff_id) ?? 'Colleague',
    requester_slot_label: entryMap.get(sw.requester_entry_id) ?? 'Lesson',
    partner_slot_label: sw.partner_entry_id ? entryMap.get(sw.partner_entry_id) ?? 'Partner lesson' : null,
  }));
}

export async function listSwapColleagues(schoolId: string, selfId: string) {
  const [entriesRes, profilesRes, subjectsRes, periodsRes, classesRes] = await Promise.all([
    supabase
      .from('timetable_entries')
      .select('id, teacher_id, day_of_week, period_id, stream_id, subject_id')
      .eq('tenant_id', schoolId),
    supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', schoolId),
    supabase.from('subjects').select('id, name').eq('tenant_id', schoolId),
    supabase.from('timetable_periods').select('id, name').eq('tenant_id', schoolId),
    supabase.from('classrooms').select('id, name').eq('tenant_id', schoolId),
  ]);
  const profileMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]
    )
  );
  const subjMap = new Map(((subjectsRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
  const periodMap = new Map(((periodsRes.data ?? []) as Array<{ id: string; name: string }>).map((p) => [p.id, p.name]));
  const classMap = new Map(((classesRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]));

  return ((entriesRes.data ?? []) as Array<{
    id: string;
    teacher_id: string;
    day_of_week: string;
    period_id: string;
    stream_id: string;
    subject_id: string;
  }>)
    .filter((e) => e.teacher_id !== selfId)
    .map((e) => ({
      entry_id: e.id,
      teacher_id: e.teacher_id,
      teacher_name: profileMap.get(e.teacher_id) ?? 'Colleague',
      label: `${profileMap.get(e.teacher_id) ?? 'Colleague'} — ${e.day_of_week.slice(0, 3)} ${periodMap.get(e.period_id) ?? ''} (${subjMap.get(e.subject_id) ?? ''}, ${classMap.get(e.stream_id) ?? ''})`,
    }));
}

export async function proposeSwapRequest(params: {
  schoolId: string;
  requesterStaffId: string;
  requesterEntryId: string;
  partnerStaffId: string;
  partnerEntryId?: string | null;
  swapDate: string;
  reason?: string;
}): Promise<TimetableSwapRequest> {
  if (params.requesterStaffId === params.partnerStaffId) {
    fail('Select a different colleague to swap lessons with.');
  }
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('swap_requests')
    .insert({
      tenant_id: params.schoolId,
      requester_staff_id: params.requesterStaffId,
      requester_entry_id: params.requesterEntryId,
      partner_staff_id: params.partnerStaffId,
      partner_entry_id: params.partnerEntryId ?? null,
      swap_date: params.swapDate,
      reason: params.reason?.trim() || null,
      status: 'PENDING',
      partner_accepted: null,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select()
    .single();
  if (error) fail(error.message);
  return data as TimetableSwapRequest;
}

export async function respondSwapRequest(params: {
  schoolId: string;
  swapId: string;
  partnerStaffId: string;
  accept: 'YES' | 'NO';
}): Promise<TimetableSwapRequest> {
  const { data, error } = await supabase
    .from('swap_requests')
    .update({
      partner_accepted: params.accept,
      status: params.accept === 'NO' ? 'REJECTED' : 'PENDING',
      updated_at: new Date().toISOString(),
    })
    .eq('tenant_id', params.schoolId)
    .eq('id', params.swapId)
    .eq('partner_staff_id', params.partnerStaffId)
    .select()
    .single();
  if (error) fail(error.message);
  return data as TimetableSwapRequest;
}

export async function reviewSwapRequest(params: {
  schoolId: string;
  swapId: string;
  reviewerId: string;
  decision: 'APPROVED' | 'REJECTED';
  reviewNote?: string;
}): Promise<TimetableSwapRequest> {
  const { data, error } = await supabase
    .from('swap_requests')
    .update({
      status: params.decision,
      approved_by: params.reviewerId,
      review_note: params.reviewNote?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('tenant_id', params.schoolId)
    .eq('id', params.swapId)
    .select()
    .single();
  if (error) fail(error.message);
  return data as TimetableSwapRequest;
}

// -----------------------------------------------------------------------------
// Teacher Self-Service: Profile, Leave (with Lesson Impact Preview), Payslips, HR Docs
// -----------------------------------------------------------------------------

export async function getTeacherSelfProfile(userId: string): Promise<TeacherSelfProfile | null> {
  const { data } = await supabase
    .from('profiles')
    .select(
      'id, first_name, last_name, email, phone, residential_address, emergency_contact_name, emergency_contact_phone, avatar_url, staff_number, job_title, department_name'
    )
    .eq('id', userId)
    .maybeSingle();
  if (!data) return null;
  const p = data as {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone?: string | null;
    residential_address?: string | null;
    emergency_contact_name?: string | null;
    emergency_contact_phone?: string | null;
    avatar_url?: string | null;
    staff_number?: string | null;
    job_title?: string | null;
    department_name?: string | null;
  };
  return {
    id: p.id,
    full_name: `${p.first_name} ${p.last_name}`.trim(),
    email: p.email,
    phone: p.phone ?? null,
    residential_address: p.residential_address ?? null,
    emergency_contact_name: p.emergency_contact_name ?? null,
    emergency_contact_phone: p.emergency_contact_phone ?? null,
    avatar_url: p.avatar_url ?? null,
    staff_number: p.staff_number ?? null,
    job_title: p.job_title ?? null,
    department_name: p.department_name ?? null,
  };
}

export async function updateTeacherSelfProfile(params: {
  schoolId: string;
  userId: string;
  phone: string;
  residential_address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
}): Promise<void> {
  // Strictly whitelisted self-service fields — never updates role, salary, or tenant_id
  const { error } = await supabase
    .from('profiles')
    .update({
      phone: params.phone.trim() || null,
      residential_address: params.residential_address.trim() || null,
      emergency_contact_name: params.emergency_contact_name.trim() || null,
      emergency_contact_phone: params.emergency_contact_phone.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.userId);
  if (error) fail(error.message);

  await writeAuditLog({
    schoolId: params.schoolId,
    actorId: params.userId,
    action: 'STAFF_SELF_PROFILE_UPDATED',
    entityType: 'profile',
    entityId: params.userId,
  });
}

export async function listLeaveBalances(schoolId: string, staffId: string): Promise<StaffLeaveBalance[]> {
  const { data } = await supabase
    .from('staff_leave_balances')
    .select('*')
    .eq('tenant_id', schoolId)
    .eq('staff_id', staffId)
    .order('leave_type');
  return (data ?? []) as StaffLeaveBalance[];
}

export async function listLeaveRequests(schoolId: string, staffId: string): Promise<StaffLeaveRequest[]> {
  const { data } = await supabase
    .from('staff_leave_requests')
    .select('*')
    .eq('tenant_id', schoolId)
    .eq('staff_id', staffId)
    .order('created_at', { ascending: false });
  return (data ?? []) as StaffLeaveRequest[];
}

export async function previewLeaveImpact(params: {
  schoolId: string;
  staffId: string;
  fromDate: string;
  toDate: string;
}): Promise<{ days: number; affectedLessonsCount: number; affectedDaysSummary: string[] }> {
  if (!params.fromDate || !params.toDate || params.toDate < params.fromDate) {
    return { days: 0, affectedLessonsCount: 0, affectedDaysSummary: [] };
  }
  const { data: entries } = await supabase
    .from('timetable_entries')
    .select('id, day_of_week')
    .eq('tenant_id', params.schoolId)
    .eq('teacher_id', params.staffId);
  const myEntries = (entries ?? []) as Array<{ id: string; day_of_week: string }>;

  let days = 0;
  let affectedLessonsCount = 0;
  const affectedDaysSummary: string[] = [];
  const cursor = new Date(`${params.fromDate}T12:00:00Z`);
  const end = new Date(`${params.toDate}T12:00:00Z`);

  while (cursor <= end && days < 60) {
    const dayKey = WEEKDAY_KEYS[cursor.getUTCDay()] ?? 'MONDAY';
    if (dayKey !== 'SATURDAY' && dayKey !== 'SUNDAY') {
      days += 1;
      const count = myEntries.filter((e) => e.day_of_week === dayKey).length;
      if (count > 0) {
        affectedLessonsCount += count;
        affectedDaysSummary.push(`${cursor.toISOString().slice(0, 10)} (${count} lessons)`);
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { days: Math.max(1, days), affectedLessonsCount, affectedDaysSummary };
}

export async function submitLeaveRequest(params: {
  schoolId: string;
  staffId: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  reason: string;
}): Promise<StaffLeaveRequest> {
  if (!params.fromDate || !params.toDate || params.toDate < params.fromDate) {
    fail('End date must be on or after start date.');
  }
  if (!params.reason.trim()) fail('Reason is required for leave requests.');
  const impact = await previewLeaveImpact({
    schoolId: params.schoolId,
    staffId: params.staffId,
    fromDate: params.fromDate,
    toDate: params.toDate,
  });
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('staff_leave_requests')
    .insert({
      tenant_id: params.schoolId,
      staff_id: params.staffId,
      leave_type: params.leaveType,
      from_date: params.fromDate,
      to_date: params.toDate,
      days_requested: impact.days,
      affected_lessons_count: impact.affectedLessonsCount,
      reason: params.reason.trim(),
      status: 'PENDING',
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select()
    .single();
  if (error) fail(error.message);

  await writeAuditLog({
    schoolId: params.schoolId,
    actorId: params.staffId,
    action: 'STAFF_LEAVE_REQUESTED',
    entityType: 'staff_leave_request',
    entityId: (data as StaffLeaveRequest).id,
    newValues: {
      leave_type: params.leaveType,
      days: impact.days,
      affected_lessons: impact.affectedLessonsCount,
    },
  });

  return data as StaffLeaveRequest;
}

export async function cancelLeaveRequest(params: {
  schoolId: string;
  staffId: string;
  requestId: string;
}): Promise<void> {
  const { error } = await supabase
    .from('staff_leave_requests')
    .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
    .eq('tenant_id', params.schoolId)
    .eq('staff_id', params.staffId)
    .eq('id', params.requestId)
    .eq('status', 'PENDING');
  if (error) fail(error.message);
}

export async function listPayslips(schoolId: string, staffId: string): Promise<StaffPayslip[]> {
  const { data } = await supabase
    .from('staff_payslips')
    .select('*')
    .eq('tenant_id', schoolId)
    .eq('staff_id', staffId)
    .order('pay_date', { ascending: false });
  return (data ?? []) as StaffPayslip[];
}

export async function listStaffDocuments(schoolId: string, staffId: string): Promise<StaffDocument[]> {
  const { data } = await supabase
    .from('staff_documents')
    .select('*')
    .eq('tenant_id', schoolId)
    .eq('staff_id', staffId)
    .order('created_at', { ascending: false });
  return (data ?? []) as StaffDocument[];
}

// -----------------------------------------------------------------------------
// Weekly Timetable-Linked Lesson Planning, 6-Step Builder & Carry-Forward
// -----------------------------------------------------------------------------

export function getMondayIso(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  const day = d.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

export function addDaysIso(dateIso: string, delta: number): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function minutesBetweenTimes(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (!Number.isFinite(sh) || !Number.isFinite(eh)) return 40;
  const diff = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
  return diff >= 10 && diff <= 240 ? diff : 40;
}

export function buildDefaultFlowStages(totalMinutes = 40): LessonFlowStage[] {
  const total = Math.max(15, Math.min(240, Math.round(totalMinutes)));
  const intro = Math.max(3, Math.round(total * 0.125));
  const app = Math.max(5, Math.round(total * 0.25));
  const concl = Math.max(3, Math.round(total * 0.125));
  const dev = Math.max(5, total - intro - app - concl);
  return [
    { id: 'stage-intro', label: 'Introduction', minutes: intro, notes: '', color: 'sky' },
    { id: 'stage-dev', label: 'Development', minutes: dev, notes: '', color: 'violet' },
    { id: 'stage-app', label: 'Application', minutes: app, notes: '', color: 'emerald' },
    { id: 'stage-concl', label: 'Conclusion', minutes: concl, notes: '', color: 'amber' },
  ];
}

export async function listSchemesWithTopics(
  schoolId: string
): Promise<Array<SchemeOfWork & { weeks: SchemeWeek[]; topics: SchemeTopic[] }>> {
  const [baseSchemes, topicsRes] = await Promise.all([
    listSchemesOfWork(schoolId),
    supabase
      .from('scheme_topics')
      .select('*')
      .eq('tenant_id', schoolId)
      .order('week_no')
      .order('order_in_week'),
  ]);

  const allTopics = (topicsRes.data ?? []) as SchemeTopic[];
  return baseSchemes.map((sc) => ({
    ...sc,
    topics: allTopics
      .filter((t) => t.scheme_id === sc.id)
      .sort((a, b) => a.week_no - b.week_no || a.order_in_week - b.order_in_week),
  }));
}

export async function saveSchemeTopic(params: {
  schoolId: string;
  topicId?: string;
  schemeId: string;
  weekNo: number;
  orderInWeek: number;
  lessonsAllocated: number;
  strand?: string;
  subStrand?: string;
  topic: string;
  specificLearningOutcomes?: string;
  suggestedActivities?: string;
  resources?: string;
  assessmentMethod?: string;
  deliveryStatus?: TopicDeliveryStatus;
  statusReason?: string;
}): Promise<SchemeTopic> {
  if (!params.topic.trim()) fail('Topic title is required.');
  const nowIso = new Date().toISOString();
  const payload = {
    tenant_id: params.schoolId,
    scheme_id: params.schemeId,
    week_no: Math.max(1, Math.min(20, Math.round(params.weekNo || 1))),
    order_in_week: Math.max(1, Math.round(params.orderInWeek || 1)),
    lessons_allocated: Math.max(1, Math.min(20, Math.round(params.lessonsAllocated || 1))),
    strand: params.strand?.trim() || null,
    sub_strand: params.subStrand?.trim() || null,
    topic: params.topic.trim(),
    specific_learning_outcomes: params.specificLearningOutcomes?.trim() || null,
    suggested_activities: params.suggestedActivities?.trim() || null,
    resources: params.resources?.trim() || null,
    assessment_method: params.assessmentMethod?.trim() || null,
    delivery_status: params.deliveryStatus ?? 'PLANNED',
    status_reason: params.statusReason?.trim() || null,
    updated_at: nowIso,
  };

  if (params.topicId) {
    const { data, error } = await supabase
      .from('scheme_topics')
      .update(payload)
      .eq('tenant_id', params.schoolId)
      .eq('id', params.topicId)
      .select()
      .single();
    if (error) fail(error.message);
    return data as SchemeTopic;
  }

  const { data, error } = await supabase
    .from('scheme_topics')
    .insert({ ...payload, created_at: nowIso })
    .select()
    .single();
  if (error) fail(error.message);
  return data as SchemeTopic;
}

export async function updateSchemeLifecycleStatus(params: {
  schoolId: string;
  schemeId: string;
  actorId: string;
  status: SchemeStatus;
  reviewNote?: string;
}): Promise<SchemeOfWork> {
  const patch: Record<string, unknown> = {
    status: params.status,
    updated_at: new Date().toISOString(),
  };
  if (params.status === 'APPROVED' || params.status === 'RETURNED') {
    patch.reviewed_by = params.actorId;
    patch.review_note = params.reviewNote?.trim() || null;
  }
  const { data, error } = await supabase
    .from('schemes_of_work')
    .update(patch)
    .eq('tenant_id', params.schoolId)
    .eq('id', params.schemeId)
    .select()
    .single();
  if (error) fail(error.message);
  return data as SchemeOfWork;
}

export async function generateLessonPlansFromScheme(params: {
  schoolId: string;
  scheme: SchemeOfWork & { weeks: SchemeWeek[]; topics: SchemeTopic[] };
  teacherId: string;
  termStartMondayIso?: string;
  dryRun?: boolean;
}): Promise<{
  createdCount: number;
  skippedCount: number;
  previewItems: Array<{ date: string; topic: string; classroomId: string }>;
}> {
  const mondayBase = getMondayIso(
    params.termStartMondayIso || new Date().toISOString().slice(0, 10)
  );

  const [versionsRes, entriesRes, periodsRes, classesRes, existingRes] = await Promise.all([
    supabase
      .from('timetable_versions')
      .select('id, status')
      .eq('tenant_id', params.schoolId)
      .eq('status', 'PUBLISHED'),
    supabase
      .from('timetable_entries')
      .select('id, version_id, stream_id, subject_id, day_of_week, period_id')
      .eq('tenant_id', params.schoolId)
      .eq('teacher_id', params.teacherId)
      .eq('subject_id', params.scheme.subject_id),
    supabase
      .from('timetable_periods')
      .select('id, start_time, end_time, sort_order')
      .eq('tenant_id', params.schoolId),
    supabase
      .from('classrooms')
      .select('id, grade_level_id')
      .eq('tenant_id', params.schoolId),
    supabase
      .from('lesson_plans')
      .select('timetable_entry_id, plan_date, scheme_topic_id')
      .eq('tenant_id', params.schoolId)
      .eq('teacher_id', params.teacherId),
  ]);

  const publishedVersionIds = new Set(
    ((versionsRes.data ?? []) as Array<{ id: string }>).map((v) => v.id)
  );

  const gradeClassIds = new Set(
    ((classesRes.data ?? []) as Array<{ id: string; grade_level_id: string }>)
      .filter((c) => c.grade_level_id === params.scheme.grade_level_id)
      .map((c) => c.id)
  );

  const periodMap = new Map(
    ((periodsRes.data ?? []) as Array<{ id: string; start_time: string; end_time: string; sort_order: number }>).map(
      (p) => [p.id, p]
    )
  );

  const matchingEntries = (
    (entriesRes.data ?? []) as Array<{
      id: string;
      version_id?: string;
      stream_id: string;
      subject_id: string;
      day_of_week: string;
      period_id: string;
    }>
  ).filter(
    (e) =>
      (publishedVersionIds.size === 0 || !e.version_id || publishedVersionIds.has(e.version_id)) &&
      (gradeClassIds.size === 0 || gradeClassIds.has(e.stream_id))
  );

  if (matchingEntries.length === 0) {
    fail('No recurring timetable lessons match this scheme subject and grade.');
  }

  const dayOffsetMap: Record<string, number> = {
    MONDAY: 0,
    TUESDAY: 1,
    WEDNESDAY: 2,
    THURSDAY: 3,
    FRIDAY: 4,
  };

  const sortedEntries = [...matchingEntries].sort((a, b) => {
    const da = dayOffsetMap[a.day_of_week] ?? 0;
    const db = dayOffsetMap[b.day_of_week] ?? 0;
    if (da !== db) return da - db;
    return (periodMap.get(a.period_id)?.sort_order ?? 0) - (periodMap.get(b.period_id)?.sort_order ?? 0);
  });

  const existingKeys = new Set(
    ((existingRes.data ?? []) as Array<{ timetable_entry_id: string | null; plan_date: string }>)
      .filter((lp) => lp.timetable_entry_id)
      .map((lp) => `${lp.timetable_entry_id}::${lp.plan_date}`)
  );

  // Build ordered syllabus lesson units from scheme_topics (fallback to legacy scheme_weeks if no topics)
  interface UnitToPlan {
    schemeTopicId: string | null;
    schemeWeekId: string | null;
    weekNo: number;
    strand: string;
    subStrand: string;
    topic: string;
    objectives: string;
    activities: string;
    resources: string;
    assessment: string;
  }
  const units: UnitToPlan[] = [];
  if (params.scheme.topics.length > 0) {
    for (const tp of params.scheme.topics) {
      if (tp.delivery_status === 'SKIPPED') continue;
      for (let i = 0; i < tp.lessons_allocated; i += 1) {
        units.push({
          schemeTopicId: tp.id,
          schemeWeekId: null,
          weekNo: tp.week_no,
          strand: tp.strand ?? '',
          subStrand: tp.sub_strand ?? '',
          topic:
            tp.lessons_allocated > 1
              ? `${tp.topic} (Part ${i + 1} of ${tp.lessons_allocated})`
              : tp.topic,
          objectives: tp.specific_learning_outcomes ?? '',
          activities: tp.suggested_activities ?? '',
          resources: tp.resources ?? '',
          assessment: tp.assessment_method ?? '',
        });
      }
    }
  } else {
    for (const wk of params.scheme.weeks) {
      units.push({
        schemeTopicId: null,
        schemeWeekId: wk.id,
        weekNo: wk.week_no,
        strand: wk.topic,
        subStrand: wk.subtopic ?? '',
        topic: wk.topic,
        objectives: wk.objectives ?? '',
        activities: wk.activities ?? '',
        resources: wk.resources ?? '',
        assessment: wk.assessment_note ?? '',
      });
    }
  }

  if (units.length === 0) {
    fail('Add at least one topic or week to the scheme before generating lesson plans.');
  }

  let createdCount = 0;
  let skippedCount = 0;
  const previewItems: Array<{ date: string; topic: string; classroomId: string }> = [];
  const nowIso = new Date().toISOString();

  // Group units by weekNo and assign across that week's matching timetable slots
  const unitsByWeek = new Map<number, UnitToPlan[]>();
  for (const unit of units) {
    const arr = unitsByWeek.get(unit.weekNo) ?? [];
    arr.push(unit);
    unitsByWeek.set(unit.weekNo, arr);
  }

  for (const [weekNo, weekUnits] of Array.from(unitsByWeek.entries()).sort((a, b) => a[0] - b[0])) {
    const weekMonday = addDaysIso(mondayBase, (weekNo - 1) * 7);
    for (let idx = 0; idx < weekUnits.length; idx += 1) {
      const unit = weekUnits[idx];
      const entry = sortedEntries[idx % sortedEntries.length];
      const extraWeeks = Math.floor(idx / sortedEntries.length);
      const planDate = addDaysIso(weekMonday, extraWeeks * 7 + (dayOffsetMap[entry.day_of_week] ?? 0));
      const key = `${entry.id}::${planDate}`;
      if (existingKeys.has(key)) {
        skippedCount += 1;
        continue;
      }
      existingKeys.add(key);

      previewItems.push({
        date: planDate,
        topic: unit.topic,
        classroomId: entry.stream_id,
      });

      if (params.dryRun) {
        createdCount += 1;
        continue;
      }

      const period = periodMap.get(entry.period_id);
      const duration = period ? minutesBetweenTimes(period.start_time, period.end_time) : 40;
      const stages = buildDefaultFlowStages(duration);
      if (stages[1]) stages[1].notes = unit.activities;
      if (stages[3]) stages[3].notes = unit.assessment;

      const { data: insertedPlan, error: insertErr } = await supabase
        .from('lesson_plans')
        .insert({
          tenant_id: params.schoolId,
          teacher_id: params.teacherId,
          scheme_week_id: unit.schemeWeekId,
          scheme_topic_id: unit.schemeTopicId,
          timetable_entry_id: entry.id,
          classroom_id: entry.stream_id,
          subject_id: params.scheme.subject_id,
          plan_date: planDate,
          duration_minutes: duration,
          status: 'DRAFT',
          title: unit.topic,
          content: {
            strand: unit.strand,
            sub_strand: unit.subStrand,
            topic: unit.topic,
            objectives: unit.objectives,
            activities: unit.activities,
            resources: unit.resources,
            assessment: unit.assessment,
            flow_stages: stages,
          },
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select('id')
        .single();
      if (insertErr) fail(insertErr.message);

      if (insertedPlan && (insertedPlan as { id?: string }).id) {
        await supabase.from('lesson_plan_reviews').insert({
          tenant_id: params.schoolId,
          lesson_plan_id: (insertedPlan as { id: string }).id,
          actor_id: params.teacherId,
          action: 'CREATED',
          comment: `Generated from scheme "${params.scheme.title}" (Week ${weekNo}).`,
          created_at: nowIso,
        });
      }
      createdCount += 1;
    }
  }

  return { createdCount, skippedCount, previewItems };
}

export async function previewLessonPlansFromScheme(params: {
  schoolId: string;
  scheme: SchemeOfWork & { weeks: SchemeWeek[]; topics: SchemeTopic[] };
  teacherId: string;
  termStartMondayIso?: string;
}): Promise<{
  toCreateCount: number;
  skippedCount: number;
  previewItems: Array<{ date: string; topic: string; classroomId: string }>;
}> {
  const res = await generateLessonPlansFromScheme({ ...params, dryRun: true });
  return {
    toCreateCount: res.createdCount,
    skippedCount: res.skippedCount,
    previewItems: res.previewItems,
  };
}

export async function getWeeklyLessonSlots(params: {
  schoolId: string;
  teacherId: string;
  weekStartIso: string;
}): Promise<{ weekStartIso: string; weekEndIso: string; slots: WeeklyLessonSlot[] }> {
  const weekStart = getMondayIso(params.weekStartIso);
  const weekEnd = addDaysIso(weekStart, 4);
  const todayIso = new Date().toISOString().slice(0, 10);
  const nowHhmm = new Date().toTimeString().slice(0, 5);

  const [versionsRes, entriesRes, subsRes, periodsRes, classesRes, subjectsRes, roomsRes, plansRes, coveredRes] =
    await Promise.all([
      supabase
        .from('timetable_versions')
        .select('id, status')
        .eq('tenant_id', params.schoolId)
        .eq('status', 'PUBLISHED'),
      supabase
        .from('timetable_entries')
        .select('id, version_id, stream_id, subject_id, day_of_week, period_id, room_id')
        .eq('tenant_id', params.schoolId)
        .eq('teacher_id', params.teacherId),
      supabase
        .from('timetable_substitutions')
        .select('timetable_entry_id, date')
        .eq('tenant_id', params.schoolId)
        .eq('cover_teacher_id', params.teacherId)
        .eq('status', 'ASSIGNED')
        .gte('date', weekStart)
        .lte('date', weekEnd),
      supabase
        .from('timetable_periods')
        .select('id, name, start_time, end_time, sort_order')
        .eq('tenant_id', params.schoolId),
      supabase
        .from('classrooms')
        .select('id, name, grade_level_id')
        .eq('tenant_id', params.schoolId),
      supabase
        .from('subjects')
        .select('id, name')
        .eq('tenant_id', params.schoolId),
      supabase
        .from('timetable_rooms')
        .select('id, name')
        .eq('tenant_id', params.schoolId),
      supabase
        .from('lesson_plans')
        .select('*')
        .eq('tenant_id', params.schoolId)
        .eq('teacher_id', params.teacherId),
      supabase
        .from('work_covered')
        .select('*')
        .eq('tenant_id', params.schoolId)
        .eq('teacher_id', params.teacherId)
        .order('covered_date', { ascending: false }),
    ]);

  const publishedVersionIds = new Set(
    ((versionsRes.data ?? []) as Array<{ id: string }>).map((v) => v.id)
  );
  const periodsMap = new Map(
    ((periodsRes.data ?? []) as Array<{ id: string; name: string; start_time: string; end_time: string; sort_order: number }>).map(
      (p) => [p.id, p]
    )
  );
  const classMap = new Map(
    ((classesRes.data ?? []) as Array<{ id: string; name: string; grade_level_id: string }>).map(
      (c) => [c.id, c]
    )
  );
  const subjMap = new Map(
    ((subjectsRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name])
  );
  const roomMap = new Map(
    ((roomsRes.data ?? []) as Array<{ id: string; name: string }>).map((r) => [r.id, r.name])
  );

  const plans = ((plansRes.data ?? []) as LessonPlan[]).map((lp) => ({
    ...lp,
    classroom_name: lp.classroom_id ? classMap.get(lp.classroom_id)?.name ?? 'Class' : 'Class',
    subject_name: lp.subject_id ? subjMap.get(lp.subject_id) ?? 'Subject' : 'Subject',
  }));
  const coveredList = (coveredRes.data ?? []) as WorkCoveredEntry[];

  // Build unresolved carry-forward map keyed by `${classroom_id}::${subject_id}`
  const unresolvedCarryByPair = new Map<string, WorkCoveredEntry>();
  for (const wc of coveredList) {
    const key = `${wc.classroom_id}::${wc.subject_id}`;
    if (unresolvedCarryByPair.has(key)) continue;
    // Latest entry is first because covered_date descending; if carry_forward is true, attach it
    if (wc.carry_forward) {
      unresolvedCarryByPair.set(key, wc);
    }
  }

  const dayDefs = [
    { key: 'MONDAY', offset: 0 },
    { key: 'TUESDAY', offset: 1 },
    { key: 'WEDNESDAY', offset: 2 },
    { key: 'THURSDAY', offset: 3 },
    { key: 'FRIDAY', offset: 4 },
  ];

  const myEntries = (
    (entriesRes.data ?? []) as Array<{
      id: string;
      version_id?: string;
      stream_id: string;
      subject_id: string;
      day_of_week: string;
      period_id: string;
      room_id: string | null;
    }>
  ).filter(
    (e) => publishedVersionIds.size === 0 || !e.version_id || publishedVersionIds.has(e.version_id)
  );

  // Include active substitutions in this week if any
  const subRows = (subsRes.data ?? []) as Array<{ timetable_entry_id: string; date: string }>;
  const subEntryIds = new Set(subRows.map((s) => s.timetable_entry_id));
  let coverEntries: typeof myEntries = [];
  if (subEntryIds.size > 0) {
    const { data: extraEntries } = await supabase
      .from('timetable_entries')
      .select('id, version_id, stream_id, subject_id, day_of_week, period_id, room_id')
      .in('id', Array.from(subEntryIds));
    coverEntries = (extraEntries ?? []) as typeof myEntries;
  }

  const slots: WeeklyLessonSlot[] = [];

  for (const dayDef of dayDefs) {
    const dateIso = addDaysIso(weekStart, dayDef.offset);
    const dayOwnEntries = myEntries.filter((e) => e.day_of_week === dayDef.key);
    const dayCoverEntries = coverEntries.filter((e) =>
      subRows.some((s) => s.timetable_entry_id === e.id && s.date === dateIso)
    );

    const combined = [
      ...dayOwnEntries.map((e) => ({ entry: e, isCover: false })),
      ...dayCoverEntries.map((e) => ({ entry: e, isCover: true })),
    ];

    for (const { entry, isCover } of combined) {
      const period = periodsMap.get(entry.period_id);
      const cls = classMap.get(entry.stream_id);
      const startTime = period?.start_time ?? '08:00';
      const endTime = period?.end_time ?? '08:40';
      const matchedPlan =
        plans.find((p) => p.timetable_entry_id === entry.id && p.plan_date === dateIso) ??
        plans.find(
          (p) =>
            p.classroom_id === entry.stream_id &&
            p.subject_id === entry.subject_id &&
            p.plan_date === dateIso
        ) ??
        null;

      const matchedDelivery =
        coveredList.find((w) => w.timetable_entry_id === entry.id && w.covered_date === dateIso) ??
        (matchedPlan ? coveredList.find((w) => w.lesson_plan_id === matchedPlan.id) : undefined) ??
        null;

      const pairKey = `${entry.stream_id}::${entry.subject_id}`;
      const carryRow = !matchedDelivery ? unresolvedCarryByPair.get(pairKey) ?? null : null;

      const isPast =
        dateIso < todayIso || (dateIso === todayIso && endTime < nowHhmm);

      slots.push({
        slot_key: `${entry.id}::${dateIso}`,
        timetable_entry_id: entry.id,
        date: dateIso,
        day_of_week: dayDef.key,
        period_name: period?.name ?? 'Period',
        start_time: startTime,
        end_time: endTime,
        duration_minutes: minutesBetweenTimes(startTime, endTime),
        classroom_id: entry.stream_id,
        classroom_name: cls?.name ?? 'Class',
        grade_level_id: cls?.grade_level_id ?? '',
        subject_id: entry.subject_id,
        subject_name: subjMap.get(entry.subject_id) ?? 'Subject',
        room_name: entry.room_id ? roomMap.get(entry.room_id) ?? null : null,
        is_cover: isCover,
        plan: matchedPlan,
        delivery: matchedDelivery,
        carried_forward_prompt:
          carryRow && carryRow.covered_date < dateIso
            ? {
                from_date: carryRow.covered_date,
                topic_covered: carryRow.topic_covered,
                follow_up: carryRow.follow_up ?? null,
                work_covered_id: carryRow.id,
              }
            : null,
        is_past_unrecorded: isPast && !matchedDelivery,
      });
    }
  }

  slots.sort((a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time));
  return { weekStartIso: weekStart, weekEndIso: weekEnd, slots };
}

export async function upsertGuidedLessonPlan(params: {
  schoolId: string;
  planId?: string;
  teacherId: string;
  classroomId?: string | null;
  subjectId?: string | null;
  timetableEntryId?: string | null;
  schemeWeekId?: string | null;
  schemeTopicId?: string | null;
  planDate: string;
  durationMinutes: number;
  title: string;
  content: LessonPlanContent;
}): Promise<LessonPlan> {
  if (!params.title.trim()) fail('Lesson topic or title is required.');
  const nowIso = new Date().toISOString();
  const payload = {
    tenant_id: params.schoolId,
    teacher_id: params.teacherId,
    classroom_id: params.classroomId ?? null,
    subject_id: params.subjectId ?? null,
    timetable_entry_id: params.timetableEntryId ?? null,
    scheme_week_id: params.schemeWeekId ?? null,
    scheme_topic_id: params.schemeTopicId ?? null,
    plan_date: params.planDate,
    duration_minutes: Math.max(10, Math.min(240, Math.round(params.durationMinutes || 40))),
    title: params.title.trim(),
    content: params.content,
    updated_at: nowIso,
  };

  let saved: LessonPlan;
  if (params.planId) {
    const { data, error } = await supabase
      .from('lesson_plans')
      .update(payload)
      .eq('tenant_id', params.schoolId)
      .eq('id', params.planId)
      .select()
      .single();
    if (error) fail(error.message);
    saved = data as LessonPlan;
    await supabase.from('lesson_plan_reviews').insert({
      tenant_id: params.schoolId,
      lesson_plan_id: saved.id,
      actor_id: params.teacherId,
      action: 'UPDATED',
      comment: 'Updated lesson details and flow.',
      created_at: nowIso,
    });
  } else {
    const { data, error } = await supabase
      .from('lesson_plans')
      .insert({ ...payload, status: 'DRAFT', created_at: nowIso })
      .select()
      .single();
    if (error) fail(error.message);
    saved = data as LessonPlan;
    await supabase.from('lesson_plan_reviews').insert({
      tenant_id: params.schoolId,
      lesson_plan_id: saved.id,
      actor_id: params.teacherId,
      action: 'CREATED',
      comment: 'Drafted lesson plan.',
      created_at: nowIso,
    });
  }
  return saved;
}

export async function submitLessonPlanForReview(params: {
  schoolId: string;
  lessonPlanId: string;
  actorId: string;
  comment?: string;
}): Promise<LessonPlan> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('lesson_plans')
    .update({ status: 'SUBMITTED', submitted_at: nowIso, updated_at: nowIso })
    .eq('tenant_id', params.schoolId)
    .eq('id', params.lessonPlanId)
    .select()
    .single();
  if (error) fail(error.message);
  await supabase.from('lesson_plan_reviews').insert({
    tenant_id: params.schoolId,
    lesson_plan_id: params.lessonPlanId,
    actor_id: params.actorId,
    action: 'SUBMITTED',
    comment: params.comment?.trim() || 'Submitted for HOD review.',
    created_at: nowIso,
  });
  return data as LessonPlan;
}

export async function reviewLessonPlan(params: {
  schoolId: string;
  lessonPlanId: string;
  reviewerId: string;
  decision: 'APPROVED' | 'RETURNED';
  comment?: string;
}): Promise<LessonPlan> {
  const { data: existing } = await supabase
    .from('lesson_plans')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .eq('id', params.lessonPlanId)
    .single();
  const plan = existing as LessonPlan | null;
  if (!plan) fail('NOT_FOUND: Lesson plan not found.');
  if (plan.teacher_id === params.reviewerId) {
    fail('SOD_VIOLATION: Teachers cannot approve or return their own lesson plan.');
  }
  if (params.decision === 'RETURNED' && !params.comment?.trim()) {
    fail('Provide constructive feedback notes when returning a lesson plan.');
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('lesson_plans')
    .update({
      status: params.decision,
      reviewed_by: params.reviewerId,
      reviewed_at: nowIso,
      review_note: params.comment?.trim() || null,
      updated_at: nowIso,
    })
    .eq('tenant_id', params.schoolId)
    .eq('id', params.lessonPlanId)
    .select()
    .single();
  if (error) fail(error.message);

  await supabase.from('lesson_plan_reviews').insert({
    tenant_id: params.schoolId,
    lesson_plan_id: params.lessonPlanId,
    actor_id: params.reviewerId,
    action: params.decision,
    comment: params.comment?.trim() || (params.decision === 'APPROVED' ? 'Approved by HOD.' : null),
    created_at: nowIso,
  });

  return data as LessonPlan;
}

export async function listLessonPlanReviews(
  schoolId: string,
  lessonPlanId: string
): Promise<LessonPlanReview[]> {
  const [revRes, profRes] = await Promise.all([
    supabase
      .from('lesson_plan_reviews')
      .select('*')
      .eq('tenant_id', schoolId)
      .eq('lesson_plan_id', lessonPlanId)
      .order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', schoolId),
  ]);
  const profMap = new Map(
    ((profRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]
    )
  );
  return ((revRes.data ?? []) as LessonPlanReview[]).map((r) => ({
    ...r,
    actor_name: profMap.get(r.actor_id) ?? 'Staff',
  }));
}

export async function getAttendancePresentCountForClass(params: {
  schoolId: string;
  classroomId: string;
  date: string;
}): Promise<number | null> {
  const { data } = await supabase
    .from('student_attendance')
    .select('status')
    .eq('tenant_id', params.schoolId)
    .eq('classroom_id', params.classroomId)
    .eq('attendance_date', params.date);
  const rows = (data ?? []) as Array<{ status: string }>;
  if (rows.length === 0) return null;
  return rows.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
}

export async function getClassroomActiveEnrollmentCount(params: {
  schoolId: string;
  classroomId: string;
}): Promise<number | null> {
  const { data, error } = await supabase
    .from('enrollments')
    .select('id')
    .eq('tenant_id', params.schoolId)
    .eq('classroom_id', params.classroomId)
    .eq('is_active', true);
  if (error) return null;
  return (data ?? []).length;
}

export async function recordLessonDelivery(params: {
  schoolId: string;
  teacherId: string;
  classroomId: string;
  subjectId: string;
  timetableEntryId?: string | null;
  lessonPlanId?: string | null;
  schemeWeekId?: string | null;
  schemeTopicId?: string | null;
  coveredDate: string;
  outcomeStatus: LessonDeliveryOutcome;
  topicCovered: string;
  learnersPresent?: number | null;
  learnersAchieved?: number | null;
  challenges?: string;
  followUp?: string;
  carryForward: boolean;
  carriedFromId?: string | null;
}): Promise<WorkCoveredEntry> {
  if (params.outcomeStatus === 'NOT_TAUGHT' && !params.challenges?.trim() && !params.topicCovered.trim()) {
    fail('Provide the reason when marking a lesson as Not taught.');
  }
  const safeTopic =
    params.topicCovered.trim() ||
    (params.outcomeStatus === 'NOT_TAUGHT' ? 'Lesson missed — see reason' : '');
  if (!safeTopic) fail('Describe what was covered during the lesson.');

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('work_covered')
    .insert({
      tenant_id: params.schoolId,
      teacher_id: params.teacherId,
      timetable_entry_id: params.timetableEntryId ?? null,
      lesson_plan_id: params.lessonPlanId ?? null,
      classroom_id: params.classroomId,
      subject_id: params.subjectId,
      scheme_week_id: params.schemeWeekId ?? null,
      scheme_topic_id: params.schemeTopicId ?? null,
      covered_date: params.coveredDate,
      topic_covered: safeTopic,
      outcome_status: params.outcomeStatus,
      learners_present: params.learnersPresent ?? null,
      learners_achieved: params.learnersAchieved ?? null,
      challenges: params.challenges?.trim() || null,
      follow_up: params.followUp?.trim() || null,
      carry_forward: params.carryForward,
      carried_from_id: params.carriedFromId ?? null,
      notes: params.challenges?.trim() || params.followUp?.trim() || null,
      created_at: nowIso,
    })
    .select()
    .single();
  if (error) fail(error.message);

  // Automatic delivery rollup on scheme_topics when linked
  if (params.schemeTopicId) {
    const [{ data: topicRow }, { data: topicDeliveries }] = await Promise.all([
      supabase
        .from('scheme_topics')
        .select('id, lessons_allocated')
        .eq('tenant_id', params.schoolId)
        .eq('id', params.schemeTopicId)
        .maybeSingle(),
      supabase
        .from('work_covered')
        .select('outcome_status, carry_forward')
        .eq('tenant_id', params.schoolId)
        .eq('scheme_topic_id', params.schemeTopicId),
    ]);
    if (topicRow) {
      const deliveries = (topicDeliveries ?? []) as Array<{
        outcome_status?: string;
        carry_forward?: boolean;
      }>;
      const taughtCount = deliveries.filter(
        (d) => !d.outcome_status || d.outcome_status === 'TAUGHT'
      ).length;
      const partlyCount = deliveries.filter((d) => d.outcome_status === 'PARTLY_TAUGHT').length;
      const allocated = Number((topicRow as { lessons_allocated: number }).lessons_allocated ?? 1);
      let nextStatus: TopicDeliveryStatus = 'PLANNED';
      if (params.carryForward) {
        nextStatus = 'IN_PROGRESS';
      } else if (taughtCount >= allocated) {
        nextStatus = 'COVERED';
      } else if (taughtCount > 0 || partlyCount > 0) {
        nextStatus = 'IN_PROGRESS';
      }
      await supabase
        .from('scheme_topics')
        .update({ delivery_status: nextStatus, updated_at: nowIso })
        .eq('tenant_id', params.schoolId)
        .eq('id', params.schemeTopicId);
    }
  }

  return data as WorkCoveredEntry;
}

export async function getHodSupervisionDashboard(params: {
  schoolId: string;
  weekStartIso: string;
  filterTeacherId?: string | null;
  branchId?: string | null;
}): Promise<HodSupervisionDashboard> {
  const weekStart = getMondayIso(params.weekStartIso);
  const weekEnd = addDaysIso(weekStart, 4);
  const todayIso = new Date().toISOString().slice(0, 10);
  const nowHhmm = new Date().toTimeString().slice(0, 5);

  const [versionsRes, entriesRes, periodsRes, classesRes, subjectsRes, profilesRes, plansRes, coveredRes, topicsRes, schemesRes] =
    await Promise.all([
      supabase
        .from('timetable_versions')
        .select('id, status')
        .eq('tenant_id', params.schoolId)
        .eq('status', 'PUBLISHED'),
      supabase
        .from('timetable_entries')
        .select('id, version_id, teacher_id, stream_id, subject_id, day_of_week, period_id')
        .eq('tenant_id', params.schoolId),
      supabase
        .from('timetable_periods')
        .select('id, start_time, end_time')
        .eq('tenant_id', params.schoolId),
      supabase
        .from('classrooms')
        .select('id, name, grade_level_id, branch_id')
        .eq('tenant_id', params.schoolId),
      supabase.from('subjects').select('id, name').eq('tenant_id', params.schoolId),
      supabase
        .from('profiles')
        .select('id, first_name, last_name, email')
        .eq('tenant_id', params.schoolId),
      supabase.from('lesson_plans').select('*').eq('tenant_id', params.schoolId),
      supabase.from('work_covered').select('*').eq('tenant_id', params.schoolId),
      supabase.from('scheme_topics').select('*').eq('tenant_id', params.schoolId),
      supabase.from('schemes_of_work').select('*').eq('tenant_id', params.schoolId),
    ]);

  const publishedVersionIds = new Set(
    ((versionsRes.data ?? []) as Array<{ id: string }>).map((v) => v.id)
  );
  const periodMap = new Map(
    ((periodsRes.data ?? []) as Array<{ id: string; start_time: string; end_time: string }>).map(
      (p) => [p.id, p]
    )
  );
  const classMap = new Map(
    ((classesRes.data ?? []) as Array<{ id: string; name: string; grade_level_id: string; branch_id?: string | null }>).map(
      (c) => [c.id, c]
    )
  );
  const activeBranchId = params.branchId && params.branchId !== 'ALL' ? params.branchId : null;
  const branchClassIds = activeBranchId
    ? new Set(
        Array.from(classMap.values())
          .filter((c) => c.branch_id === activeBranchId)
          .map((c) => c.id)
      )
    : null;

  const subjMap = new Map(
    ((subjectsRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name])
  );
  const profMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string; email: string }>).map(
      (p) => [p.id, p]
    )
  );

  const entries = (
    (entriesRes.data ?? []) as Array<{
      id: string;
      version_id?: string;
      teacher_id: string | null;
      stream_id: string;
      subject_id: string;
      day_of_week: string;
      period_id: string;
    }>
  ).filter(
    (e) =>
      (publishedVersionIds.size === 0 || !e.version_id || publishedVersionIds.has(e.version_id)) &&
      (!branchClassIds || branchClassIds.has(e.stream_id))
  );
  const allPlans = ((plansRes.data ?? []) as LessonPlan[])
    .filter((lp) => !branchClassIds || (lp.classroom_id && branchClassIds.has(lp.classroom_id)))
    .map((lp) => ({
      ...lp,
      teacher_name: profMap.get(lp.teacher_id)
        ? `${profMap.get(lp.teacher_id)!.first_name} ${profMap.get(lp.teacher_id)!.last_name}`.trim()
        : 'Teacher',
      classroom_name: lp.classroom_id ? classMap.get(lp.classroom_id)?.name ?? 'Class' : 'Class',
      subject_name: lp.subject_id ? subjMap.get(lp.subject_id) ?? 'Subject' : 'Subject',
    }));
  const allCovered = ((coveredRes.data ?? []) as WorkCoveredEntry[]).filter(
    (w) => !branchClassIds || branchClassIds.has(w.classroom_id)
  );
  const allSchemes = (schemesRes.data ?? []) as SchemeOfWork[];
  const allTopics = (topicsRes.data ?? []) as SchemeTopic[];

  const dayOffsets: Record<string, number> = {
    MONDAY: 0,
    TUESDAY: 1,
    WEDNESDAY: 2,
    THURSDAY: 3,
    FRIDAY: 4,
  };

  // Compute coverage gaps from active/approved schemes
  const coverageGaps: HodCoverageGapRow[] = [];
  for (const sc of allSchemes) {
    if (sc.status === 'ARCHIVED') continue;
    const scTopics = allTopics.filter((t) => t.scheme_id === sc.id);
    const plannedLessons = scTopics.reduce((sum, t) => sum + Number(t.lessons_allocated ?? 1), 0);
    if (plannedLessons === 0) continue;
    const gradeClasses = Array.from(classMap.values()).filter(
      (c) =>
        c.grade_level_id === sc.grade_level_id &&
        (!activeBranchId || c.branch_id === activeBranchId)
    );
    for (const cls of gradeClasses) {
      const hasTimetableSlot = entries.some(
        (e) => e.stream_id === cls.id && e.subject_id === sc.subject_id
      );
      const deliveredLessons = allCovered.filter(
        (w) =>
          w.classroom_id === cls.id &&
          w.subject_id === sc.subject_id &&
          w.outcome_status !== 'NOT_TAUGHT'
      ).length;
      if (plannedLessons > deliveredLessons && (deliveredLessons > 0 || (sc.status === 'APPROVED' && hasTimetableSlot))) {
        const prof = profMap.get(sc.teacher_id);
        coverageGaps.push({
          classroom_id: cls.id,
          classroom_name: cls.name,
          subject_id: sc.subject_id,
          subject_name: subjMap.get(sc.subject_id) ?? 'Subject',
          teacher_id: sc.teacher_id,
          teacher_name: prof ? `${prof.first_name} ${prof.last_name}`.trim() : 'Teacher',
          planned_lessons: plannedLessons,
          delivered_lessons: deliveredLessons,
          behind_by: plannedLessons - deliveredLessons,
        });
      }
    }
  }

  const teacherIds = Array.from(
    new Set([
      ...entries.map((e) => e.teacher_id).filter((id): id is string => Boolean(id)),
      ...allPlans.map((p) => p.teacher_id),
    ])
  ).filter((tid) => !params.filterTeacherId || tid === params.filterTeacherId);

  const teacherRows: HodTeacherSupervisionRow[] = teacherIds.map((tid) => {
    const prof = profMap.get(tid);
    const tEntries = entries.filter((e) => e.teacher_id === tid);
    const tWeekPlans = allPlans.filter(
      (p) => p.teacher_id === tid && p.plan_date >= weekStart && p.plan_date <= weekEnd
    );
    const tWeekCovered = allCovered.filter(
      (w) => w.teacher_id === tid && w.covered_date >= weekStart && w.covered_date <= weekEnd
    );

    let scheduled = 0;
    let notRecorded = 0;
    for (const e of tEntries) {
      const offset = dayOffsets[e.day_of_week];
      if (offset === undefined) continue;
      scheduled += 1;
      const dateIso = addDaysIso(weekStart, offset);
      const period = periodMap.get(e.period_id);
      const endTime = period?.end_time ?? '08:40';
      const isPast = dateIso < todayIso || (dateIso === todayIso && endTime < nowHhmm);
      const hasDelivery = tWeekCovered.some(
        (w) => w.timetable_entry_id === e.id && w.covered_date === dateIso
      );
      if (isPast && !hasDelivery) notRecorded += 1;
    }

    const plansCount = tWeekPlans.length;
    const preparedPercent =
      scheduled > 0 ? Math.min(100, Math.round((plansCount / scheduled) * 100)) : 0;
    const awaitingReview = allPlans.filter(
      (p) => p.teacher_id === tid && p.status === 'SUBMITTED'
    ).length;
    const behindPlan = coverageGaps.filter((g) => g.teacher_id === tid).length;

    return {
      teacher_id: tid,
      teacher_name: prof ? `${prof.first_name} ${prof.last_name}`.trim() : 'Teacher',
      teacher_email: prof?.email ?? '',
      scheduled,
      plans: plansCount,
      prepared_percent: preparedPercent,
      recorded: tWeekCovered.length,
      not_recorded: notRecorded,
      awaiting_review: awaitingReview,
      behind_plan: behindPlan,
    };
  });

  const totalScheduled = teacherRows.reduce((s, r) => s + r.scheduled, 0);
  const totalPrepared = teacherRows.reduce((s, r) => s + r.plans, 0);
  const reviewQueue = allPlans
    .filter(
      (p) =>
        p.status === 'SUBMITTED' &&
        (!params.filterTeacherId || p.teacher_id === params.filterTeacherId)
    )
    .sort((a, b) => a.plan_date.localeCompare(b.plan_date));

  const latestPlans = allPlans
    .filter((p) => !params.filterTeacherId || p.teacher_id === params.filterTeacherId)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 12);

  return {
    week_start: weekStart,
    week_end: weekEnd,
    total_scheduled: totalScheduled,
    total_prepared: totalPrepared,
    prepared_percent:
      totalScheduled > 0 ? Math.min(100, Math.round((totalPrepared / totalScheduled) * 100)) : 0,
    awaiting_review_count: reviewQueue.length,
    not_recorded_count: teacherRows.reduce((s, r) => s + r.not_recorded, 0),
    coverage_behind_count: coverageGaps.filter(
      (g) => !params.filterTeacherId || g.teacher_id === params.filterTeacherId
    ).length,
    teachers: teacherRows,
    review_queue: reviewQueue,
    coverage_gaps: coverageGaps.filter(
      (g) => !params.filterTeacherId || g.teacher_id === params.filterTeacherId
    ),
    latest_plans: latestPlans,
  };
}

// -----------------------------------------------------------------------------
// Teacher Teaching Notes & Resource Sharing
// -----------------------------------------------------------------------------

export async function listTeachingNotes(params: {
  schoolId: string;
  teacherId?: string;
}): Promise<TeachingNote[]> {
  let q = supabase
    .from('teaching_notes')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .order('created_at', { ascending: false });
  if (params.teacherId) q = q.eq('teacher_id', params.teacherId);

  const [notesRes, classesRes, subjRes, profRes] = await Promise.all([
    q,
    supabase.from('classrooms').select('id, name').eq('tenant_id', params.schoolId),
    supabase.from('subjects').select('id, name').eq('tenant_id', params.schoolId),
    supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', params.schoolId),
  ]);

  const classMap = new Map(
    ((classesRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
  );
  const subjMap = new Map(
    ((subjRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name])
  );
  const profMap = new Map(
    ((profRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map(
      (p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]
    )
  );

  return ((notesRes.data ?? []) as TeachingNote[]).map((n) => ({
    ...n,
    teacher_name: profMap.get(n.teacher_id) ?? 'Teacher',
    classroom_name: n.classroom_id ? classMap.get(n.classroom_id) ?? null : null,
    subject_name: n.subject_id ? subjMap.get(n.subject_id) ?? null : null,
  }));
}

export async function createTeachingNote(params: {
  schoolId: string;
  branchId?: string | null;
  teacherId: string;
  classroomId?: string | null;
  subjectId?: string | null;
  title: string;
  body: string;
  resourceUrl?: string | null;
}): Promise<TeachingNote> {
  if (!params.title.trim()) fail('Note title is required.');
  if (!params.body.trim()) fail('Note content is required.');
  const cleanUrl = params.resourceUrl?.trim() || null;
  if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
    fail('Resource link must start with http:// or https://.');
  }
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('teaching_notes')
    .insert({
      tenant_id: params.schoolId,
      branch_id: params.branchId ?? null,
      teacher_id: params.teacherId,
      classroom_id: params.classroomId || null,
      subject_id: params.subjectId || null,
      title: params.title.trim(),
      body: params.body.trim(),
      resource_url: cleanUrl,
      published: true,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select()
    .single();
  if (error) fail(error.message);
  return data as TeachingNote;
}

export async function deleteTeachingNote(params: {
  schoolId: string;
  noteId: string;
  teacherId: string;
}): Promise<void> {
  const { error } = await supabase
    .from('teaching_notes')
    .delete()
    .eq('tenant_id', params.schoolId)
    .eq('id', params.noteId)
    .eq('teacher_id', params.teacherId);
  if (error) fail(error.message);
}

// -----------------------------------------------------------------------------
// Multi-Class Exam Session Wizard
// -----------------------------------------------------------------------------

export async function listExamSessions(schoolId: string): Promise<ExamSession[]> {
  const { data } = await supabase
    .from('exam_sessions')
    .select('*')
    .eq('tenant_id', schoolId)
    .order('created_at', { ascending: false });
  return (data ?? []) as ExamSession[];
}

export async function listExamSessionSetupOptions(schoolId: string): Promise<{
  terms: Array<{ id: string; name: string; start_date: string; end_date: string; is_current: boolean }>;
  gradingScales: Array<{ id: string; name: string; is_default: boolean }>;
  rubricScales: RubricScale[];
}> {
  const [termsRes, scalesRes, rubricScales] = await Promise.all([
    supabase
      .from('academic_terms')
      .select('id, name, start_date, end_date, is_current')
      .eq('tenant_id', schoolId)
      .order('start_date', { ascending: true }),
    supabase
      .from('grading_scales')
      .select('id, name, is_default')
      .eq('tenant_id', schoolId)
      .order('name', { ascending: true }),
    listRubricScales(schoolId).catch(() => [] as RubricScale[]),
  ]);
  return {
    terms: (termsRes.data ?? []) as Array<{
      id: string;
      name: string;
      start_date: string;
      end_date: string;
      is_current: boolean;
    }>,
    gradingScales: (scalesRes.data ?? []) as Array<{ id: string; name: string; is_default: boolean }>,
    rubricScales,
  };
}

export async function createExamSessionWithPapers(params: {
  schoolId: string;
  branchId?: string | null;
  academicTermId?: string | null;
  createdBy: string;
  title: string;
  templateKey: string;
  totalMarks: number;
  passMark: number;
  gradingScaleId?: string | null;
  assessmentMode?: AssessmentMode;
  rubricScaleId?: string | null;
  startDate: string;
  endDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  examDays: string[];
  classroomIds: string[];
  papers: Array<{
    classroomId: string;
    subjectId: string;
    paperTitle: string;
    maxScore: number;
    weightPercent: number;
    examDate: string;
    examTime?: string | null;
  }>;
}): Promise<{ session: ExamSession; createdAssessmentCount: number }> {
  if (!params.title.trim()) fail('Exam session name is required.');
  if (!params.startDate || !params.endDate || params.endDate < params.startDate) {
    fail('End date must be on or after the start date.');
  }
  if (!Number.isFinite(params.totalMarks) || params.totalMarks <= 0) {
    fail('Total marks must be greater than zero.');
  }
  if (!Number.isFinite(params.passMark) || params.passMark < 0 || params.passMark > params.totalMarks) {
    fail('Pass mark must be between 0 and total marks.');
  }
  if (params.classroomIds.length === 0) fail('Select at least one class stream.');
  if (params.papers.length === 0) fail('Add at least one exam paper.');

  const typeMap: Record<string, AssessmentType> = {
    CAT: 'CAT',
    QUIZ: 'QUIZ',
    ASSIGNMENT: 'ASSIGNMENT',
    PRACTICAL: 'PRACTICAL',
    PROJECT: 'PROJECT',
    MID_TERM: 'CAT',
    END_OF_TERM: 'EXAM',
    MOCK: 'EXAM',
    KCSE_TRIAL: 'EXAM',
  };
  const mappedType: AssessmentType = typeMap[params.templateKey] ?? 'EXAM';
  const nowIso = new Date().toISOString();

  const rawScale = params.gradingScaleId ?? null;
  const isRubricSelected =
    params.assessmentMode === 'RUBRIC' ||
    rawScale === 'CBC_RUBRIC' ||
    Boolean(rawScale && rawScale.startsWith('RUBRIC::'));

  let resolvedMode: AssessmentMode = isRubricSelected ? 'RUBRIC' : 'NUMERIC';
  let resolvedRubricScaleId: string | null = params.rubricScaleId ?? null;
  let rubricMaxScore = 4;

  if (isRubricSelected) {
    if (!resolvedRubricScaleId && rawScale?.startsWith('RUBRIC::')) {
      resolvedRubricScaleId = rawScale.slice('RUBRIC::'.length) || null;
    }
    const scales = await listRubricScales(params.schoolId).catch(() => [] as RubricScale[]);
    const matchedScale = resolvedRubricScaleId
      ? scales.find((s) => s.id === resolvedRubricScaleId)
      : scales[0];
    if (matchedScale) {
      resolvedRubricScaleId = matchedScale.id;
      const topScore = Math.max(
        1,
        ...(matchedScale.levels ?? []).map((lv) => Number(lv.points || 0))
      );
      rubricMaxScore = topScore > 0 ? topScore : 4;
    } else if (!resolvedRubricScaleId) {
      resolvedMode = 'RUBRIC';
    }
  }

  const normalizedTermId =
    params.academicTermId && params.academicTermId !== 'NONE' ? params.academicTermId : null;

  const { data: sessionData, error: sessionErr } = await supabase
    .from('exam_sessions')
    .insert({
      tenant_id: params.schoolId,
      branch_id: params.branchId ?? null,
      academic_term_id: normalizedTermId,
      title: params.title.trim(),
      template_key: params.templateKey,
      total_marks: params.totalMarks,
      pass_mark: params.passMark,
      grading_scale_id: rawScale,
      start_date: params.startDate,
      end_date: params.endDate,
      daily_start_time: params.dailyStartTime || '08:00',
      daily_end_time: params.dailyEndTime || '16:00',
      exam_days: params.examDays,
      classroom_ids: params.classroomIds,
      created_by: params.createdBy,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select()
    .single();
  if (sessionErr) fail(sessionErr.message);
  const session = sessionData as ExamSession;

  let createdAssessmentCount = 0;
  for (const paper of params.papers) {
    const { error: aErr } = await supabase.from('assessments').insert({
      tenant_id: params.schoolId,
      branch_id: params.branchId ?? null,
      academic_term_id: normalizedTermId,
      exam_session_id: session.id,
      classroom_id: paper.classroomId,
      subject_id: paper.subjectId,
      title: `${params.title.trim()} — ${paper.paperTitle.trim()}`,
      type: mappedType,
      mode: resolvedMode,
      rubric_scale_id: resolvedMode === 'RUBRIC' ? resolvedRubricScaleId : null,
      status: 'OPEN',
      version: 1,
      max_score:
        resolvedMode === 'RUBRIC'
          ? rubricMaxScore
          : paper.maxScore > 0
            ? paper.maxScore
            : params.totalMarks,
      weight_percent: paper.weightPercent > 0 ? paper.weightPercent : 20,
      due_date: paper.examDate || params.endDate,
      exam_time: paper.examTime?.trim() || params.dailyStartTime || null,
      published: true,
      created_by: params.createdBy,
      created_at: nowIso,
      updated_at: nowIso,
    });
    if (aErr) fail(aErr.message);
    createdAssessmentCount += 1;
  }

  await writeAuditLog({
    schoolId: params.schoolId,
    branchId: params.branchId ?? null,
    actorId: params.createdBy,
    action: 'EXAM_SESSION_CREATED',
    entityType: 'exam_session',
    entityId: session.id,
    newValues: {
      title: session.title,
      academic_term_id: normalizedTermId,
      mode: resolvedMode,
      classroom_count: params.classroomIds.length,
      papers_created: createdAssessmentCount,
    },
  });

  return { session, createdAssessmentCount };
}
