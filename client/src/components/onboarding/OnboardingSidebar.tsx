import { Link } from 'react-router-dom';
import { BookOpen, GraduationCap, Layers, ShieldCheck } from 'lucide-react';
import {
  OnboardingStepper,
  type OnboardingStepDescriptor,
} from '@/components/onboarding/OnboardingStepper';

const BENEFITS = [
  {
    icon: GraduationCap,
    title: 'A trusted school identity',
    copy: 'Your name, identifiers, motto, and crest become the foundation of every record.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified compliance & contacts',
    copy: 'Certificates, administrators, and official school channels stay organized together.',
  },
  {
    icon: Layers,
    title: 'Ready for day one',
    copy: 'Complete setup once so branches, classrooms, and finance modules follow immediately.',
  },
];

interface OnboardingSidebarProps {
  steps: readonly OnboardingStepDescriptor[];
  currentStep: number;
  progress: number;
  onSelectStep?: (stepIndex: number) => void;
}

export function OnboardingSidebar({
  steps,
  currentStep,
  progress,
  onSelectStep,
}: OnboardingSidebarProps) {
  return (
    <aside className="relative flex flex-col justify-between overflow-hidden bg-sidebar px-6 py-7 text-white lg:px-8 lg:py-9">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background:
            'radial-gradient(circle at 20% 15%, rgba(47,143,91,0.42), transparent 45%), radial-gradient(circle at 90% 85%, rgba(167,215,188,0.16), transparent 40%)',
        }}
      />

      <div className="relative">
        <Link to="/" className="mb-7 flex w-fit items-center gap-3 transition-opacity hover:opacity-90">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
            <BookOpen aria-hidden="true" className="size-5 text-mint-strong" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-wide text-white">Darasa360°</p>
            <p className="truncate text-xs text-white/65">School onboarding workspace</p>
          </div>
        </Link>

        <h1 className="max-w-xs text-2xl font-semibold tracking-tight text-balance text-white lg:text-[28px] lg:leading-tight">
          Let&apos;s set up your school
        </h1>
        <p className="mt-2.5 max-w-xs text-xs leading-relaxed text-white/75 sm:text-sm">
          Walk through school identity, locations, compliance documents, and administrator
          accounts to launch a live school workspace.
        </p>

        <div className="mt-8 hidden lg:block">
          <OnboardingStepper
            steps={steps}
            currentStep={currentStep}
            onSelectStep={onSelectStep}
          />
        </div>
      </div>

      <div className="relative mt-8 space-y-5">
        <div className="hidden space-y-3.5 border-t border-white/12 pt-5 lg:block">
          {BENEFITS.map((benefit) => (
            <div key={benefit.title} className="flex gap-3">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/8 ring-1 ring-white/12">
                <benefit.icon aria-hidden="true" className="size-3.5 text-mint-strong" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">{benefit.title}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-white/65">{benefit.copy}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-white/8 p-3.5 ring-1 ring-white/12">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-white/85">Setup progress</span>
            <span className="font-semibold text-mint-strong tabular-nums">{progress}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full rounded-full bg-mint-strong transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
