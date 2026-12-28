import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface OnboardingStepDescriptor {
  readonly id: string;
  readonly title: string;
  readonly description: string;
}

interface OnboardingStepperProps {
  steps: readonly OnboardingStepDescriptor[];
  currentStep: number;
  onSelectStep?: (stepIndex: number) => void;
}

export function OnboardingStepper({
  steps,
  currentStep,
  onSelectStep,
}: OnboardingStepperProps) {
  return (
    <ol className="space-y-0" aria-label="Onboarding steps">
      {steps.map((step, index) => {
        const complete = index < currentStep;
        const active = index === currentStep;
        const canJump = Boolean(onSelectStep && complete);

        return (
          <li key={step.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums transition-colors',
                  complete && 'border-mint-strong bg-mint-strong text-[#0b261b]',
                  active && 'border-white bg-white text-[#146343] shadow-sm dark:border-mint-strong dark:bg-mint-strong dark:text-[#081c13]',
                  !complete && !active && 'border-white/30 bg-white/5 text-white/70'
                )}
              >
                {complete ? <Check aria-hidden="true" className="size-4" strokeWidth={2.5} /> : index + 1}
              </span>
              {index < steps.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'my-1 min-h-6 w-px flex-1',
                    complete ? 'bg-mint-strong' : 'bg-white/20'
                  )}
                />
              ) : null}
            </div>

            <div className={cn('pb-6', index === steps.length - 1 && 'pb-0')}>
              {canJump ? (
                <button
                  type="button"
                  onClick={() => onSelectStep?.(index)}
                  className="text-left text-sm font-semibold text-mint-strong transition-colors hover:text-white focus-visible:underline focus-visible:outline-none"
                >
                  {step.title}
                </button>
              ) : (
                <p
                  className={cn(
                    'text-sm font-semibold',
                    active ? 'text-white' : complete ? 'text-mint-strong' : 'text-white/75'
                  )}
                >
                  {step.title}
                </p>
              )}
              <p className="mt-0.5 text-xs leading-relaxed text-white/65">{step.description}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
