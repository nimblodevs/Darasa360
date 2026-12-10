import { supabase } from '@/lib/supabase';
import { getLibrarySummary, listLibraryLoans } from '@/lib/libraryApi';
import type {
  Assessment,
  AssessmentScore,
  AssessmentType,
  AssignmentStatus,
  AssignmentSubmission,
  AttendanceStatus,
  ChildAssignmentItem,
  ChildGradeSummaryItem,
  ClassAssignment,
  GradeBoundary,
  ParentChildAcademicSnapshot,
  PortalAnnouncement,
  PortalAnnouncementAudience,
  Student,
  StudentAttendanceRecord,
  StudentBehaviorCategory,
  StudentBehaviorNote,
  StudentPortalSnapshot,
  TeacherClassRoster,
  TeachingNote,
} from '@/types/types';

function fail(message: string): never {
  throw new Error(message);
}

const LOCAL_FALLBACK_PREFIX = 'darasa_portals_v1_';

function readLocalFallback<T>(key: string, defaultVal: T): T {
  try {
    const raw = localStorage.getItem(LOCAL_FALLBACK_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : defaultVal;
  } catch {
    return defaultVal;
  }
}

function writeLocalFallback<T>(key: string, value: T): void {
  try {
    localStorage.setItem(LOCAL_FALLBACK_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

function computeGradeSymbol(percent: number | null, boundaries: GradeBoundary[]): string | null {
  if (percent === null || Number.isNaN(percent)) return null;
  if (boundaries.length === 0) {
    if (percent >= 90) return 'A*';
    if (percent >= 80) return 'A';
    if (percent >= 70) return 'B';
    if (percent >= 60) return 'C';
    if (percent >= 50) return 'D';
    return 'E';
  }
  const sorted = [...boundaries].sort((a, b) => Number(b.min_score) - Number(a.min_score));
  const match = sorted.find(
    (b) => percent >= Number(b.min_score) && percent <= Number(b.max_score)
  );
  if (match) return match.symbol;
  if (percent >= Number(sorted[0].min_score)) return sorted[0].symbol;
  return sorted[sorted.length - 1]?.symbol ?? null;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-' + Math.random().toString(16).slice(2, 14).padStart(12, '0');
}

async function safeQuery<T>(
  queryPromise: PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<{ rows: T[]; missingTable: boolean }> {
  try {
    const { data, error } = await queryPromise;
    if (error) {
      if (
        error.message.includes('does not exist') ||
        error.message.includes('schema cache') ||
        error.message.includes('relation')
      ) {
        return { rows: [], missingTable: true };
      }
      return { rows: [], missingTable: false };
    }
    return { rows: (data ?? []) as T[], missingTable: false };
  } catch {
    return { rows: [], missingTable: true };
  }
}

export async function fetchMyStudentProfile(userId: string): Promise<Student | null> {
  const { data, error } = await supabase
    .from('students')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return null;
  return (data as Student | null) ?? null;
}

export async function fetchPreviewStudentForTenant(schoolId: string): Promise<Student | null> {
  const { data, error } = await supabase
    .from('students')
    .select('*')
    .eq('tenant_id', schoolId)
    .eq('status', 'ACTIVE')
    .order('admission_number', { ascending: true })
    .limit(1);
  if (error || !data || data.length === 0) return null;
  return data[0] as Student;
}

// -----------------------------------------------------------------------------
// Teacher Class Rosters & Scoped Teaching Context
// -----------------------------------------------------------------------------

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  const prefix = digits.startsWith('+') ? digits.slice(0, 4) : digits.slice(0, 2);
  const tail = digits.slice(-4);
  return `${prefix} *** ${tail}`;
}

export async function fetchTeacherClassRosters(params: {
  schoolId: string;
  teacherId: string;
  includeAllForAdmin?: boolean;
}): Promise<TeacherClassRoster[]> {
  const { schoolId, teacherId, includeAllForAdmin = false } = params;
  const todayIso = new Date().toISOString().slice(0, 10);
  const [
    allocsRes,
    entriesRes,
    classroomsRes,
    gradesRes,
    branchesRes,
    subjectsRes,
    enrollmentsRes,
    studentsRes,
    gsRes,
    guardiansRes,
    subsRes,
    boardingRes,
    roleAssignRes,
  ] = await Promise.all([
    supabase.from('subject_allocations').select('*').eq('tenant_id', schoolId).limit(500),
    supabase.from('timetable_entries').select('*').eq('tenant_id', schoolId).limit(1500),
    supabase.from('classrooms').select('*').eq('tenant_id', schoolId).limit(200),
    supabase.from('grade_levels').select('*').eq('tenant_id', schoolId).limit(200),
    supabase.from('branches').select('id, name').eq('tenant_id', schoolId).limit(100),
    supabase.from('subjects').select('*').eq('tenant_id', schoolId).limit(300),
    supabase.from('enrollments').select('*').eq('tenant_id', schoolId).eq('is_active', true).limit(1000),
    supabase.from('students').select('*').eq('tenant_id', schoolId).limit(1000),
    supabase.from('guardian_students').select('*').eq('tenant_id', schoolId).limit(1500),
    supabase.from('guardians').select('*').eq('tenant_id', schoolId).limit(1000),
    safeQuery<{ timetable_entry_id: string; cover_teacher_id: string; date: string; status: string }>(
      supabase
        .from('timetable_substitutions')
        .select('timetable_entry_id, cover_teacher_id, date, status')
        .eq('tenant_id', schoolId)
        .eq('date', todayIso)
        .eq('status', 'ASSIGNED')
    ),
    safeQuery<{ student_id: string; status: string }>(
      supabase
        .from('boarding_bed_allocations')
        .select('student_id, status')
        .eq('tenant_id', schoolId)
        .eq('status', 'ACTIVE')
    ),
    safeQuery<{ role: string; stream_id: string | null; end_date: string | null }>(
      supabase
        .from('staff_role_assignments')
        .select('role, stream_id, end_date')
        .eq('tenant_id', schoolId)
        .eq('staff_id', teacherId)
    ),
  ]);

  const allocations = (allocsRes.data ?? []) as Array<{
    stream_id: string;
    subject_id: string;
    teacher_id: string;
    lessons_per_week: number;
  }>;
  const entries = (entriesRes.data ?? []) as Array<{
    id: string;
    stream_id: string;
    subject_id: string;
    teacher_id: string;
  }>;
  const classrooms = (classroomsRes.data ?? []) as Array<{
    id: string;
    branch_id: string;
    grade_level_id: string;
    name: string;
    capacity: number;
    class_teacher_id?: string | null;
  }>;
  const gradeMap = new Map(
    ((gradesRes.data ?? []) as Array<{ id: string; name: string }>).map((g) => [g.id, g.name])
  );
  const branchMap = new Map(
    ((branchesRes.data ?? []) as Array<{ id: string; name: string }>).map((b) => [b.id, b.name])
  );
  const subjectMap = new Map(
    ((subjectsRes.data ?? []) as Array<{ id: string; name: string; code: string }>).map((s) => [s.id, s])
  );
  const studentMap = new Map(
    ((studentsRes.data ?? []) as Student[]).map((s) => [s.id, s])
  );
  const guardianMap = new Map(
    ((guardiansRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string; phone: string }>).map(
      (g) => [g.id, g]
    )
  );
  const boardingStudentSet = new Set(boardingRes.rows.map((b) => b.student_id));
  const classTeacherStreams = new Set(
    roleAssignRes.rows
      .filter((r) => !r.end_date && r.role === 'CLASS_TEACHER' && r.stream_id)
      .map((r) => r.stream_id as string)
  );
  classrooms.forEach((c) => {
    if (c.class_teacher_id === teacherId) classTeacherStreams.add(c.id);
  });
  const coverEntryIds = new Set(
    subsRes.rows.filter((s) => s.cover_teacher_id === teacherId).map((s) => s.timetable_entry_id)
  );

  const primaryGuardianByStudent = new Map<string, { name: string; phone: string }>();
  for (const link of (gsRes.data ?? []) as Array<{
    student_id: string;
    guardian_id: string;
    is_primary: boolean;
    access_revoked_at: string | null;
  }>) {
    if (link.access_revoked_at) continue;
    const g = guardianMap.get(link.guardian_id);
    if (!g) continue;
    if (!primaryGuardianByStudent.has(link.student_id) || link.is_primary) {
      primaryGuardianByStudent.set(link.student_id, {
        name: `${g.first_name} ${g.last_name}`.trim(),
        phone: g.phone,
      });
    }
  }

  // Determine classrooms taught or covered by this teacher
  const classroomSubjectsMap = new Map<
    string,
    Map<string, { subject_id: string; subject_name: string; subject_code: string; lessons_per_week: number }>
  >();

  for (const a of allocations) {
    if (!includeAllForAdmin && a.teacher_id !== teacherId) continue;
    const subj = subjectMap.get(a.subject_id);
    if (!subj) continue;
    const bucket = classroomSubjectsMap.get(a.stream_id) ?? new Map();
    bucket.set(a.subject_id, {
      subject_id: subj.id,
      subject_name: subj.name,
      subject_code: subj.code,
      lessons_per_week: Number(a.lessons_per_week ?? 1),
    });
    classroomSubjectsMap.set(a.stream_id, bucket);
  }

  for (const e of entries) {
    if (!includeAllForAdmin && e.teacher_id !== teacherId && !coverEntryIds.has(e.id)) continue;
    const subj = subjectMap.get(e.subject_id);
    if (!subj) continue;
    const bucket = classroomSubjectsMap.get(e.stream_id) ?? new Map();
    if (!bucket.has(subj.id)) {
      bucket.set(subj.id, {
        subject_id: subj.id,
        subject_name: subj.name,
        subject_code: subj.code,
        lessons_per_week: 1,
      });
    }
    classroomSubjectsMap.set(e.stream_id, bucket);
  }

  const targetClassrooms =
    classroomSubjectsMap.size > 0 || classTeacherStreams.size > 0
      ? classrooms.filter((c) => classroomSubjectsMap.has(c.id) || classTeacherStreams.has(c.id))
      : includeAllForAdmin
        ? classrooms
        : [];

  const enrollments = (enrollmentsRes.data ?? []) as Array<{
    classroom_id: string | null;
    student_id: string;
  }>;

  return targetClassrooms
    .map((c) => {
      const classEnrollments = enrollments.filter((e) => e.classroom_id === c.id);
      const students = classEnrollments
        .map((e) => {
          const st = studentMap.get(e.student_id);
          if (!st) return null;
          const g = primaryGuardianByStudent.get(st.id);
          const sensitive = ((st as unknown as { sensitive_data?: Record<string, unknown> }).sensitive_data ?? {}) as Record<string, unknown>;
          const hasAllergyAlert = Boolean(sensitive.allergy_alert || sensitive.medical_alert || sensitive.allergies);
          const hasWelfareFlag = Boolean(sensitive.welfare_flag || sensitive.pastoral_watch);
          const flags: string[] = [];
          if (boardingStudentSet.has(st.id)) flags.push('Boarder');
          if (hasAllergyAlert) flags.push('Allergy Alert');
          if (hasWelfareFlag) flags.push('Welfare Watch');
          return {
            student_id: st.id,
            admission_number: st.admission_number,
            first_name: st.first_name,
            last_name: st.last_name,
            gender: st.gender,
            status: st.status,
            primary_guardian_name: g?.name ?? null,
            primary_guardian_phone: g?.phone ?? null,
            masked_guardian_phone: maskPhone(g?.phone),
            flags,
            has_allergy_alert: hasAllergyAlert,
            has_welfare_flag: hasWelfareFlag,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.first_name.localeCompare(b.first_name));

      const subjects = Array.from(classroomSubjectsMap.get(c.id)?.values() ?? []).sort((a, b) =>
        a.subject_name.localeCompare(b.subject_name)
      );

      return {
        classroom_id: c.id,
        classroom_name: c.name,
        grade_level_name: gradeMap.get(c.grade_level_id) ?? 'Grade',
        branch_id: c.branch_id,
        branch_name: branchMap.get(c.branch_id) ?? 'Campus',
        capacity: c.capacity,
        is_class_teacher: includeAllForAdmin || classTeacherStreams.has(c.id),
        subjects,
        students,
      };
    })
    .sort((a, b) => a.classroom_name.localeCompare(b.classroom_name));
}

// -----------------------------------------------------------------------------
// Daily Attendance Register
// -----------------------------------------------------------------------------

export async function fetchClassroomAttendance(params: {
  schoolId: string;
  classroomId: string;
  date?: string;
}): Promise<StudentAttendanceRecord[]> {
  const { schoolId, classroomId, date } = params;
  const query = supabase
    .from('student_attendance')
    .select('*')
    .eq('tenant_id', schoolId)
    .eq('classroom_id', classroomId);

  const { rows, missingTable } = await safeQuery<StudentAttendanceRecord>(
    date
      ? query.eq('attendance_date', date).order('created_at', { ascending: false })
      : query.order('attendance_date', { ascending: false }).limit(200)
  );

  let records = rows;
  if (missingTable) {
    records = readLocalFallback<StudentAttendanceRecord[]>(`attendance_${schoolId}`, []).filter(
      (r) => r.classroom_id === classroomId && (!date || r.attendance_date === date)
    );
  }

  const [studentsRes, classroomsRes] = await Promise.all([
    supabase.from('students').select('id, first_name, last_name, admission_number').eq('tenant_id', schoolId),
    supabase.from('classrooms').select('id, name').eq('tenant_id', schoolId),
  ]);

  const studentMap = new Map(
    ((studentsRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string; admission_number: string }>).map(
      (s) => [s.id, s]
    )
  );
  const classroomMap = new Map(
    ((classroomsRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
  );

  return records.map((r) => {
    const s = studentMap.get(r.student_id);
    return {
      ...r,
      classroom_name: classroomMap.get(r.classroom_id) ?? 'Class',
      student_name: s ? `${s.first_name} ${s.last_name}`.trim() : 'Student',
      admission_number: s?.admission_number ?? '',
    };
  });
}

export async function saveClassroomAttendanceBatch(params: {
  schoolId: string;
  branchId: string | null;
  academicTermId?: string | null;
  classroomId: string;
  attendanceDate: string;
  recordedBy: string;
  entries: Array<{
    student_id: string;
    status: AttendanceStatus;
    remarks?: string | null;
  }>;
}): Promise<void> {
  if (!params.classroomId || !params.attendanceDate || params.entries.length === 0) {
    fail('Classroom, date, and at least one student mark are required.');
  }

  const nowIso = new Date().toISOString();
  const payload = params.entries.map((entry) => ({
    tenant_id: params.schoolId,
    branch_id: params.branchId,
    academic_term_id: params.academicTermId ?? null,
    classroom_id: params.classroomId,
    student_id: entry.student_id,
    attendance_date: params.attendanceDate,
    status: entry.status,
    remarks: entry.remarks?.trim() || null,
    recorded_by: params.recordedBy,
    updated_at: nowIso,
  }));

  const { error } = await supabase
    .from('student_attendance')
    .upsert(payload, { onConflict: 'tenant_id,classroom_id,student_id,attendance_date' });

  if (error) {
    if (error.message.includes('does not exist') || error.message.includes('schema cache')) {
      const existing = readLocalFallback<StudentAttendanceRecord[]>(
        `attendance_${params.schoolId}`,
        []
      );
      const next = [...existing];
      for (const item of payload) {
        const idx = next.findIndex(
          (r) =>
            r.classroom_id === item.classroom_id &&
            r.student_id === item.student_id &&
            r.attendance_date === item.attendance_date
        );
        const full: StudentAttendanceRecord = {
          id: idx >= 0 ? next[idx].id : makeUuid(),
          ...item,
          created_at: idx >= 0 ? next[idx].created_at : nowIso,
        };
        if (idx >= 0) next[idx] = full;
        else next.unshift(full);
      }
      writeLocalFallback(`attendance_${params.schoolId}`, next);
      return;
    }
    fail(error.message);
  }
}

// -----------------------------------------------------------------------------
// Assessments, Gradebook & Assignments
// -----------------------------------------------------------------------------

export async function listAssessments(params: {
  schoolId: string;
  classroomId?: string;
  subjectId?: string;
}): Promise<Assessment[]> {
  let q = supabase
    .from('assessments')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .order('created_at', { ascending: false });
  if (params.classroomId) q = q.eq('classroom_id', params.classroomId);
  if (params.subjectId) q = q.eq('subject_id', params.subjectId);

  const { rows, missingTable } = await safeQuery<Assessment>(q.limit(300));
  const raw = missingTable
    ? readLocalFallback<Assessment[]>(`assessments_${params.schoolId}`, []).filter(
        (a) =>
          (!params.classroomId || a.classroom_id === params.classroomId) &&
          (!params.subjectId || a.subject_id === params.subjectId)
      )
    : rows;

  const [classroomsRes, subjectsRes] = await Promise.all([
    supabase.from('classrooms').select('id, name').eq('tenant_id', params.schoolId),
    supabase.from('subjects').select('id, name, code').eq('tenant_id', params.schoolId),
  ]);

  const classMap = new Map(
    ((classroomsRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
  );
  const subjectMap = new Map(
    ((subjectsRes.data ?? []) as Array<{ id: string; name: string; code: string }>).map((s) => [s.id, s])
  );

  return raw.map((a) => {
    const subj = subjectMap.get(a.subject_id);
    return {
      ...a,
      max_score: Number(a.max_score),
      weight_percent: Number(a.weight_percent),
      classroom_name: classMap.get(a.classroom_id) ?? 'Class',
      subject_name: subj?.name ?? 'Subject',
      subject_code: subj?.code ?? '',
    };
  });
}

export async function createAssessment(params: {
  schoolId: string;
  branchId: string | null;
  academicTermId?: string | null;
  classroomId: string;
  subjectId: string;
  title: string;
  type: AssessmentType;
  maxScore: number;
  weightPercent: number;
  dueDate?: string | null;
  createdBy: string;
}): Promise<Assessment> {
  if (!params.title.trim()) fail('Assessment title is required.');
  if (params.maxScore <= 0) fail('Maximum score must be greater than zero.');

  const nowIso = new Date().toISOString();
  const row = {
    tenant_id: params.schoolId,
    branch_id: params.branchId,
    academic_term_id: params.academicTermId ?? null,
    classroom_id: params.classroomId,
    subject_id: params.subjectId,
    title: params.title.trim(),
    type: params.type,
    max_score: params.maxScore,
    weight_percent: params.weightPercent,
    due_date: params.dueDate || null,
    published: true,
    created_by: params.createdBy,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const { data, error } = await supabase.from('assessments').insert(row).select().single();
  if (error) {
    if (error.message.includes('does not exist') || error.message.includes('schema cache')) {
      const created: Assessment = { id: makeUuid(), ...row };
      const list = readLocalFallback<Assessment[]>(`assessments_${params.schoolId}`, []);
      writeLocalFallback(`assessments_${params.schoolId}`, [created, ...list]);
      return created;
    }
    fail(error.message);
  }
  return data as Assessment;
}

export async function listAssessmentScores(params: {
  schoolId: string;
  assessmentId: string;
}): Promise<AssessmentScore[]> {
  const { rows, missingTable } = await safeQuery<AssessmentScore>(
    supabase
      .from('assessment_scores')
      .select('*')
      .eq('tenant_id', params.schoolId)
      .eq('assessment_id', params.assessmentId)
  );
  const raw = missingTable
    ? readLocalFallback<AssessmentScore[]>(`scores_${params.schoolId}`, []).filter(
        (s) => s.assessment_id === params.assessmentId
      )
    : rows;

  const { data: students } = await supabase
    .from('students')
    .select('id, first_name, last_name, admission_number')
    .eq('tenant_id', params.schoolId);

  const studentMap = new Map(
    ((students ?? []) as Array<{ id: string; first_name: string; last_name: string; admission_number: string }>).map(
      (s) => [s.id, s]
    )
  );

  return raw.map((r) => {
    const s = studentMap.get(r.student_id);
    return {
      ...r,
      score: r.score !== null && r.score !== undefined ? Number(r.score) : null,
      student_name: s ? `${s.first_name} ${s.last_name}`.trim() : 'Student',
      admission_number: s?.admission_number ?? '',
    };
  });
}

export async function saveAssessmentScoresBatch(params: {
  schoolId: string;
  assessment: Pick<Assessment, 'id' | 'max_score'>;
  gradedBy: string;
  entries: Array<{
    student_id: string;
    score: number | null;
    remarks?: string | null;
  }>;
}): Promise<void> {
  for (const entry of params.entries) {
    if (entry.score !== null && entry.score !== undefined) {
      const n = Number(entry.score);
      if (Number.isNaN(n) || n < 0 || n > params.assessment.max_score) {
        fail(`Score must be between 0 and ${params.assessment.max_score} (cannot silently clamp invalid marks).`);
      }
    }
  }

  const { data: boundariesData } = await supabase
    .from('grade_boundaries')
    .select('*')
    .eq('tenant_id', params.schoolId);
  const boundaries = (boundariesData ?? []) as GradeBoundary[];
  const nowIso = new Date().toISOString();

  const payload = params.entries.map((entry) => {
    const score =
      entry.score !== null && entry.score !== undefined ? Math.round(Number(entry.score) * 100) / 100 : null;
    const pct = score !== null ? (score / params.assessment.max_score) * 100 : null;
    return {
      tenant_id: params.schoolId,
      assessment_id: params.assessment.id,
      student_id: entry.student_id,
      score,
      status: 'SCORED' as const,
      grade_symbol: computeGradeSymbol(pct, boundaries),
      remarks: entry.remarks?.trim() || null,
      graded_by: params.gradedBy,
      graded_at: nowIso,
      updated_at: nowIso,
    };
  });

  const { error } = await supabase
    .from('assessment_scores')
    .upsert(payload, { onConflict: 'assessment_id,student_id' });

  if (error) {
    if (error.message.includes('does not exist') || error.message.includes('schema cache')) {
      const existing = readLocalFallback<AssessmentScore[]>(`scores_${params.schoolId}`, []);
      const next = [...existing];
      for (const item of payload) {
        const idx = next.findIndex(
          (r) => r.assessment_id === item.assessment_id && r.student_id === item.student_id
        );
        const full: AssessmentScore = {
          id: idx >= 0 ? next[idx].id : makeUuid(),
          ...item,
          version: idx >= 0 ? (next[idx].version ?? 1) + 1 : 1,
        };
        if (idx >= 0) next[idx] = full;
        else next.push(full);
      }
      writeLocalFallback(`scores_${params.schoolId}`, next);
      return;
    }
    fail(error.message);
  }
}

export async function listClassAssignments(params: {
  schoolId: string;
  classroomId?: string;
}): Promise<ClassAssignment[]> {
  let q = supabase
    .from('class_assignments')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .order('due_date', { ascending: true });
  if (params.classroomId) q = q.eq('classroom_id', params.classroomId);

  const { rows, missingTable } = await safeQuery<ClassAssignment>(q.limit(300));
  const raw = missingTable
    ? readLocalFallback<ClassAssignment[]>(`assignments_${params.schoolId}`, []).filter(
        (a) => !params.classroomId || a.classroom_id === params.classroomId
      )
    : rows;

  const [classroomsRes, subjectsRes, profilesRes] = await Promise.all([
    supabase.from('classrooms').select('id, name').eq('tenant_id', params.schoolId),
    supabase.from('subjects').select('id, name').eq('tenant_id', params.schoolId),
    supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', params.schoolId),
  ]);

  const classMap = new Map(
    ((classroomsRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
  );
  const subjectMap = new Map(
    ((subjectsRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name])
  );
  const profileMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map((p) => [
      p.id,
      `${p.first_name} ${p.last_name}`.trim(),
    ])
  );

  return raw.map((a) => ({
    ...a,
    classroom_name: classMap.get(a.classroom_id) ?? 'Class',
    subject_name: subjectMap.get(a.subject_id) ?? 'Subject',
    teacher_name: a.created_by ? profileMap.get(a.created_by) ?? 'Teacher' : 'Teacher',
  }));
}

export async function createClassAssignment(params: {
  schoolId: string;
  branchId: string | null;
  classroomId: string;
  subjectId: string;
  title: string;
  instructions: string;
  dueDate: string;
  createdBy: string;
}): Promise<ClassAssignment> {
  if (!params.title.trim() || !params.dueDate) {
    fail('Assignment title and due date are required.');
  }
  const nowIso = new Date().toISOString();
  const row = {
    tenant_id: params.schoolId,
    branch_id: params.branchId,
    academic_term_id: null,
    classroom_id: params.classroomId,
    subject_id: params.subjectId,
    title: params.title.trim(),
    instructions: params.instructions.trim(),
    due_date: params.dueDate,
    status: 'ACTIVE' as AssignmentStatus,
    created_by: params.createdBy,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const { data, error } = await supabase.from('class_assignments').insert(row).select().single();
  if (error) {
    if (error.message.includes('does not exist') || error.message.includes('schema cache')) {
      const created: ClassAssignment = { id: makeUuid(), ...row };
      const list = readLocalFallback<ClassAssignment[]>(`assignments_${params.schoolId}`, []);
      writeLocalFallback(`assignments_${params.schoolId}`, [created, ...list]);
      return created;
    }
    fail(error.message);
  }
  return data as ClassAssignment;
}

export async function submitStudentAssignment(params: {
  schoolId: string;
  assignmentId: string;
  studentId: string;
  submissionNote: string;
}): Promise<AssignmentSubmission> {
  if (!params.submissionNote.trim()) {
    fail('Please enter a brief submission note or response summary.');
  }
  const nowIso = new Date().toISOString();
  const payload = {
    tenant_id: params.schoolId,
    assignment_id: params.assignmentId,
    student_id: params.studentId,
    status: 'SUBMITTED' as const,
    submission_note: params.submissionNote.trim(),
    submitted_at: nowIso,
    teacher_feedback: null,
    updated_at: nowIso,
  };

  const { data, error } = await supabase
    .from('assignment_submissions')
    .upsert(payload, { onConflict: 'assignment_id,student_id' })
    .select()
    .single();

  if (error) {
    if (error.message.includes('does not exist') || error.message.includes('schema cache')) {
      const existing = readLocalFallback<AssignmentSubmission[]>(
        `submissions_${params.schoolId}`,
        []
      );
      const idx = existing.findIndex(
        (s) => s.assignment_id === params.assignmentId && s.student_id === params.studentId
      );
      const record: AssignmentSubmission = {
        id: idx >= 0 ? existing[idx].id : makeUuid(),
        ...payload,
      };
      if (idx >= 0) existing[idx] = record;
      else existing.unshift(record);
      writeLocalFallback(`submissions_${params.schoolId}`, existing);
      return record;
    }
    fail(error.message);
  }
  return data as AssignmentSubmission;
}

export async function listAssignmentSubmissions(params: {
  schoolId: string;
  assignmentId: string;
}): Promise<AssignmentSubmission[]> {
  const { rows, missingTable } = await safeQuery<AssignmentSubmission>(
    supabase
      .from('assignment_submissions')
      .select('*')
      .eq('tenant_id', params.schoolId)
      .eq('assignment_id', params.assignmentId)
      .order('updated_at', { ascending: false })
  );
  const raw = missingTable
    ? readLocalFallback<AssignmentSubmission[]>(`submissions_${params.schoolId}`, []).filter(
        (s) => s.assignment_id === params.assignmentId
      )
    : rows;

  const { data: students } = await supabase
    .from('students')
    .select('id, first_name, last_name')
    .eq('tenant_id', params.schoolId);
  const studentMap = new Map(
    ((students ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map((s) => [
      s.id,
      `${s.first_name} ${s.last_name}`.trim(),
    ])
  );

  return raw.map((sub) => ({
    ...sub,
    student_name: studentMap.get(sub.student_id) ?? 'Student',
  }));
}

export async function reviewAssignmentSubmission(params: {
  schoolId: string;
  assignmentId: string;
  studentId: string;
  teacherFeedback: string;
}): Promise<AssignmentSubmission> {
  const nowIso = new Date().toISOString();
  const trimmedFeedback = params.teacherFeedback.trim();
  const payload = {
    tenant_id: params.schoolId,
    assignment_id: params.assignmentId,
    student_id: params.studentId,
    status: 'REVIEWED' as const,
    teacher_feedback: trimmedFeedback || null,
    updated_at: nowIso,
  };

  const { data, error } = await supabase
    .from('assignment_submissions')
    .upsert(payload, { onConflict: 'assignment_id,student_id' })
    .select()
    .single();

  if (error) {
    if (error.message.includes('does not exist') || error.message.includes('schema cache')) {
      const existing = readLocalFallback<AssignmentSubmission[]>(
        `submissions_${params.schoolId}`,
        []
      );
      const idx = existing.findIndex(
        (s) => s.assignment_id === params.assignmentId && s.student_id === params.studentId
      );
      const prev = idx >= 0 ? existing[idx] : null;
      const record: AssignmentSubmission = {
        id: prev?.id ?? makeUuid(),
        tenant_id: params.schoolId,
        assignment_id: params.assignmentId,
        student_id: params.studentId,
        status: 'REVIEWED',
        submission_note: prev?.submission_note ?? null,
        submitted_at: prev?.submitted_at ?? null,
        teacher_feedback: trimmedFeedback || null,
        updated_at: nowIso,
      };
      if (idx >= 0) existing[idx] = record;
      else existing.unshift(record);
      writeLocalFallback(`submissions_${params.schoolId}`, existing);
      return record;
    }
    fail(error.message);
  }
  return data as AssignmentSubmission;
}

export async function updateClassAssignmentStatus(params: {
  schoolId: string;
  assignmentId: string;
  status: AssignmentStatus;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('class_assignments')
    .update({ status: params.status, updated_at: nowIso })
    .eq('tenant_id', params.schoolId)
    .eq('id', params.assignmentId);

  if (error) {
    if (error.message.includes('does not exist') || error.message.includes('schema cache')) {
      const existing = readLocalFallback<ClassAssignment[]>(`assignments_${params.schoolId}`, []);
      writeLocalFallback(
        `assignments_${params.schoolId}`,
        existing.map((a) =>
          a.id === params.assignmentId ? { ...a, status: params.status, updated_at: nowIso } : a
        )
      );
      return;
    }
    fail(error.message);
  }
}

// -----------------------------------------------------------------------------
// Behaviour / Pastoral Notes & Announcements
// -----------------------------------------------------------------------------

export async function listStudentBehaviorNotes(params: {
  schoolId: string;
  studentId?: string;
}): Promise<StudentBehaviorNote[]> {
  let q = supabase
    .from('student_behavior_notes')
    .select('*')
    .eq('tenant_id', params.schoolId)
    .order('incident_date', { ascending: false });
  if (params.studentId) q = q.eq('student_id', params.studentId);

  const { rows, missingTable } = await safeQuery<StudentBehaviorNote>(q.limit(200));
  const raw = missingTable
    ? readLocalFallback<StudentBehaviorNote[]>(`behavior_${params.schoolId}`, []).filter(
        (n) => !params.studentId || n.student_id === params.studentId
      )
    : rows;

  const { data: students } = await supabase
    .from('students')
    .select('id, first_name, last_name')
    .eq('tenant_id', params.schoolId);
  const studentMap = new Map(
    ((students ?? []) as Array<{ id: string; first_name: string; last_name: string }>).map((s) => [
      s.id,
      `${s.first_name} ${s.last_name}`.trim(),
    ])
  );

  return raw.map((n) => ({
    ...n,
    student_name: studentMap.get(n.student_id) ?? 'Student',
  }));
}

export async function createStudentBehaviorNote(params: {
  schoolId: string;
  branchId: string | null;
  studentId: string;
  recordedBy: string;
  recordedByName: string;
  category: StudentBehaviorCategory;
  title: string;
  notes: string;
  incidentDate?: string;
}): Promise<StudentBehaviorNote> {
  if (!params.title.trim() || !params.notes.trim()) {
    fail('Note title and details are required.');
  }
  const nowIso = new Date().toISOString();
  const row = {
    tenant_id: params.schoolId,
    branch_id: params.branchId,
    student_id: params.studentId,
    recorded_by: params.recordedBy,
    recorded_by_name: params.recordedByName,
    category: params.category,
    title: params.title.trim(),
    notes: params.notes.trim(),
    incident_date: params.incidentDate || nowIso.slice(0, 10),
    created_at: nowIso,
  };

  const { data, error } = await supabase
    .from('student_behavior_notes')
    .insert(row)
    .select()
    .single();
  if (error) {
    if (error.message.includes('does not exist') || error.message.includes('schema cache')) {
      const created: StudentBehaviorNote = { id: makeUuid(), ...row };
      const list = readLocalFallback<StudentBehaviorNote[]>(`behavior_${params.schoolId}`, []);
      writeLocalFallback(`behavior_${params.schoolId}`, [created, ...list]);
      return created;
    }
    fail(error.message);
  }
  return data as StudentBehaviorNote;
}

export async function listPortalAnnouncements(params: {
  schoolId: string;
  audiences?: PortalAnnouncementAudience[];
  classroomIds?: string[];
}): Promise<PortalAnnouncement[]> {
  const { rows, missingTable } = await safeQuery<PortalAnnouncement>(
    supabase
      .from('portal_announcements')
      .select('*')
      .eq('tenant_id', params.schoolId)
      .order('created_at', { ascending: false })
      .limit(100)
  );
  const raw = missingTable
    ? readLocalFallback<PortalAnnouncement[]>(`announcements_${params.schoolId}`, [])
    : rows;

  const { data: classrooms } = await supabase
    .from('classrooms')
    .select('id, name')
    .eq('tenant_id', params.schoolId);
  const classMap = new Map(
    ((classrooms ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
  );

  return raw
    .filter((a) => {
      if (!params.audiences || params.audiences.length === 0) return true;
      if (params.audiences.includes(a.target_audience)) {
        if (a.target_audience === 'CLASSROOM' && params.classroomIds?.length) {
          return Boolean(a.classroom_id && params.classroomIds.includes(a.classroom_id));
        }
        return true;
      }
      return false;
    })
    .map((a) => ({
      ...a,
      classroom_name: a.classroom_id ? classMap.get(a.classroom_id) ?? null : null,
    }));
}

export async function createPortalAnnouncement(params: {
  schoolId: string;
  branchId: string | null;
  targetAudience: PortalAnnouncementAudience;
  classroomId?: string | null;
  title: string;
  body: string;
  priority: 'NORMAL' | 'IMPORTANT';
  publishedBy: string;
  publishedByName: string;
}): Promise<PortalAnnouncement> {
  if (!params.title.trim() || !params.body.trim()) {
    fail('Announcement title and message are required.');
  }
  const row = {
    tenant_id: params.schoolId,
    branch_id: params.branchId,
    target_audience: params.targetAudience,
    classroom_id: params.classroomId || null,
    title: params.title.trim(),
    body: params.body.trim(),
    priority: params.priority,
    published_by: params.publishedBy,
    published_by_name: params.publishedByName,
    created_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('portal_announcements')
    .insert(row)
    .select()
    .single();
  if (error) {
    if (error.message.includes('does not exist') || error.message.includes('schema cache')) {
      const created: PortalAnnouncement = { id: makeUuid(), ...row };
      const list = readLocalFallback<PortalAnnouncement[]>(`announcements_${params.schoolId}`, []);
      writeLocalFallback(`announcements_${params.schoolId}`, [created, ...list]);
      return created;
    }
    fail(error.message);
  }
  return data as PortalAnnouncement;
}

// -----------------------------------------------------------------------------
// Parent Child Snapshot & Student Portal Snapshot (Strict Ownership & Flags)
// -----------------------------------------------------------------------------

export async function fetchChildAcademicSnapshot(params: {
  schoolId: string;
  studentId: string;
  canViewGrades?: boolean;
  canViewAttendance?: boolean;
  canViewBehavior?: boolean;
}): Promise<ParentChildAcademicSnapshot> {
  const {
    schoolId,
    studentId,
    canViewGrades = true,
    canViewAttendance = true,
    canViewBehavior = true,
  } = params;

  const [
    enrollmentsRes,
    subjectsRes,
    classroomsRes,
    boundariesRes,
    attendanceQuery,
    assessmentsQuery,
    scoresQuery,
    assignmentsQuery,
    submissionsQuery,
    behaviorQuery,
    boardingRes,
    libSummary,
    libLoansRes,
    announcements,
    teachingNotesQuery,
    profilesQuery,
  ] = await Promise.all([
    supabase
      .from('enrollments')
      .select('classroom_id, is_active')
      .eq('tenant_id', schoolId)
      .eq('student_id', studentId),
    supabase.from('subjects').select('id, name').eq('tenant_id', schoolId),
    supabase.from('classrooms').select('id, name').eq('tenant_id', schoolId),
    supabase.from('grade_boundaries').select('*').eq('tenant_id', schoolId),
    canViewAttendance
      ? safeQuery<StudentAttendanceRecord>(
          supabase
            .from('student_attendance')
            .select('*')
            .eq('tenant_id', schoolId)
            .eq('student_id', studentId)
            .order('attendance_date', { ascending: false })
        )
      : Promise.resolve({ rows: [] as StudentAttendanceRecord[], missingTable: false }),
    canViewGrades
      ? safeQuery<Assessment>(
          supabase
            .from('assessments')
            .select('*')
            .eq('tenant_id', schoolId)
            .eq('published', true)
            .order('due_date', { ascending: false })
        )
      : Promise.resolve({ rows: [] as Assessment[], missingTable: false }),
    canViewGrades
      ? safeQuery<AssessmentScore>(
          supabase
            .from('assessment_scores')
            .select('*')
            .eq('tenant_id', schoolId)
            .eq('student_id', studentId)
        )
      : Promise.resolve({ rows: [] as AssessmentScore[], missingTable: false }),
    safeQuery<ClassAssignment>(
      supabase
        .from('class_assignments')
        .select('*')
        .eq('tenant_id', schoolId)
        .order('due_date', { ascending: true })
    ),
    safeQuery<AssignmentSubmission>(
      supabase
        .from('assignment_submissions')
        .select('*')
        .eq('tenant_id', schoolId)
        .eq('student_id', studentId)
    ),
    canViewBehavior
      ? safeQuery<StudentBehaviorNote>(
          supabase
            .from('student_behavior_notes')
            .select('*')
            .eq('tenant_id', schoolId)
            .eq('student_id', studentId)
            .order('incident_date', { ascending: false })
        )
      : Promise.resolve({ rows: [] as StudentBehaviorNote[], missingTable: false }),
    supabase
      .from('boarding_bed_allocations')
      .select('hostel_id, room_id, bed_id, status')
      .eq('tenant_id', schoolId)
      .eq('student_id', studentId)
      .eq('status', 'ACTIVE')
      .limit(1),
    getLibrarySummary({ schoolId, borrowerId: studentId }).catch(() => ({
      totalTitles: 0,
      totalCopies: 0,
      availableCopies: 0,
      categoriesCount: 0,
      shelfLocationsCount: 0,
      membersCount: 0,
      activeReservationsCount: 0,
      activeLoans: 0,
      overdueLoans: 0,
      outstandingFines: 0,
      scopedToBorrower: true,
    })),
    listLibraryLoans({ schoolId, borrowerId: studentId, status: 'all', pageSize: 20 }).catch(() => ({
      items: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    })),
    listPortalAnnouncements({
      schoolId,
      audiences: ['ALL', 'PARENTS', 'STUDENTS', 'CLASSROOM'],
    }),
    safeQuery<TeachingNote>(
      supabase
        .from('teaching_notes')
        .select('*')
        .eq('tenant_id', schoolId)
        .eq('published', true)
        .order('created_at', { ascending: false })
    ),
    safeQuery<{ id: string; first_name: string; last_name: string }>(
      supabase.from('profiles').select('id, first_name, last_name').eq('tenant_id', schoolId)
    ),
  ]);

  const activeEnrollment = ((enrollmentsRes.data ?? []) as Array<{ classroom_id: string | null; is_active: boolean }>).find(
    (e) => e.is_active && e.classroom_id
  );
  const classroomId = activeEnrollment?.classroom_id ?? null;

  const subjectMap = new Map(
    ((subjectsRes.data ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name])
  );
  const classroomMap = new Map(
    ((classroomsRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
  );
  const boundaries = (boundariesRes.data ?? []) as GradeBoundary[];

  // Attendance summary
  const attendanceRaw = attendanceQuery.missingTable
    ? readLocalFallback<StudentAttendanceRecord[]>(`attendance_${schoolId}`, []).filter(
        (r) => r.student_id === studentId
      )
    : attendanceQuery.rows;
  const attendanceRecords = canViewAttendance
    ? attendanceRaw.map((r) => ({
        ...r,
        classroom_name: classroomMap.get(r.classroom_id) ?? 'Class',
      }))
    : [];

  const totalDays = attendanceRecords.length;
  const presentDays = attendanceRecords.filter((r) => r.status === 'PRESENT').length;
  const lateDays = attendanceRecords.filter((r) => r.status === 'LATE').length;
  const absentDays = attendanceRecords.filter((r) => r.status === 'ABSENT').length;
  const excusedDays = attendanceRecords.filter((r) => r.status === 'EXCUSED').length;
  const attendanceRatePercent =
    totalDays > 0 ? Math.round(((presentDays + lateDays) / totalDays) * 100) : null;

  // Grades summary
  const rawAssessments = assessmentsQuery.missingTable
    ? readLocalFallback<Assessment[]>(`assessments_${schoolId}`, [])
    : assessmentsQuery.rows;
  const rawScores = scoresQuery.missingTable
    ? readLocalFallback<AssessmentScore[]>(`scores_${schoolId}`, []).filter(
        (s) => s.student_id === studentId
      )
    : scoresQuery.rows;

  const scoreByAssessment = new Map(rawScores.map((s) => [s.assessment_id, s]));
  const scopedAssessments = rawAssessments.filter(
    (a) => (!classroomId || a.classroom_id === classroomId) && a.published !== false
  );

  const grades: ChildGradeSummaryItem[] = canViewGrades
    ? scopedAssessments.map((a) => {
        const sc = scoreByAssessment.get(a.id);
        const maxScore = Number(a.max_score || 100);
        const score = sc && sc.score !== null && sc.score !== undefined ? Number(sc.score) : null;
        const percent = score !== null ? Math.round((score / maxScore) * 100) : null;
        return {
          assessment_id: a.id,
          title: a.title,
          type: a.type,
          subject_id: a.subject_id,
          subject_name: subjectMap.get(a.subject_id) ?? 'Subject',
          max_score: maxScore,
          score,
          percent,
          grade_symbol: sc?.grade_symbol ?? computeGradeSymbol(percent, boundaries),
          remarks: sc?.remarks ?? null,
          due_date: a.due_date,
        };
      })
    : [];

  const gradedPercents = grades.map((g) => g.percent).filter((p): p is number => p !== null);
  const averageScorePercent =
    gradedPercents.length > 0
      ? Math.round(gradedPercents.reduce((sum, v) => sum + v, 0) / gradedPercents.length)
      : null;

  // Assignments summary
  const rawAssignments = assignmentsQuery.missingTable
    ? readLocalFallback<ClassAssignment[]>(`assignments_${schoolId}`, [])
    : assignmentsQuery.rows;
  const rawSubmissions = submissionsQuery.missingTable
    ? readLocalFallback<AssignmentSubmission[]>(`submissions_${schoolId}`, []).filter(
        (s) => s.student_id === studentId
      )
    : submissionsQuery.rows;
  const subMap = new Map(rawSubmissions.map((s) => [s.assignment_id, s]));

  const assignments: ChildAssignmentItem[] = rawAssignments
    .filter((a) => !classroomId || a.classroom_id === classroomId)
    .map((a) => {
      const sub = subMap.get(a.id);
      return {
        assignment_id: a.id,
        title: a.title,
        subject_name: subjectMap.get(a.subject_id) ?? 'Subject',
        instructions: a.instructions,
        due_date: a.due_date,
        status: a.status,
        submission_status: sub?.status ?? 'PENDING',
        submission_note: sub?.submission_note ?? null,
        submitted_at: sub?.submitted_at ?? null,
        teacher_feedback: sub?.teacher_feedback ?? null,
      };
    });

  // Behavior notes
  const rawBehavior = behaviorQuery.missingTable
    ? readLocalFallback<StudentBehaviorNote[]>(`behavior_${schoolId}`, []).filter(
        (n) => n.student_id === studentId
      )
    : behaviorQuery.rows;
  const behaviorNotes = canViewBehavior ? rawBehavior : [];

  // Boarding allocation lookup if active
  let boarding: ParentChildAcademicSnapshot['boarding'] = null;
  const activeBedAlloc = ((boardingRes.data ?? []) as Array<{
    hostel_id: string;
    room_id: string;
    bed_id: string;
    status: string;
  }>)[0];
  if (activeBedAlloc) {
    const [hostelRes, roomRes, bedRes] = await Promise.all([
      supabase.from('boarding_hostels').select('name').eq('id', activeBedAlloc.hostel_id).maybeSingle(),
      supabase.from('boarding_rooms').select('room_number').eq('id', activeBedAlloc.room_id).maybeSingle(),
      supabase.from('boarding_beds').select('bed_label').eq('id', activeBedAlloc.bed_id).maybeSingle(),
    ]);
    boarding = {
      hostelName: (hostelRes.data as { name?: string } | null)?.name ?? 'School Hostel',
      roomNumber: (roomRes.data as { room_number?: string } | null)?.room_number ?? null,
      bedLabel: (bedRes.data as { bed_label?: string } | null)?.bed_label ?? null,
      boardingStatus: activeBedAlloc.status,
    };
  }

  const scopedAnnouncements = announcements.filter(
    (a) => a.target_audience !== 'CLASSROOM' || (classroomId && a.classroom_id === classroomId)
  );

  const teacherNameMap = new Map(
    profilesQuery.rows.map((p) => [p.id, `${p.first_name} ${p.last_name}`.trim() || 'Teacher'])
  );

  const teachingNotes: TeachingNote[] = (teachingNotesQuery.rows ?? [])
    .filter((note) => !note.classroom_id || (classroomId && note.classroom_id === classroomId))
    .map((note) => ({
      ...note,
      teacher_name: teacherNameMap.get(note.teacher_id) ?? 'Teacher',
      classroom_name: note.classroom_id ? classroomMap.get(note.classroom_id) ?? 'Class' : null,
      subject_name: note.subject_id ? subjectMap.get(note.subject_id) ?? 'General' : null,
    }));

  return {
    studentId,
    attendanceSummary: {
      totalDays,
      presentDays,
      lateDays,
      absentDays,
      excusedDays,
      attendanceRatePercent,
    },
    attendanceRecords,
    grades,
    averageScorePercent,
    assignments,
    behaviorNotes,
    boarding,
    librarySummary: {
      activeLoansCount: libSummary.activeLoans,
      overdueLoansCount: libSummary.overdueLoans,
      outstandingFineAmount: libSummary.outstandingFines,
      loans: libLoansRes.items,
    },
    announcements: scopedAnnouncements,
    teachingNotes,
  };
}

export async function fetchStudentPortalSnapshot(params: {
  schoolId: string;
  student: Student;
}): Promise<StudentPortalSnapshot> {
  const { schoolId, student } = params;

  const [
    academics,
    branchRes,
    enrollmentsRes,
    yearsRes,
    gradesRes,
    classroomsRes,
    membershipsRes,
    activitiesRes,
    eventsRes,
  ] = await Promise.all([
    fetchChildAcademicSnapshot({
      schoolId,
      studentId: student.id,
      canViewGrades: true,
      canViewAttendance: true,
      canViewBehavior: true,
    }),
    supabase.from('branches').select('name, currency').eq('id', student.branch_id).maybeSingle(),
    supabase.from('enrollments').select('*').eq('tenant_id', schoolId).eq('student_id', student.id),
    supabase.from('academic_years').select('id, name').eq('tenant_id', schoolId),
    supabase.from('grade_levels').select('id, name').eq('tenant_id', schoolId),
    supabase.from('classrooms').select('id, name').eq('tenant_id', schoolId),
    supabase
      .from('activity_memberships')
      .select('activity_id, role, status')
      .eq('tenant_id', schoolId)
      .eq('student_id', student.id),
    supabase.from('activities').select('id, name, type').eq('tenant_id', schoolId),
    supabase.from('activity_events').select('id, activity_id, title, type, event_date, venue').eq('tenant_id', schoolId),
  ]);

  const branchData = branchRes.data as { name?: string; currency?: string } | null;
  const yearMap = new Map(
    ((yearsRes.data ?? []) as Array<{ id: string; name: string }>).map((y) => [y.id, y.name])
  );
  const gradeMap = new Map(
    ((gradesRes.data ?? []) as Array<{ id: string; name: string }>).map((g) => [g.id, g.name])
  );
  const classMap = new Map(
    ((classroomsRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])
  );

  const activeEnr = ((enrollmentsRes.data ?? []) as Array<{
    academic_year_id: string;
    grade_level_id: string;
    classroom_id: string | null;
    is_active: boolean;
  }>).find((e) => e.is_active) ?? null;

  const activityMap = new Map(
    ((activitiesRes.data ?? []) as Array<{ id: string; name: string; type: string }>).map((a) => [a.id, a])
  );

  const studentActivities = ((membershipsRes.data ?? []) as Array<{
    activity_id: string;
    role: string;
    status: string;
  }>)
    .filter((m) => m.status === 'ACTIVE')
    .map((m) => {
      const act = activityMap.get(m.activity_id);
      return {
        activityId: m.activity_id,
        name: act?.name ?? 'Club Activity',
        type: act?.type ?? 'CLUB',
        role: m.role,
        status: m.status,
      };
    });

  const joinedActivityIds = new Set(studentActivities.map((a) => a.activityId));
  const upcomingEvents = ((eventsRes.data ?? []) as Array<{
    id: string;
    activity_id: string;
    title: string;
    type: string;
    event_date: string;
    venue: string;
  }>)
    .filter((ev) => joinedActivityIds.has(ev.activity_id))
    .map((ev) => ({
      id: ev.id,
      title: ev.title,
      type: ev.type,
      event_date: ev.event_date,
      venue: ev.venue,
      activityName: activityMap.get(ev.activity_id)?.name ?? 'Co-Curricular',
    }));

  return {
    student,
    branchName: branchData?.name ?? 'Main Campus',
    currency: branchData?.currency ?? 'KES',
    currentEnrollment: activeEnr
      ? {
          academicYear: yearMap.get(activeEnr.academic_year_id) ?? 'Current Year',
          gradeLevel: gradeMap.get(activeEnr.grade_level_id) ?? 'Grade',
          classroomId: activeEnr.classroom_id,
          classroomName: activeEnr.classroom_id ? classMap.get(activeEnr.classroom_id) ?? null : null,
        }
      : null,
    academics,
    activities: studentActivities,
    upcomingEvents,
  };
}
