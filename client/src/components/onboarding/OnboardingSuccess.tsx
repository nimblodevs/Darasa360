import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  Clock,
  RotateCcw,
  School,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { OnboardingOwnershipFormValue } from '@/schemas/onboardingSchema';
import type { OnboardSchoolResult } from '@/types/types';

interface OnboardingSuccessProps {
  result: OnboardSchoolResult;
  ownerships: OnboardingOwnershipFormValue[];
  onReset: () => void;
}

export function OnboardingSuccess({ result, ownerships, onReset }: OnboardingSuccessProps) {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col items-center rounded-2xl border border-line bg-card px-5 py-10 text-center shadow-xs sm:px-10 sm:py-12">
      <div className="relative mb-6">
        <span className="flex size-20 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 shadow-inner">
          <Clock className="size-10" strokeWidth={1.75} />
        </span>
        <span className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full bg-card text-forest shadow-md ring-1 ring-line">
          <ShieldCheck className="size-4" />
        </span>
      </div>

      <p className="text-xs font-semibold tracking-[0.16em] text-forest uppercase">
        Onboarding complete · Pending approval
      </p>
      <h1 className="mt-2 max-w-lg text-balance text-2xl font-semibold tracking-tight text-deep sm:text-3xl">
        {result.tenant_name} submitted for approval
      </h1>
      <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
        Workspace <span className="font-mono font-medium text-foreground">{result.slug}</span> has
        been staged with{' '}
        <span className="font-semibold text-foreground tabular-nums">{result.branch_count}</span>{' '}
        {result.branch_count === 1 ? 'branch' : 'branches'} and primary administrator{' '}
        <span className="font-medium text-foreground">{result.admin_email}</span>. Activation will
        complete once a platform super admin reviews and approves the onboarding submission.
      </p>

      {ownerships.length > 0 ? (
        <section className="mt-7 w-full max-w-xl rounded-xl border border-line bg-page/70 p-4 text-left sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-deep">School admin account details</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                The first ownership contact is staged as the primary school administrator.
              </p>
            </div>
            <Building2 aria-hidden="true" className="size-4 shrink-0 text-forest" />
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {ownerships.map((admin, index) => (
              <div
                key={admin.id || `${admin.schoolAdminEmail}-${index}`}
                className="rounded-lg border border-line bg-card p-3.5 text-xs"
              >
                <p className="font-semibold text-deep">
                  {index === 0 ? 'Primary school admin' : `Additional owner / admin ${index}`}
                </p>
                <p className="mt-1.5 font-medium text-foreground">{admin.schoolAdminName || '—'}</p>
                <p className="mt-0.5 break-all text-muted-foreground">
                  {admin.schoolAdminEmail || result.admin_email}
                </p>
                <p className="mt-0.5 text-muted-foreground tabular-nums">
                  {admin.schoolAdminMobile || '—'}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-8 flex w-full flex-col flex-wrap items-center justify-center gap-3 sm:w-auto sm:flex-row">
        <Button asChild className="w-full whitespace-nowrap sm:w-auto">
          <Link to="/admin/school-approvals">
            <ClipboardCheck className="size-4" />
            Review in approval queue
          </Link>
        </Button>
        <Button variant="outline" asChild className="w-full whitespace-nowrap sm:w-auto">
          <Link to={`/school-profile?schoolId=${encodeURIComponent(result.tenant_id)}`}>
            <School className="size-4" />
            View school profile
          </Link>
        </Button>
        <Button variant="outline" asChild className="w-full whitespace-nowrap sm:w-auto">
          <Link to="/schools">
            Open school directory
            <ArrowRight className="size-4" />
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onReset}
          className="w-full whitespace-nowrap sm:w-auto"
        >
          <RotateCcw className="size-4" />
          Onboard another school
        </Button>
      </div>
    </section>
  );
}
