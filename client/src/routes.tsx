import type { ReactNode } from 'react';
import LandingPage from './pages/LandingPage';
import NotFoundPage from './pages/NotFoundPage';
import LoginPage from './pages/LoginPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DemoStatusPage from './pages/DemoStatusPage';
import SchoolRegistrationPage from './pages/SchoolRegistrationPage';
import DashboardPage from './pages/DashboardPage';
import OrganizationPage from './pages/OrganizationPage';
import OnboardSchoolPage from './pages/OnboardSchoolPage';
import SchoolProfilePage from './pages/SchoolProfilePage';
import DocumentPreviewPage from './pages/DocumentPreviewPage';
import SchoolsPage from './pages/SchoolsPage';
import UsersPage from './pages/UsersPage';
import RolesPage from './pages/RolesPage';
import RolePermissionsPage from './pages/RolePermissionsPage';
import CurriculaPage from './pages/CurriculaPage';
import CurriculumDetailPage from './pages/CurriculumDetailPage';
import GradeLevelsPage from './pages/GradeLevelsPage';
import CalendarPage from './pages/CalendarPage';
import SchoolEventsPage from './pages/SchoolEventsPage';
import ClassroomsPage from './pages/ClassroomsPage';
import StudentsPage from './pages/StudentsPage';
import StudentDetailPage from './pages/StudentDetailPage';
import EnrollmentsPage from './pages/EnrollmentsPage';
import InvoicesPage from './pages/InvoicesPage';
import InvoiceDetailPage from './pages/InvoiceDetailPage';
import FeePaymentsPage from './pages/FeePaymentsPage';
import GeneralLedgerPage from './pages/GeneralLedgerPage';
import ChartOfAccountsPage from './pages/ChartOfAccountsPage';
import FinanceSetupPage from './pages/FinanceSetupPage';
import ExpensesPage from './pages/ExpensesPage';
import FeePlansPage from './pages/FeePlansPage';
import FeeSetupPage from './pages/FeeSetupPage';
import FeeBalancesPage from './pages/FeeBalancesPage';
import FeeLinksPage from './pages/FeeLinksPage';
import AuditLogsPage from './pages/AuditLogsPage';
import ActivitiesPage from './pages/ActivitiesPage';
import ActivityEventsPage from './pages/ActivityEventsPage';
import ActivityMembersPage from './pages/ActivityMembersPage';
import ActivitySessionsPage from './pages/ActivitySessionsPage';
import BoardingPage from './pages/BoardingPage';
import BoardingAllocationsPage from './pages/boarding/BoardingAllocationsPage';
import BoardingHostelsPage from './pages/boarding/BoardingHostelsPage';
import BoardingProfilesPage from './pages/boarding/BoardingProfilesPage';
import BoardingRoomsPage from './pages/boarding/BoardingRoomsPage';
import BoardingStaffPage from './pages/boarding/BoardingStaffPage';
import WalletPage from './pages/wallet/WalletPage';
import WalletTransactionsPage from './pages/wallet/WalletTransactionsPage';
import WalletSettlePage from './pages/wallet/WalletSettlePage';
import AdminWalletsPage from './pages/admin/AdminWalletsPage';
import AdminWalletDetailPage from './pages/admin/AdminWalletDetailPage';
import AdminWalletAdjustmentModal from './pages/admin/AdminWalletAdjustmentModal';
import AdminWalletsReconcilePage from './pages/admin/AdminWalletsReconcilePage';
import GuardianProfilePage from './pages/profile/GuardianProfilePage';
import GuardianChildrenPage from './pages/profile/GuardianChildrenPage';
import GuardianChildDetailPage from './pages/profile/GuardianChildDetailPage';
import AdminStudentGuardiansPage from './pages/admin/AdminStudentGuardiansPage';
import AdminLinkGuardianPage from './pages/admin/AdminLinkGuardianPage';
import AdminParentsPage from './pages/admin/AdminParentsPage';
import AdminParentDetailPage from './pages/admin/AdminParentDetailPage';
import AdminDemoRequestsPage from './pages/admin/AdminDemoRequestsPage';
import AdminSchoolApprovalsPage from './pages/admin/AdminSchoolApprovalsPage';
import AdminRegistrationInvitesPage from './pages/admin/AdminRegistrationInvitesPage';
import BulkSmsPage from './pages/BulkSmsPage';
import BulkSmsHistoryPage from './pages/BulkSmsHistoryPage';
import BulkSmsSettingsPage from './pages/BulkSmsSettingsPage';
import SmsMessagesPage from './pages/SmsMessagesPage';
import LibraryPage from './pages/library/LibraryPage';
import LibraryBookFormPage from './pages/library/LibraryBookFormPage';
import LibraryIssueBookPage from './pages/library/LibraryIssueBookPage';
import LibrarySetupPage from './pages/library/LibrarySetupPage';
import LibraryLoansPage from './pages/library/LibraryLoansPage';
import LibraryCategoriesPage from './pages/library/LibraryCategoriesPage';
import LibraryMembersPage from './pages/library/LibraryMembersPage';
import LibraryReservationsFinesPage from './pages/library/LibraryReservationsFinesPage';
import LibraryStocktakePage from './pages/library/LibraryStocktakePage';
import LibraryClassSetsPage from './pages/library/LibraryClassSetsPage';
import LibraryReportsPage from './pages/library/LibraryReportsPage';
import TransportSettingsPage from './pages/transport/TransportSettingsPage';
import TransportTripsPage from './pages/transport/TransportTripsPage';
import TripManifestRunnerPage from './pages/transport/TripManifestRunnerPage';
import TransportEnrolmentsPage from './pages/transport/TransportEnrolmentsPage';
import TransportRoutesPage from './pages/transport/TransportRoutesPage';
import TransportVehiclesPage from './pages/transport/TransportVehiclesPage';
import TransportReportsPage from './pages/transport/TransportReportsPage';
import VisitorsGateLogPage from './pages/visitors/VisitorsGateLogPage';
import VisitorsExpectedPage from './pages/visitors/VisitorsExpectedPage';
import VisitorsPassoutsPage from './pages/visitors/VisitorsPassoutsPage';
import VisitorsSecurityPage from './pages/visitors/VisitorsSecurityPage';
import VisitorsReportsPage from './pages/visitors/VisitorsReportsPage';
import VisitorsSettingsPage from './pages/visitors/VisitorsSettingsPage';
import GuardianNoticesPage from './pages/profile/GuardianNoticesPage';
import TeacherDashboardPage from './pages/teacher/TeacherDashboardPage';
import TeacherClassesPage from './pages/teacher/TeacherClassesPage';
import TeacherAttendancePage from './pages/teacher/TeacherAttendancePage';
import TeacherAssignmentsPage from './pages/teacher/TeacherAssignmentsPage';
import TeacherGradebookPage from './pages/teacher/TeacherGradebookPage';
import TeacherTimetablePage from './pages/teacher/TeacherTimetablePage';
import TeacherNoticesPage from './pages/teacher/TeacherNoticesPage';
import TeacherPlanningPage from './pages/teacher/TeacherPlanningPage';
import TeacherRemarksPage from './pages/teacher/TeacherRemarksPage';
import TeacherReportsPage from './pages/teacher/TeacherReportsPage';
import TeacherSelfServicePage from './pages/teacher/TeacherSelfServicePage';
import TeacherStudentProfilePage from './pages/teacher/TeacherStudentProfilePage';
import StudentPortalDashboardPage from './pages/student/StudentDashboardPage';
import StudentTimetablePage from './pages/student/StudentTimetablePage';
import StudentAcademicsPage from './pages/student/StudentAcademicsPage';
import StudentAssignmentsPage from './pages/student/StudentAssignmentsPage';
import StudentCampusPage from './pages/student/StudentCampusPage';

export interface RouteConfig {
  name: string;
  path: string;
  element: ReactNode;
  visible?: boolean;
  platformOnly?: boolean;
  /** Accessible without login. Routes without this flag require authentication. */
  public?: boolean;
}

export const routes: RouteConfig[] = [
  { name: 'Landing', path: '/landing', element: <LandingPage />, public: true },
  { name: 'Welcome', path: '/welcome', element: <LandingPage />, public: true },
  { name: 'Not Found', path: '/404', element: <NotFoundPage fullScreen />, public: true },
  { name: 'Login', path: '/login', element: <LoginPage />, public: true },
  { name: 'Reset Password', path: '/reset-password', element: <ResetPasswordPage />, public: true },
  { name: 'Demo Status', path: '/demo/status', element: <DemoStatusPage />, public: true },
  { name: 'School Registration', path: '/register', element: <SchoolRegistrationPage />, public: true },
  { name: 'Dashboard', path: '/', element: <DashboardPage /> },
  { name: 'Overview', path: '/overview', element: <DashboardPage />, visible: false },
  { name: 'Organization', path: '/organization', element: <OrganizationPage /> },
  { name: 'School Profile', path: '/school-profile', element: <SchoolProfilePage /> },
  { name: 'Document Preview', path: '/documents/preview', element: <DocumentPreviewPage />, visible: false },
  { name: 'School Directory', path: '/schools', element: <SchoolsPage />, platformOnly: true },
  { name: 'Onboard School', path: '/onboard', element: <OnboardSchoolPage />, platformOnly: true },
  { name: 'School Approvals', path: '/admin/school-approvals', element: <AdminSchoolApprovalsPage />, platformOnly: true },
  { name: 'Registration Invites', path: '/admin/registration-invites', element: <AdminRegistrationInvitesPage />, platformOnly: true },
  { name: 'Demo Requests', path: '/admin/demo-requests', element: <AdminDemoRequestsPage />, platformOnly: true },
  { name: 'Users', path: '/users', element: <UsersPage /> },
  { name: 'Roles', path: '/roles', element: <RolesPage /> },
  { name: 'Role Permissions', path: '/roles/permissions', element: <RolePermissionsPage /> },
  { name: 'Curricula', path: '/curricula', element: <CurriculaPage /> },
  { name: 'Curriculum Detail', path: '/curricula/:id', element: <CurriculumDetailPage /> },
  { name: 'Grade Levels', path: '/grade-levels', element: <GradeLevelsPage /> },
  { name: 'Academic Calendar', path: '/calendar', element: <CalendarPage /> },
  { name: 'Schedule & Events', path: '/calendar/events', element: <SchoolEventsPage /> },
  { name: 'Classrooms', path: '/classrooms', element: <ClassroomsPage /> },
  { name: 'Students', path: '/students', element: <StudentsPage /> },
  { name: 'Student Detail', path: '/students/:id', element: <StudentDetailPage /> },
  {
    name: 'Student Guardians',
    path: '/admin/students/:studentId/guardians',
    element: <AdminStudentGuardiansPage />,
    visible: false,
  },
  {
    name: 'Link Guardian',
    path: '/admin/students/:studentId/guardians/link',
    element: <AdminLinkGuardianPage />,
    visible: false,
  },
  { name: 'Parents & Guardians', path: '/admin/parents', element: <AdminParentsPage /> },
  {
    name: 'Parent Detail',
    path: '/admin/parents/:parentId',
    element: <AdminParentDetailPage />,
    visible: false,
  },
  { name: 'Enrollments', path: '/enrollments', element: <EnrollmentsPage /> },
  { name: 'Activity Members Directory', path: '/activities/members', element: <ActivityMembersPage /> },
  { name: 'Activity Members', path: '/activities/:id/members', element: <ActivityMembersPage /> },
  { name: 'Activity Sessions Directory', path: '/activities/sessions', element: <ActivitySessionsPage /> },
  { name: 'Activity Sessions', path: '/activities/:id/sessions', element: <ActivitySessionsPage /> },
  { name: 'Activity Events Directory', path: '/activities/events', element: <ActivityEventsPage /> },
  { name: 'Activity Events', path: '/activities/:id/events', element: <ActivityEventsPage /> },
  { name: 'Co-curricular Activities', path: '/activities', element: <ActivitiesPage /> },
  { name: 'Invoices', path: '/invoices', element: <InvoicesPage /> },
  { name: 'Invoice View', path: '/invoices/:id', element: <InvoiceDetailPage />, visible: false },
  { name: 'Fee Payments', path: '/finance/payments', element: <FeePaymentsPage /> },
  { name: 'General Ledger', path: '/finance/ledger', element: <GeneralLedgerPage /> },
  { name: 'Chart of Accounts', path: '/finance/accounts', element: <ChartOfAccountsPage /> },
  { name: 'Fee Plans', path: '/finance/fees', element: <FeePlansPage /> },
  { name: 'Setup Fee Plan', path: '/finance/fees/setup', element: <FeeSetupPage /> },
  { name: 'Student Balances', path: '/finance/fees/balances', element: <FeeBalancesPage /> },
  { name: 'Class Links', path: '/finance/fees/links', element: <FeeLinksPage /> },
  { name: 'Finance Setup', path: '/finance/setup', element: <FinanceSetupPage /> },
  { name: 'Expenses & Budgets', path: '/finance/expenses', element: <ExpensesPage /> },
  { name: 'My Profile', path: '/profile', element: <GuardianProfilePage /> },
  { name: 'My Children', path: '/profile/children', element: <GuardianChildrenPage /> },
  { name: 'Notices & Gate Passes', path: '/profile/notices', element: <GuardianNoticesPage /> },
  {
    name: 'Child Detail',
    path: '/profile/children/:studentId',
    element: <GuardianChildDetailPage />,
    visible: false,
  },
  { name: 'My Wallet', path: '/wallet', element: <WalletPage /> },
  { name: 'Wallet Transactions', path: '/wallet/transactions', element: <WalletTransactionsPage /> },
  { name: 'Settle Invoices', path: '/wallet/settle', element: <WalletSettlePage />, visible: false },
  { name: 'Student Wallets', path: '/admin/wallets', element: <AdminWalletsPage /> },
  {
    name: 'Wallet Reconciliation',
    path: '/admin/wallets/reconcile',
    element: <AdminWalletsReconcilePage />,
    platformOnly: true,
  },
  {
    name: 'Wallet Detail',
    path: '/admin/wallets/:parentId',
    element: <AdminWalletDetailPage />,
    visible: false,
  },
  {
    name: 'Credit Wallet',
    path: '/admin/wallets/:parentId/credit',
    element: <AdminWalletAdjustmentModal mode="CREDIT" />,
    visible: false,
  },
  {
    name: 'Debit Wallet',
    path: '/admin/wallets/:parentId/debit',
    element: <AdminWalletAdjustmentModal mode="DEBIT" />,
    visible: false,
  },
  { name: 'Boarding', path: '/boarding', element: <BoardingPage /> },
  { name: 'Boarding Hostels', path: '/boarding/hostels', element: <BoardingHostelsPage /> },
  { name: 'Boarding Rooms & Beds', path: '/boarding/rooms', element: <BoardingRoomsPage /> },
  { name: 'Boarding Student Profiles', path: '/boarding/profiles', element: <BoardingProfilesPage /> },
  { name: 'Boarding Bed Allocations', path: '/boarding/allocations', element: <BoardingAllocationsPage /> },
  { name: 'Boarding Hostel Staff', path: '/boarding/staff', element: <BoardingStaffPage /> },
  { name: 'Library Setup', path: '/library/setup', element: <LibrarySetupPage /> },
  { name: 'Library', path: '/library', element: <LibraryPage /> },
  { name: 'Circulation & Loans', path: '/library/loans', element: <LibraryLoansPage /> },
  { name: 'Issue Library Book', path: '/library/issue', element: <LibraryIssueBookPage /> },
  { name: 'Categories & Shelves', path: '/library/categories', element: <LibraryCategoriesPage /> },
  { name: 'Members & Clearance', path: '/library/members', element: <LibraryMembersPage /> },
  { name: 'Reservations & Fines', path: '/library/reservations', element: <LibraryReservationsFinesPage /> },
  { name: 'Stocktake & Weeding', path: '/library/stocktake', element: <LibraryStocktakePage /> },
  { name: 'Class Sets', path: '/library/class-sets', element: <LibraryClassSetsPage /> },
  { name: 'Library Reports', path: '/library/reports', element: <LibraryReportsPage /> },
  { name: 'Add Library Book', path: '/library/new', element: <LibraryBookFormPage /> },
  { name: 'Edit Library Book', path: '/library/books/:bookId/edit', element: <LibraryBookFormPage /> },
  { name: 'Edit Library Book Legacy', path: '/library/:bookId/edit', element: <LibraryBookFormPage />, visible: false },
  { name: 'Bulk SMS', path: '/communications/sms', element: <BulkSmsPage /> },
  { name: 'Bulk SMS History', path: '/communications/sms/history', element: <BulkSmsHistoryPage /> },
  { name: 'Bulk SMS Settings', path: '/communications/sms/settings', element: <BulkSmsSettingsPage /> },
  { name: 'SMS Messages', path: '/communications/messages', element: <SmsMessagesPage /> },
  { name: 'Transport Settings', path: '/transport/settings', element: <TransportSettingsPage /> },
  { name: 'Live Trips & Boarding', path: '/transport/trips', element: <TransportTripsPage /> },
  { name: 'Trip Manifest Runner', path: '/transport/trips/:id', element: <TripManifestRunnerPage /> },
  { name: 'Student Enrolments', path: '/transport/enrolments', element: <TransportEnrolmentsPage /> },
  { name: 'Routes & Stops', path: '/transport/routes', element: <TransportRoutesPage /> },
  { name: 'School Fleet', path: '/transport/vehicles', element: <TransportVehiclesPage /> },
  { name: 'Transport Reports', path: '/reports/transport', element: <TransportReportsPage /> },
  { name: 'Visitor Gate Log', path: '/visitors', element: <VisitorsGateLogPage /> },
  { name: 'Expected Visits', path: '/visitors/expected', element: <VisitorsExpectedPage /> },
  { name: 'Student Passouts', path: '/visitors/passouts', element: <VisitorsPassoutsPage /> },
  { name: 'Safeguarding Watchlist', path: '/visitors/security', element: <VisitorsSecurityPage /> },
  { name: 'Gate Reports', path: '/visitors/reports', element: <VisitorsReportsPage /> },
  { name: 'Gate Settings', path: '/visitors/settings', element: <VisitorsSettingsPage /> },
  { name: 'Teacher Portal', path: '/teacher', element: <TeacherDashboardPage /> },
  { name: 'Teacher Classes', path: '/teacher/classes', element: <TeacherClassesPage /> },
  {
    name: 'Teacher Student Profile',
    path: '/teacher/classes/:streamId/students/:studentId',
    element: <TeacherStudentProfilePage />,
    visible: false,
  },
  { name: 'Teacher Attendance', path: '/teacher/attendance', element: <TeacherAttendancePage /> },
  { name: 'Teacher Grading', path: '/teacher/gradebook', element: <TeacherGradebookPage /> },
  { name: 'Teacher Assignments', path: '/teacher/assignments', element: <TeacherAssignmentsPage /> },
  { name: 'Teacher Remarks', path: '/teacher/remarks', element: <TeacherRemarksPage /> },
  { name: 'Teacher Planning', path: '/teacher/planning', element: <TeacherPlanningPage /> },
  { name: 'Teacher Timetable', path: '/teacher/timetable', element: <TeacherTimetablePage /> },
  { name: 'Teacher Notices', path: '/teacher/notices', element: <TeacherNoticesPage /> },
  { name: 'Teacher Reports', path: '/teacher/reports', element: <TeacherReportsPage /> },
  { name: 'Teacher Profile & Leave', path: '/teacher/me', element: <TeacherSelfServicePage /> },
  { name: 'Student Portal', path: '/student', element: <StudentPortalDashboardPage /> },
  { name: 'Student Timetable', path: '/student/timetable', element: <StudentTimetablePage /> },
  { name: 'Student Academics', path: '/student/academics', element: <StudentAcademicsPage /> },
  { name: 'Student Assignments', path: '/student/assignments', element: <StudentAssignmentsPage /> },
  { name: 'Student Campus Life', path: '/student/campus', element: <StudentCampusPage /> },
  { name: 'Audit Logs', path: '/audit-logs', element: <AuditLogsPage /> },
];