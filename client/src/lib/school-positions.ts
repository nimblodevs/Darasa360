import type {
  SchoolPositionAssignment,
  SchoolPositionAssignmentInput,
  SchoolPositionAssigneeType,
  SchoolPositionKey,
  SchoolPositionScope,
} from '@/types/types';

export type SchoolPositionCategory =
  | 'Leadership & administration'
  | 'Teaching & academics'
  | 'Finance & office'
  | 'Student support & operations'
  | 'Student leadership';

export interface SchoolPositionDefinition {
  key: SchoolPositionKey;
  label: string;
  category: SchoolPositionCategory;
  assigneeType: SchoolPositionAssigneeType;
  scope: SchoolPositionScope;
}

export const SCHOOL_POSITIONS: readonly SchoolPositionDefinition[] = [
  { key: 'principal', label: 'Principal', category: 'Leadership & administration', assigneeType: 'STAFF', scope: 'TENANT' },
  { key: 'head_teacher', label: 'Head Teacher', category: 'Leadership & administration', assigneeType: 'STAFF', scope: 'TENANT' },
  { key: 'deputy_principal', label: 'Deputy Principal', category: 'Leadership & administration', assigneeType: 'STAFF', scope: 'TENANT' },
  { key: 'deputy_head_teacher', label: 'Deputy Head Teacher', category: 'Leadership & administration', assigneeType: 'STAFF', scope: 'TENANT' },
  { key: 'administrator', label: 'Administrator', category: 'Leadership & administration', assigneeType: 'STAFF', scope: 'TENANT' },
  { key: 'head_of_department', label: 'Head of Department (HOD)', category: 'Teaching & academics', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'classroom_teacher', label: 'Classroom Teacher', category: 'Teaching & academics', assigneeType: 'STAFF', scope: 'CLASS' },
  { key: 'laboratory_technician', label: 'Laboratory Technician', category: 'Teaching & academics', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'guidance_counseling_officer', label: 'Guidance & Counseling Officer', category: 'Teaching & academics', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'ict_technician', label: 'ICT Technician', category: 'Teaching & academics', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'librarian', label: 'Librarian', category: 'Teaching & academics', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'bursar_accounts_clerk', label: 'Bursar / Accounts Clerk', category: 'Finance & office', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'school_secretary', label: 'School Secretary / Administrative Assistant', category: 'Finance & office', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'storekeeper', label: 'Store Keeper', category: 'Finance & office', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'school_matron', label: 'School Matron', category: 'Student support & operations', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'school_nurse', label: 'School Nurse', category: 'Student support & operations', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'groundskeeper', label: 'Groundsmen / Groundskeeper', category: 'Student support & operations', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'cook', label: 'Cook', category: 'Student support & operations', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'caterer_cateress', label: 'Caterer / Cateress', category: 'Student support & operations', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'driver', label: 'Driver', category: 'Student support & operations', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'security_guard', label: 'Security Guard / Watchman', category: 'Student support & operations', assigneeType: 'STAFF', scope: 'BRANCH' },
  { key: 'school_president_head_boy', label: 'School President (Head Boy)', category: 'Student leadership', assigneeType: 'STUDENT', scope: 'BRANCH' },
  { key: 'school_president_head_girl', label: 'School President (Head Girl)', category: 'Student leadership', assigneeType: 'STUDENT', scope: 'BRANCH' },
  { key: 'academic_prefect', label: 'Academic Prefect', category: 'Student leadership', assigneeType: 'STUDENT', scope: 'BRANCH' },
  { key: 'class_prefect', label: 'Class Prefect / Class Monitor', category: 'Student leadership', assigneeType: 'STUDENT', scope: 'CLASS' },
  { key: 'dining_hall_captain', label: 'Dining Hall (DH) Captain', category: 'Student leadership', assigneeType: 'STUDENT', scope: 'BRANCH' },
  { key: 'dormitory_captain', label: 'Dormitory Captain', category: 'Student leadership', assigneeType: 'STUDENT', scope: 'BRANCH' },
  { key: 'games_captain', label: 'Games Captain', category: 'Student leadership', assigneeType: 'STUDENT', scope: 'BRANCH' },
  { key: 'entertainment_captain', label: 'Entertainment Captain', category: 'Student leadership', assigneeType: 'STUDENT', scope: 'BRANCH' },
  { key: 'environment_captain', label: 'Environment Captain', category: 'Student leadership', assigneeType: 'STUDENT', scope: 'BRANCH' },
];

export function getSchoolPosition(key: SchoolPositionKey): SchoolPositionDefinition {
  const definition = SCHOOL_POSITIONS.find((item) => item.key === key);
  if (!definition) throw new Error(`Unknown school position: ${key}`);
  return definition;
}

export function validateSchoolPositionAssignment(
  input: SchoolPositionAssignmentInput,
  existing: SchoolPositionAssignment[],
  editingId?: string
): string | null {
  const definition = getSchoolPosition(input.position_key);
  if (definition.assigneeType !== input.assignee_type) {
    return 'Choose a position for the selected assignee type.';
  }
  if (input.assignee_type === 'STAFF' && !input.profile_id) {
    return 'Choose a staff member.';
  }
  if (input.assignee_type === 'STUDENT' && !input.student_id) {
    return 'Choose a student.';
  }
  if (!input.start_date || Number.isNaN(Date.parse(input.start_date))) {
    return 'Enter a valid start date.';
  }
  const duplicate = existing.some((assignment) => {
    if (!assignment.is_active || assignment.id === editingId) return false;
    return (
      assignment.tenant_id === input.tenant_id &&
      assignment.position_key === input.position_key &&
      assignment.assignee_type === input.assignee_type &&
      assignment.profile_id === input.profile_id &&
      assignment.student_id === input.student_id &&
      assignment.branch_id === input.branch_id &&
      assignment.classroom_id === input.classroom_id &&
      assignment.academic_year_id === input.academic_year_id
    );
  });
  return duplicate ? 'This person already has this active position in the selected scope.' : null;
}
