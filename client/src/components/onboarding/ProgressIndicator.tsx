import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ProgressIndicatorProps {
  currentStep: number;
  totalSteps: number;
  labels?: string[];
  className?: string;
}

const DEFAULT_LABELS = [
  'Information',
  'Locations',
  'Documents',
  'Contact',
  'Review',
];

export function ProgressIndicator({
  currentStep,
  totalSteps,
  labels = DEFAULT_LABELS,
  className,
}: ProgressIndicatorProps) {
  const safeStep = Math.min(Math.max(currentStep, 0), totalSteps - 1);
  const progressPercent = totalSteps > 1 ? ((safeStep + 1) / totalSteps) * 100 : 100;

  return (
    <div aria-label="Onboarding progress" className={cn('space-y-3', className)}>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-semibold text-forest">
          Step <span className="tabular-nums">{safeStep + 1}</span> of{' '}
          <span className="tabular-nums">{totalSteps}</span>
        </span>
        <span className="font-medium text-muted-foreground tabular-nums">
          {Math.round(progressPercent)}% complete
        </span>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-soft">
        <div
          className="h-full rounded-full bg-forest transition-[width] duration-300 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <ol className="hidden grid-cols-5 gap-2 sm:grid lg:hidden">
        {Array.from({ length: totalSteps }).map((_, index) => {
          const isCompleted = index < safeStep;
          const isCurrent = index === safeStep;
          return (
            <li
              key={labels[index] ?? index}
              className={cn(
                'flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors',
                isCurrent && 'bg-mint/70 font-semibold text-deep',
                isCompleted && 'font-medium text-forest',
                !isCurrent && !isCompleted && 'text-muted-foreground'
              )}
            >
              <span
                className={cn(
                  'grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums',
                  isCompleted && 'bg-forest text-on-forest',
                  isCurrent && 'bg-forest text-on-forest',
                  !isCurrent && !isCompleted && 'border border-border bg-card text-muted-foreground'
                )}
              >
                {isCompleted ? <Check aria-hidden="true" className="size-3" /> : index + 1}
              </span>
              <span className="truncate">{labels[index] ?? `Step ${index + 1}`}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
