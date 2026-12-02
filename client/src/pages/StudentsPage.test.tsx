import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StudentsPage from './StudentsPage';
import type { Student } from '@/types/types';

const mockStudents: Student[] = [
  {
    id: 'stu-1',
    tenant_id: 'ten-1',
    branch_id: 'br-1',
    admission_number: 'ADM-2026-001',
    first_name: 'Aisha',
    last_name: 'Kimani',
    date_of_birth: '2012-05-14',
    gender: 'Female',
    status: 'ACTIVE',
    sensitive_data: { blood_group: 'O+' },
    created_at: '2026-01-10T08:00:00Z',
    updated_at: '2026-01-10T08:00:00Z',
  },
  {
    id: 'stu-2',
    tenant_id: 'ten-1',
    branch_id: 'br-1',
    admission_number: 'ADM-2026-002',
    first_name: 'Brian',
    last_name: 'Otieno',
    date_of_birth: '2011-09-22',
    gender: 'Male',
    status: 'APPLICANT',
    sensitive_data: {},
    created_at: '2026-01-12T08:00:00Z',
    updated_at: '2026-01-12T08:00:00Z',
  },
];

const mockFetchStudents = vi.fn();
const mockCreateStudent = vi.fn();
const mockLogAudit = vi.fn();

vi.mock('@/lib/api', () => ({
  fetchStudents: () => mockFetchStudents(),
  createStudent: (payload: unknown) => mockCreateStudent(payload),
  updateStudent: vi.fn(),
  deleteStudent: vi.fn(),
  logAudit: (entry: unknown) => mockLogAudit(entry),
}));

vi.mock('@/contexts/WorkspaceContext', () => ({
  ALL_BRANCHES: 'all',
  inScope: () => true,
  useWorkspace: () => ({
    tenant: { id: 'ten-1', name: 'Cedar Grove Schools' },
    currentBranchId: 'all',
    scopedBranches: [{ id: 'br-1', name: 'Main Campus' }],
    branchName: (id: string | null | undefined) => (id ? 'Main Campus' : 'All branches'),
  }),
}));

function renderStudentsPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <StudentsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('StudentsPage', () => {
  beforeEach(() => {
    mockFetchStudents.mockReset();
    mockCreateStudent.mockReset();
    mockLogAudit.mockReset();
    mockFetchStudents.mockResolvedValue(mockStudents);
    mockCreateStudent.mockResolvedValue(undefined);
    mockLogAudit.mockResolvedValue(undefined);
  });

  it('renders loaded students and filters them by search query', async () => {
    const user = userEvent.setup();
    renderStudentsPage();

    expect(await screen.findByText('Aisha Kimani')).toBeInTheDocument();
    expect(screen.getByText('Brian Otieno')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search students'), 'Aisha');

    await waitFor(() => {
      expect(screen.getByText('Aisha Kimani')).toBeInTheDocument();
      expect(screen.queryByText('Brian Otieno')).not.toBeInTheDocument();
    });
  });

  it('validates required fields in the New student dialog', async () => {
    const user = userEvent.setup();
    renderStudentsPage();

    await screen.findByText('Aisha Kimani');
    await user.click(screen.getByRole('button', { name: 'New student' }));
    await user.click(screen.getByRole('button', { name: 'Create student' }));

    expect(await screen.findByText('Admission number is required.')).toBeInTheDocument();
    expect(screen.getByText('First name is required.')).toBeInTheDocument();
    expect(screen.getByText('Last name is required.')).toBeInTheDocument();
    expect(mockCreateStudent).not.toHaveBeenCalled();
  });
});
