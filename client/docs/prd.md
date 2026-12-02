# Requirements Document

## 1. Application Overview

### 1.1 Application Name
Multi-Tenant School Information System (SIS)

### 1.2 Application Description
A multi-tenant and multi-branch School Information System (SIS) web administration platform. The system covers platform-wide school directory overview, platform-level active school switching for super administrators, school tenant onboarding, organizational and branch management, fine-grained role-based access control (RBAC), multi-curriculum frameworks with grading rules, academic year calendar, student records and enrollment, student billing and fee collection, as well as audit logging for tracking key business operations across school groups, branch administrators, academic staff, and finance personnel.

---

## 2. Users and Use Cases

### 2.1 Target Users
- **Platform / Group Super Administrator**: Possesses root-level permissions, views platform-wide school directory metrics, manages global organization settings, onboards new school tenants, switches active school context to inspect or administer any school, creates branches, defines roles and permissions, configures curriculum frameworks, and monitors cross-branch analytics.
- **School/Tenant Administrator**: Manages school-level tenant configurations, staff accounts, branch structures, and academic parameters for their own school tenant.
- **Branch Administrator**: Manages day-to-day branch operations within assigned branches including academic terms, grades and classes, student records, and class enrollments.
- **Finance Officer**: Manages student invoices, logs fee payments, tracks overdue accounts, and exports filtered financial billing records for the active school/branch context.
- **Academic/Registrar Staff**: Manages grade structures, student records, class enrollments, and exports student rosters and enrollment lists for the active school/branch context.

### 2.2 Core Use Cases
- **Platform School Directory Exploration**: Administrators view cross-tenant school summary metrics, search and filter all registered school tenants, inspect branch and student statistics, and launch the school onboarding flow directly from the directory.
- **Platform School Context Switching**: Platform Super Administrators switch active school context from the global header to any onboarded institution to view and manage its operational data, or quickly return to their home school, with automatic branch scope reset.
- **School Tenant Onboarding**: Super administrators onboard new school tenants through a guided multi-step wizard, defining organizational details, structure type (Standalone or Multi-Branch), initial branch profiles, and root school administrator credentials.
- **Cross-Branch Operations Switch**: Users switch between 「All Branches」 and specific branches in the global top bar within the currently active school; branch administrators operate within their assigned branches.
- **Curriculum & Grading Setup**: Academic administrators configure curriculums (e.g., IGCSE, IBDP), grading scales, score boundaries, and map them to branches and grades in the active school.
- **Student Lifecycle & Enrollment**: Registrars create student profiles, enroll students into specific classes for an academic year, and export filtered roster lists.
- **Billing Management & Financial Export**: Finance officers generate student invoices, record payments, and export filtered billing tables to CSV/Excel for reporting.
- **Audit Tracking**: Administrators review creation, update, and deletion logs of critical business entities.

---

## 3. Page Structure and Functional Specifications

### 3.1 Page Structure

```
Multi-Tenant School Information System
├── Login Page
├── Global Layout (School Context Switcher, Branch Switcher, Navigation, User Profile, Onboarding Link)
├── Dashboard
├── School Directory (Platform-wide Tenant Overview)
├── School Onboarding Wizard
│   ├── Step 1: School & Structure Selection
│   ├── Step 2: Branch Configuration
│   ├── Step 3: School Administrator Setup
│   └── Step 4: Completion & Summary Confirmation
├── Organization & Branch Management
│   ├── Tenant Settings (with Structure Type Display)
│   └── Branch Management (with Status & Validation Controls)
├── Identity & Access Management
│   ├── User Management
│   └── Role & Permission Management
├── Curriculum Engine
│   ├── Curriculum Frameworks
│   ├── Grading Scales & Grade Boundaries
│   ├── Branch Curriculum Allocations
│   ├── Grade Levels
│   └── Subject Management
├── Academic Calendar & SIS
│   ├── Academic Years & Terms
│   ├── Class Management
│   ├── Student Records (with Data Export)
│   └── Enrollment Register (with Data Export)
├── Finance Management
│   └── Student Invoices & Billing (with Data Export)
└── System Audit
    └── Audit Logs
```

---

### 3.2 Functional Specifications

#### 3.2.1 Login Page
- **Email and Password Login**: Authenticates users using email and password.
- **Status Validation**: Validates user active status and tenant status (e.g., SUSPENDED or ARCHIVED tenants are blocked from logging in). Loads assigned permissions, home school association, and branch scopes upon successful login.

#### 3.2.2 Global Layout & Navigation
- **Navigation Access**: Primary navigation includes links to Dashboard, School Directory, School Onboarding, Organization & Branch Management, Identity & Access Management, Curriculum Engine, Academic Calendar & SIS, Finance Management, and System Audit. Navigation is fully responsive on mobile viewports.
- **School Context Switcher (Platform Administrators Only)**:
  - Visibility: Displayed in the top navigation bar exclusively for Platform / Group Super Administrators. Hidden for all other roles.
  - Dropdown List: Displays all onboarded institutions on the platform with School Name, Slug, Structure Type (`STANDALONE` / `MULTI_BRANCH`), and Tenant Status (Active, Suspended, Archived).
  - Search Input: Real-time search by school name or unique slug within the dropdown.
  - Active School Indicator: Clearly highlights the currently selected active school context.
  - Return to Home School Action: Dedicated button or action in the dropdown header allowing the administrator to instantly return to their own home school context.
  - Context Persistence: The selected active school persists across page reloads and cross-page navigation.
  - Account Invariance: Switching school context alters only the displayed target school dataset; it does not modify the administrator's account identity, role assignments, or home school membership.
- **Branch Switcher**:
  - Dependent Scope: Operates strictly within the currently active school context.
  - Automatic Reset: When a Platform Administrator switches to a new school, the branch switcher automatically resets to 「All Branches」 of the newly selected school.
  - Tenant-level users can toggle between 「All Branches」 and any specific branch of the active school.
  - Branch-level users can only view and select their assigned branches.
  - Switching branches filters all data lists and summary metrics across the current view (except the platform-wide School Directory).

#### 3.2.3 School Directory
- **Platform-wide Scope**: Reads and presents data across all tenants regardless of the user's current tenant session or active school context selection.
- **Access Restriction**: Dedicated to administrators only. When accessed by non-administrator roles, the page hides directory data and renders a prominent access restriction notice.
- **Summary Cards**: Positioned at the top of the page, showing real-time aggregated figures across all onboarded institutions on the platform:
  - Total Schools
  - Standalone Schools
  - Multi-Branch Schools
  - Total Active Branches
- **Search and Filter Controls**:
  - Text search: Searches across School Name and Slug.
  - Tenant Status filter: All, Active, Suspended, Archived.
  - Structure Type filter: All, Standalone, Multi-Branch.
- **Directory Data Table**:
  - Columns: School Name, Slug, Structure Type (`STANDALONE` or `MULTI_BRANCH`), Tenant Status (Active, Suspended, Archived), Branch Count (displayed with total branches and active branches count, e.g., 「3 total (2 active)」), Administrator Accounts Count, Student Records Count, and Onboarding Date.
  - Horizontal Table Scroll: On smaller viewports and mobile screens, table container supports smooth horizontal scrolling while keeping page layout intact.
- **Quick Onboarding Action**: Primary action button situated in the directory header linking directly to the School Onboarding Wizard.

#### 3.2.4 School Onboarding Wizard
Accessible via dedicated entry points in the main navigation menu, the Organization Management area, and the School Directory header.
- **Step 1: School & Structure Selection**: School Name (required), Unique Slug (required, alphanumeric with hyphens), Structure Type (radio choice: `STANDALONE` or `MULTI_BRANCH`), Domain/Subdomain Bindings (optional).
- **Step 2: Branch Configuration**:
  - If `STANDALONE`: Exactly 1 branch required.
  - If `MULTI_BRANCH`: 2 or more branches required.
  - Per-Branch Fields: Branch Name, Unique Branch Code, Timezone, 3-letter Currency Code, and Address (all required per configured branch).
- **Step 3: School Administrator Setup**: First Name, Last Name, Email, Password, and Confirm Password (valid email format, uniqueness, minimum 8 characters, password match).
- **Step 4: Completion & Summary Confirmation**: Creates tenant, branches, administrator account, and default permissions in a single transaction. Displays creation summary.

#### 3.2.5 Organization & Branch Management
Scoped to the currently active school context.
- **Tenant Settings**: View and manage active tenant name, slug, domain bindings, tenant status, and global parameters. Displays explicit structure type (`STANDALONE` or `MULTI_BRANCH`).
- **Branch Management**:
  - Branch List: Displays branch name, unique code, timezone, currency code, address, active status, and action controls for the active school.
  - Branch Creation & Editing: Add or edit branch details.
  - Status Toggle & Conversion Rules: Deactivating a branch when only 1 active branch remains is blocked. When active branches become 1, structure updates to `STANDALONE`. When active branches reach 2+, structure updates to `MULTI_BRANCH`.

#### 3.2.6 Identity & Access Management
Scoped to the currently active school context.
- **User Management**: View user list, create and edit users (name, email, password, active status), and assign tenant-level or branch-specific roles within the active school.
- **Role & Permission Management**: View role list (tenant-level / branch-level, built-in indicator), create and edit custom roles with granular operation-level permission flags.

#### 3.2.7 Curriculum Engine
Scoped to the currently active school context.
- **Curriculum Frameworks**: Manage curriculum name, unique code, scoring type (PERCENTAGE, GPA, RUBRIC), and branch-level enablement.
- **Grading Scales & Grade Boundaries**: Configure default and custom grading scales, define grade symbols, score min/max ranges, GPA points, and display sort order.
- **Grade Levels & Subjects**: Create grade levels per branch and curriculum. Create subjects with unique codes and core subject flags.

#### 3.2.8 Academic Calendar & SIS
Scoped to the currently active school and branch context.
- **Academic Years & Terms**: Create academic years with start/end dates, mark active year (isCurrent), and configure terms within each year.
- **Class Management**: Create classes per branch and grade level with student capacity limits and live enrolled count.
- **Student Records Management**: Student list with search/filters, profile management, and CSV/Excel roster export.
- **Enrollment Register**: Student class enrollments per academic year and CSV/Excel enrollment export.

#### 3.2.9 Finance Management
Scoped to the currently active school and branch context.
- **Student Invoices List**: Displays invoice number, branch, student name/admission number, currency, total amount, paid amount, balance due, due date, status, and CSV/Excel export.
- **Invoice Creation & Management**: Create invoices, void eligible unpaid invoices.
- **Payment Recording & Status Transitions**: Record received payments against invoices, automatically transition status to PARTIALLY_PAID or PAID.

#### 3.2.10 System Audit
Scoped to the currently active school context.
- **Audit Log List**: Displays timestamp, actor, branch, action type (CREATE, UPDATE, DELETE, STATUS_CHANGE), entity type, entity ID, and client IP for operations within the active school.
- **Change Diff**: Expandable inspection of oldValues vs. newValues snapshots.

---

## 4. Business Rules and Core Logic

1. **Data Isolation & Context Scope Rules**:
   - Platform Super Administrators can dynamically select any school tenant as their active operational context.
   - Every operational page (Dashboard, Organization & Branches, IAM, Curriculum, Academic Calendar, Students, Enrollments, Invoices, Audit Logs) strictly resolves queries and mutations against the active school context.
   - Non-platform administrators cannot access the school switcher and are strictly confined to their own home school. Access attempts to other school data by non-platform administrators are rejected at the data layer.
   - The School Directory is an administrative exception that reads institution metadata across the entire platform regardless of the active school context.
2. **School Context Switching Behavior**:
   - Available exclusively to Platform Super Administrators in the top navigation bar.
   - Switching schools updates the active context across all operational views, maintains persistent selection across page reloads and navigation, and automatically resets the branch selector to 「All Branches」 of the newly selected school.
   - Switching context does not alter the administrator's personal account, credentials, or assigned roles.
   - Administrator can revert to their home school at any time via a single-click action.
3. **Directory Permission & Aggregation Rules**:
   - Only users with administrator privileges can access the School Directory and view platform metrics.
   - Non-administrators are denied access and shown an unauthorized message without rendering directory data or metric cards.
   - Summary metrics aggregate live counts for all school tenants across the platform.
4. **Onboarding Validation Rules**:
   - School Name and Slug are required. Slug must be globally unique.
   - Standalone school requires exactly 1 branch. Multi-Branch school requires at least 2 branches.
   - Branch codes must be unique within the school tenant.
   - Administrator password must be at least 8 characters long and match confirmation password exactly.
5. **Active Branch Constraints & Dynamic Structure Conversion**:
   - A school tenant must never have 0 active branches. Deactivation of the last active branch is strictly blocked.
   - When branch deactivation leaves exactly 1 active branch, tenant structure automatically updates to `STANDALONE`.
   - When a branch is activated or added causing active branches to reach 2 or more, tenant structure automatically updates to `MULTI_BRANCH`.
6. **Invoice State Machine**: DRAFT -> ISSUED -> PARTIALLY_PAID -> PAID. Invoices past due date with outstanding balance transition to OVERDUE. Unsettled invoices can transition to VOID. Settled (PAID) invoices cannot be voided.
7. **Export Data Alignment Rules**: Export actions on Student Records, Enrollment Register, and Student Invoices export only the dataset matching the active search query, branch filter, and column filters on the current active school view. Export trigger buttons remain disabled when zero rows are displayed.

---

## 5. Exceptions and Edge Cases

| No. | Scenario | System Behavior |
| :--- | :--- | :--- |
| 1 | Non-platform administrator attempts to switch school context | Block request at data layer, hide school switcher in UI, and keep single-school scope |
| 2 | Non-administrator accesses School Directory | Block data rendering and display clear unauthorized access message |
| 3 | User tenant is SUSPENDED or ARCHIVED | Deny login and display tenant suspension notice |
| 4 | Platform administrator switches to another school | All operational pages update to show target school data; branch switcher resets to 「All Branches」 of target school |
| 5 | Platform administrator refreshes page or navigates between routes | Active school context persists without reverting to home school |
| 6 | Operator attempts to deactivate the last remaining active branch | Block operation with error message stating at least one active branch is required |
| 7 | Operator selects Multi-Branch structure in onboarding but supplies only 1 branch | Prevent advancing to next step and display validation message requiring 2 or more branches |
| 8 | Target class reaches maximum capacity | Display capacity warning banner when enrolling a student |
| 9 | Payment recorded exceeds remaining invoice balance | Reject submission with error message indicating overpayment |
| 10 | Table has 0 rows after applying search/filters | Export button is disabled; hovering or clicking indicates no data available for export |

---

## 6. Acceptance Criteria

1. Platform Super Administrators see the School Context Switcher in the top bar listing all onboarded schools with name, slug, structure type, and status, and can search institutions by name or slug.
2. Switching the active school updates all operational pages (Dashboard, Organization, IAM, Curriculum, Calendar, SIS, Invoices, Audit) to display data belonging exclusively to the selected school.
3. Switching school context automatically resets the global branch switcher to 「All Branches」 of the selected institution.
4. The active school context persists across page reloads and inter-page navigation until explicitly changed or returned to the home school.
5. Platform Super Administrators can click a dedicated action in the switcher to return instantly to their home school context without affecting their user account or role.
6. Non-platform administrators do not see the School Context Switcher and cannot query or mutate data outside their assigned school tenant at the data layer.
7. The School Directory remains platform-wide, displaying aggregate metrics and tenant records across all schools regardless of the currently active school selection.
8. Completing the onboarding wizard validates school name, unique slug, branch count (1 for standalone, 2+ for multi-branch), unique branch codes, valid admin email, and password criteria.
9. Deactivating branches until only 1 active branch remains updates tenant structure type to `STANDALONE`; adding or activating a second branch updates structure type to `MULTI_BRANCH`.
10. Student Records, Enrollment Register, and Student Invoices export CSV/Excel files matching the active school and branch filtered data, keeping export actions disabled when zero rows match.

---

## 7. Out of Scope

- Online payment gateway webhook processing and automated bank reconciliation.
- Automatic timetable scheduling engine and automated class allocation algorithms.
- External automated SMS/email overdue payment notifications.
- Multi-column complex custom report builder.