import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, FileSpreadsheet, Receipt, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';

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

const STAGES: Array<{
  key: FinanceCycleStage;
  step: string;
  label: string;
  caption: string;
  to: string;
  icon: typeof FileSpreadsheet;
}> = [
  {
    key: 'plans',
    step: '01',
    label: 'Fee plans',
    caption: 'Structures, classes & letters',
    to: '/finance/fees',
    icon: FileSpreadsheet,
  },
  {
    key: 'invoices',
    step: '02',
    label: 'Invoices',
    caption: 'Student bills & balances',
    to: '/invoices',
    icon: Receipt,
  },
  {
    key: 'payments',
    step: '03',
    label: 'Fee payments',
    caption: 'Receipts & ledger postings',
    to: '/finance/payments',
    icon: Wallet,
  },
];

export function FinanceCycleHeader({
  stage,
  title,
  description,
  scopeLabel,
  actions,
  counts,
  subNav,
}: FinanceCycleHeaderProps) {
  const stageCount = (key: FinanceCycleStage): number | undefined => {
    if (!counts) return undefined;
    if (key === 'plans') return counts.plans;
    if (key === 'invoices') return counts.invoices;
    return counts.payments;
  };

  return (
    <header className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">
            <span>Finance</span>
            <span className="mx-1.5 text-muted-foreground/60" aria-hidden="true">
              /
            </span>
            <span className="text-foreground">
              {STAGES.find((s) => s.key === stage)?.label ?? title}
            </span>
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

      {/* Connected 3-Stage Fee Cycle Strip */}
      <nav
        aria-label="Fee billing cycle"
        className="grid grid-cols-1 divide-y divide-border border-t border-border bg-page/45 md:grid-cols-3 md:divide-x md:divide-y-0"
      >
        {STAGES.map((item, idx) => {
          const Icon = item.icon;
          const active = stage === item.key;
          const count = stageCount(item.key);
          return (
            <Link
              key={item.key}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group relative flex items-center justify-between gap-3 px-5 py-3 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active ? 'bg-card' : 'hover:bg-soft/60'
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-colors',
                    active
                      ? 'border-forest bg-forest text-on-forest'
                      : 'border-border bg-card text-muted-foreground group-hover:text-foreground'
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                      {item.step}
                    </span>
                    <span
                      className={cn(
                        'truncate text-sm font-semibold',
                        active ? 'text-foreground' : 'text-foreground/80 group-hover:text-foreground'
                      )}
                    >
                      {item.label}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{item.caption}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {typeof count === 'number' ? (
                  <span
                    className={cn(
                      'font-mono text-xs font-semibold tabular-nums',
                      active ? 'text-forest' : 'text-muted-foreground'
                    )}
                  >
                    {count}
                  </span>
                ) : null}
                {idx < STAGES.length - 1 ? (
                  <ChevronRight className="hidden h-4 w-4 text-muted-foreground/50 md:block" />
                ) : null}
              </div>

              {active ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-forest"
                />
              ) : null}
            </Link>
          );
        })}
      </nav>

      {subNav ? <div className="border-t border-border bg-card px-4 py-2.5">{subNav}</div> : null}
    </header>
  );
}
