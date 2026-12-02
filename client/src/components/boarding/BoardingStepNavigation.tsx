import { Check } from 'lucide-react';

export interface BoardingNavigationStep<TStep extends string = string> {
  id: TStep;
  label: string;
  description: string;
}

interface BoardingStepNavigationProps<TStep extends string> {
  steps: BoardingNavigationStep<TStep>[];
  activeStep: TStep;
  completedSteps: string[];
  onStepChange: (step: TStep) => void;
}

export function BoardingStepNavigation<TStep extends string>({
  steps,
  activeStep,
  completedSteps,
  onStepChange,
}: BoardingStepNavigationProps<TStep>) {
  return (
    <nav aria-label="Boarding setup steps">
      <ol className="grid grid-cols-2 gap-2 pb-1 sm:grid-cols-3 xl:grid-cols-6">
        {steps.map((step, index) => {
          const complete = completedSteps.includes(step.id);
          const active = activeStep === step.id;

          return (
            <li key={step.id} className="min-w-0">
              <button
                type="button"
                aria-current={active ? 'step' : undefined}
                onClick={() => onStepChange(step.id)}
                className={`flex h-full min-h-[76px] w-full items-start gap-2 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? 'border-primary bg-primary/5 text-foreground'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                }`}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-semibold ${
                    complete
                      ? 'border-primary bg-primary text-primary-foreground'
                      : active
                        ? 'border-primary text-primary'
                        : 'border-border'
                  }`}
                >
                  {complete ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold leading-5 sm:text-sm">
                    {step.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                    {step.description}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
