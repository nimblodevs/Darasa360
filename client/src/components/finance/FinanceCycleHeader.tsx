import type { ReactNode } from 'react';

export type FinanceCycleStage = 'plans' | 'invoices' | 'payments';

interface FinanceCycleHeaderProps {
  stage: FinanceCycleStage;
  title: string;
  description: string;
  scopeLabel?: string;
  actions?: ReactNode;
  counts?: {
    plans?: number;
    invoices?: number;
    payments?: number;
  };
  subNav?: ReactNode;
}

export function FinanceCycleHeader({
  title,
  description,
  scopeLabel,
  actions,
  subNav,
}: FinanceCycleHeaderProps) {
  return (
    <header className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">
            <span>Finance</span>
            {scopeLabel ? (
              <>
                <span className="mx-1.5 text-muted-foreground/60" aria-hidden="true">
                  ·
                </span>
                <span>{scopeLabel}</span>
              </>
            ) : null}
          </p>
          <h1 className="mt-1 text-balance text-2xl font-bold tracking-tight text-foreground md:text-[28px]">
            {title}
          </h1>
          <p className="mt-1 max-w-2xl text-pretty text-sm text-muted-foreground">{description}</p>
        </div>

        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>

      {subNav ? <div className="border-t border-border bg-card px-4 py-2.5">{subNav}</div> : null}
    </header>
  );
}
