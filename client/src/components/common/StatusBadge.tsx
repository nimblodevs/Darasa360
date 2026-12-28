import { cn } from '@/lib/utils';

export type BadgeTone = 'neutral' | 'positive' | 'caution' | 'critical' | 'ink' | 'info';

const TONE_CLASS: Record<BadgeTone, string> = {
  neutral: 'border-border bg-muted/80 text-muted-foreground',
  positive: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  caution: 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  critical: 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-400',
  ink: 'border-primary/25 bg-primary/10 text-primary',
  info: 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-400',
};

const MARK_CLASS: Record<BadgeTone, string> = {
  neutral: 'bg-muted-foreground/60',
  positive: 'bg-emerald-500',
  caution: 'bg-amber-500',
  critical: 'bg-rose-500',
  ink: 'bg-primary',
  info: 'bg-sky-500',
};

export function StatusBadge({
  label,
  tone = 'neutral',
  className,
}: {
  label: string;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
        TONE_CLASS[tone],
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', MARK_CLASS[tone])} />
      {label}
    </span>
  );
}

export const STUDENT_STATUS_TONE: Record<string, BadgeTone> = {
  APPLICANT: 'caution',
  ACTIVE: 'positive',
  TRANSFERRED: 'neutral',
  GRADUATED: 'ink',
  WITHDRAWN: 'critical',
};

export const INVOICE_STATUS_TONE: Record<string, BadgeTone> = {
  DRAFT: 'neutral',
  ISSUED: 'ink',
  PARTIALLY_PAID: 'caution',
  PAID: 'positive',
  OVERDUE: 'critical',
  VOID: 'neutral',
};

export const TENANT_STATUS_TONE: Record<string, BadgeTone> = {
  ACTIVE: 'positive',
  TRIAL: 'caution',
  SUSPENDED: 'critical',
  ARCHIVED: 'neutral',
};

export const SUBSCRIPTION_STATUS_TONE: Record<string, BadgeTone> = {
  TRIALING: 'caution',
  ACTIVE: 'positive',
  PAST_DUE: 'critical',
  CANCELED: 'neutral',
  UNPAID: 'critical',
  INCOMPLETE: 'caution',
};

export const SCHOOL_OWNERSHIP_TONE: Record<string, BadgeTone> = {
  public: 'positive',
  private: 'ink',
};