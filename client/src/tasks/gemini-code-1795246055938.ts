import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  decimal,
  jsonb,
  date,
  pgEnum,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// ==========================================
// ENUMS
// ==========================================

export const tenantStatusEnum = pgEnum('tenant_status', ['ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED']);
export const scopeLevelEnum = pgEnum('scope_level', ['TENANT', 'BRANCH']);
export const gradingTypeEnum = pgEnum('grading_type', ['PERCENTAGE', 'GPA', 'RUBRIC']);
export const studentStatusEnum = pgEnum('student_status', ['APPLICANT', 'ACTIVE', 'TRANSFERRED', 'GRADUATED', 'WITHDRAWN']);
export const invoiceStatusEnum = pgEnum('invoice_status', ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID']);

// ==========================================
// 1. TENANCY & BRANCH HIERARCHY
// ==========================================

export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  domain: varchar('domain', { length: 255 }).unique(),
  status: tenantStatusEnum('status').default('ACTIVE').notNull(),
  settings: jsonb('settings').default({}).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const branches = pgTable(
  'branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 255 }).notNull(),
    code: varchar('code', { length: 50 }).notNull(), // e.g., "BR-NBO-01"
    timezone: varchar('timezone', { length: 100 }).default('UTC').notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    address: jsonb('address'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantCodeIdx: uniqueIndex('branch_tenant_code_idx').on(table.tenantId, table.code),
    tenantIdx: index('branch_tenant_id_idx').on(table.tenantId),
  })
);

// ==========================================
// 2. IAM & RBAC
// ==========================================

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    email: varchar('email', { length: 255 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    firstName: varchar('first_name', { length: 100 }).notNull(),
    lastName: varchar('last_name', { length: 100 }).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantEmailIdx: uniqueIndex('user_tenant_email_idx').on(table.tenantId, table.email),
    tenantIdx: index('user_tenant_id_idx').on(table.tenantId),
  })
);

export const roles = pgTable(
  'roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 100 }).notNull(),
    scopeLevel: scopeLevelEnum('scope_level').notNull(),
    permissions: jsonb('permissions').$type<string[]>().default([]).notNull(),
    isSystem: boolean('is_system').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantNameIdx: uniqueIndex('role_tenant_name_idx').on(table.tenantId, table.name),
    tenantIdx: index('role_tenant_id_idx').on(table.tenantId),
  })
);

export const userBranchRoles = pgTable(
  'user_branch_roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id').notNull().references(() => roles.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'cascade' }), // Null if TENANT scope
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    uniqueAssignment: uniqueIndex('ubr_tenant_user_role_branch_idx').on(table.tenantId, table.userId, table.roleId, table.branchId),
    tenantUserIdx: index('ubr_tenant_user_idx').on(table.tenantId, table.userId),
    tenantBranchIdx: index('ubr_tenant_branch_idx').on(table.tenantId, table.branchId),
  })
);

// ==========================================
// 3. MULTI-CURRICULUM ENGINE
// ==========================================

export const curricula = pgTable(
  'curricula',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 150 }).notNull(),
    code: varchar('code', { length: 50 }).notNull(), // e.g., "IGCSE", "CBC", "IBDP"
    gradingType: gradingTypeEnum('grading_type').notNull(),
    config: jsonb('config').default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantCodeIdx: uniqueIndex('curriculum_tenant_code_idx').on(table.tenantId, table.code),
    tenantIdx: index('curriculum_tenant_id_idx').on(table.tenantId),
  })
);

export const branchCurricula = pgTable(
  'branch_curricula',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').notNull().references(() => branches.id, { onDelete: 'cascade' }),
    curriculumId: uuid('curriculum_id').notNull().references(() => curricula.id, { onDelete: 'restrict' }),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    uniqueBranchCurriculum: uniqueIndex('bc_tenant_branch_curriculum_idx').on(table.tenantId, table.branchId, table.curriculumId),
    tenantBranchIdx: index('bc_tenant_branch_idx').on(table.tenantId, table.branchId),
  })
);

export const gradingScales = pgTable(
  'grading_scales',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    curriculumId: uuid('curriculum_id').notNull().references(() => curricula.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 150 }).notNull(),
    isDefault: boolean('is_default').default(false).notNull(),
  },
  (table) => ({
    tenantCurriculumIdx: index('gs_tenant_curriculum_idx').on(table.tenantId, table.curriculumId),
  })
);

export const gradeBoundaries = pgTable(
  'grade_boundaries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    gradingScaleId: uuid('grading_scale_id').notNull().references(() => gradingScales.id, { onDelete: 'cascade' }),
    symbol: varchar('symbol', { length: 20 }).notNull(), // e.g., "A*", "EE"
    label: varchar('label', { length: 100 }).notNull(), // e.g., "Distinction"
    minScore: decimal('min_score', { precision: 5, scale: 2 }),
    maxScore: decimal('max_score', { precision: 5, scale: 2 }),
    gpaPoints: decimal('gpa_points', { precision: 3, scale: 2 }),
    sortOrder: integer('sort_order').notNull(),
  },
  (table) => ({
    tenantScaleIdx: index('gb_tenant_scale_idx').on(table.tenantId, table.gradingScaleId),
  })
);

export const gradeLevels = pgTable(
  'grade_levels',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').notNull().references(() => branches.id, { onDelete: 'cascade' }),
    curriculumId: uuid('curriculum_id').notNull().references(() => curricula.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 100 }).notNull(), // e.g., "Year 10"
    sequenceOrder: integer('sequence_order').notNull(), // Standardized integer rank
  },
  (table) => ({
    uniqueGradeLevel: uniqueIndex('gl_tenant_branch_curriculum_name_idx').on(table.tenantId, table.branchId, table.curriculumId, table.name),
    tenantBranchIdx: index('gl_tenant_branch_idx').on(table.tenantId, table.branchId),
  })
);

export const subjects = pgTable(
  'subjects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    curriculumId: uuid('curriculum_id').notNull().references(() => curricula.id, { onDelete: 'restrict' }),
    code: varchar('code', { length: 50 }).notNull(),
    name: varchar('name', { length: 150 }).notNull(),
    isCore: boolean('is_core').default(true).notNull(),
    metadata: jsonb('metadata').default({}).notNull(),
  },
  (table) => ({
    tenantCurriculumCodeIdx: uniqueIndex('subject_tenant_curriculum_code_idx').on(table.tenantId, table.curriculumId, table.code),
    tenantCurriculumIdx: index('subject_tenant_curriculum_idx').on(table.tenantId, table.curriculumId),
  })
);

// ==========================================
// 4. ACADEMIC CALENDAR & SIS
// ==========================================

export const academicYears = pgTable(
  'academic_years',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 50 }).notNull(), // e.g., "2026/2027"
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    isCurrent: boolean('is_current').default(false).notNull(),
  },
  (table) => ({
    tenantNameIdx: uniqueIndex('ay_tenant_name_idx').on(table.tenantId, table.name),
    tenantIdx: index('ay_tenant_idx').on(table.tenantId),
  })
);

export const academicTerms = pgTable(
  'academic_terms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    academicYearId: uuid('academic_year_id').notNull().references(() => academicYears.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(), // e.g., "Term 1"
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    isCurrent: boolean('is_current').default(false).notNull(),
  },
  (table) => ({
    tenantYearIdx: index('term_tenant_year_idx').on(table.tenantId, table.academicYearId),
  })
);

export const classrooms = pgTable(
  'classrooms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').notNull().references(() => branches.id, { onDelete: 'cascade' }),
    gradeLevelId: uuid('grade_level_id').notNull().references(() => gradeLevels.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 100 }).notNull(), // e.g., "Year 10 Blue"
    capacity: integer('capacity').default(30).notNull(),
  },
  (table) => ({
    uniqueClassroom: uniqueIndex('classroom_tenant_branch_grade_name_idx').on(table.tenantId, table.branchId, table.gradeLevelId, table.name),
    tenantBranchIdx: index('classroom_tenant_branch_idx').on(table.tenantId, table.branchId),
  })
);

export const students = pgTable(
  'students',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').notNull().references(() => branches.id, { onDelete: 'restrict' }),
    admissionNumber: varchar('admission_number', { length: 100 }).notNull(),
    firstName: varchar('first_name', { length: 100 }).notNull(),
    lastName: varchar('last_name', { length: 100 }).notNull(),
    dateOfBirth: date('date_of_birth').notNull(),
    gender: varchar('gender', { length: 20 }).notNull(),
    status: studentStatusEnum('status').default('ACTIVE').notNull(),
    sensitiveData: jsonb('sensitive_data').default({}).notNull(), // Encrypted medical/national IDs
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantAdmissionIdx: uniqueIndex('student_tenant_admission_idx').on(table.tenantId, table.admissionNumber),
    tenantBranchIdx: index('student_tenant_branch_idx').on(table.tenantId, table.branchId),
  })
);

export const enrollments = pgTable(
  'enrollments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').notNull().references(() => branches.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id').notNull().references(() => students.id, { onDelete: 'restrict' }),
    academicYearId: uuid('academic_year_id').notNull().references(() => academicYears.id, { onDelete: 'restrict' }),
    gradeLevelId: uuid('grade_level_id').notNull().references(() => gradeLevels.id, { onDelete: 'restrict' }),
    classroomId: uuid('classroom_id').references(() => classrooms.id, { onDelete: 'setNull' }),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true }).defaultNow().notNull(),
    isActive: boolean('is_active').default(true).notNull(),
  },
  (table) => ({
    uniqueStudentYear: uniqueIndex('enrollment_tenant_student_year_idx').on(table.tenantId, table.studentId, table.academicYearId),
    tenantBranchYearIdx: index('enrollment_tenant_branch_year_idx').on(table.tenantId, table.branchId, table.academicYearId),
  })
);

// ==========================================
// 5. FINANCE & AUDIT LOGS
// ==========================================

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').notNull().references(() => branches.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id').notNull().references(() => students.id, { onDelete: 'restrict' }),
    invoiceNumber: varchar('invoice_number', { length: 100 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    totalAmount: decimal('total_amount', { precision: 12, scale: 2 }).notNull(),
    paidAmount: decimal('paid_amount', { precision: 12, scale: 2 }).default('0').notNull(),
    status: invoiceStatusEnum('status').default('ISSUED').notNull(),
    dueDate: date('due_date').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantInvoiceIdx: uniqueIndex('invoice_tenant_number_idx').on(table.tenantId, table.invoiceNumber),
    tenantBranchStatusIdx: index('invoice_tenant_branch_status_idx').on(table.tenantId, table.branchId, table.status),
  })
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'setNull' }),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'setNull' }),
    action: varchar('action', { length: 100 }).notNull(),
    entityType: varchar('entity_type', { length: 100 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    oldValues: jsonb('old_values'),
    newValues: jsonb('new_values'),
    ipAddress: varchar('ip_address', { length: 45 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantBranchDateIdx: index('audit_tenant_branch_date_idx').on(table.tenantId, table.branchId, table.createdAt),
    tenantEntityIdx: index('audit_tenant_entity_idx').on(table.tenantId, table.entityType, table.entityId),
  })
);