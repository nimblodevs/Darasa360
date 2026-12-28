import { Link } from 'react-router-dom';
import { PageContainer } from '@/components/common/PageContainer';
import { useWorkspace } from '@/contexts/WorkspaceContext';

export function Footer() {
  const { tenant, currentBranchId, branchName } = useWorkspace();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-line-soft bg-surface/70 px-3 py-3.5 text-xs text-muted-foreground sm:px-4 md:px-5 print:hidden">
      <PageContainer
        width="wide"
        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-ink">
            {tenant?.name ?? 'Darasa360°'}
          </span>
          <span aria-hidden="true" className="text-line-strong">
            ·
          </span>
          <span>Scope: {branchName(currentBranchId)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link to="/" className="transition-colors hover:text-forest">
            Dashboard
          </Link>
          <Link to="/students" className="transition-colors hover:text-forest">
            Students
          </Link>
          <Link to="/invoices" className="transition-colors hover:text-forest">
            Invoices
          </Link>
          <span className="text-muted-foreground/80">© {year} Darasa360°</span>
        </div>
      </PageContainer>
    </footer>
  );
}
