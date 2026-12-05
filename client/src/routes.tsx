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
import FeePlansPage from './pages/FeePlansPage';
import FeeSetupPage from './pages/FeeSetupPage';
import FeeBalancesPage from './pages/FeeBalancesPage';
import FeeLinksPage from './pages/FeeLinksPage';
import AuditLogsPage from './pages/AuditLogsPage';
import ActivitiesPage from './pages/ActivitiesPage';
import ActivityMembersPage from './pages/ActivityMembersPage';
import BoardingPage from './pages/BoardingPage';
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
  { name: 'Activity Members', path: '/activities/:id/members', element: <ActivityMembersPage /> },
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
  { name: 'My Profile', path: '/profile', element: <GuardianProfilePage /> },
  { name: 'My Children', path: '/profile/children', element: <GuardianChildrenPage /> },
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
  { name: 'SMS Messages', path: '/communications/messages', element: <SmsMessagesPage /> },
  { name: 'Audit Logs', path: '/audit-logs', element: <AuditLogsPage /> },
];