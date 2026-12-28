import { describe, expect, it } from 'vitest';
import { validateSchoolPositionAssignment } from '@/lib/school-positions';
import type { SchoolPositionAssignment, SchoolPositionAssignmentInput } from '@/types/types';

const duplicateInput: SchoolPositionAssignmentInput = {
  tenant_id: 'tenant-1',
  position_key: 'class_prefect',
  assignee_type: 'STUDENT',
  profile_id: null,
  student_id: 'student-1',
  branch_id: 'branch-1',
  classroom_id: 'class-1',
  academic_year_id: 'year-1',
  start_date: '2026-09-01',
  end_date: null,
  is_active: true,
  notes: null,
};

const existingAssignment: SchoolPositionAssignment = {
  ...duplicateInput,
  id: 'assignment-1',
  created_at: '2026-09-01T00:00:00Z',
  updated_at: '2026-09-01T00:00:00Z',
};

describe('validateSchoolPositionAssignment', () => {
  it('rejects duplicate active assignments in the same scope', () => {
    expect(
      validateSchoolPositionAssignment(duplicateInput, [existingAssignment])
    ).toBe('This person already has this active position in the selected scope.');
  });

  it('allows editing the existing assignment without treating itself as a duplicate', () => {
    expect(
      validateSchoolPositionAssignment(duplicateInput, [existingAssignment], 'assignment-1')
    ).toBeNull();
  });

  it('allows class-scoped student positions without an academic-year link', () => {
    expect(
      validateSchoolPositionAssignment(
        {
          ...duplicateInput,
          academic_year_id: null,
        },
        []
      )
    ).toBeNull();
  });

  it('does not require a separate scope for class-scoped positions', () => {
    expect(
      validateSchoolPositionAssignment(
        {
          ...duplicateInput,
          position_key: 'classroom_teacher',
          assignee_type: 'STAFF',
          profile_id: 'staff-1',
          student_id: null,
          classroom_id: null,
          branch_id: null,
          academic_year_id: null,
        },
        []
      )
    ).toBeNull();
  });
});
