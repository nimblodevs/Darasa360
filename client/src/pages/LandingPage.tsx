import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ClipboardCheck,
  GraduationCap,
  Layers3,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { LoadingBlock } from '@/components/common/EmptyState';
import { ThemeControl } from '@/components/common/ThemeControl';
import { useAuth } from '@/contexts/AuthContext';

const features = [
  {
    icon: BookOpen,
    title: 'A clear school foundation',
    description:
      'Keep school identity, branches, contacts, ownership details, and important documents connected.',
    preview: 'Identity · branches · documents',
    color: 'bg-mint text-forest',
  },
  {
    icon: UsersRound,
    title: 'People and admissions',
    description:
      'Bring admission applications together with student, parent, teacher, and staff records.',
    preview: 'Applications · learners · families',
    color: 'bg-mint text-forest',
  },
  {
    icon: GraduationCap,
    title: 'Academic life',
    description:
      'Connect academic years and terms with classes, enrolments, attendance, and assessments.',
    preview: 'Years · classes · attendance',
    color: 'bg-mint text-forest',
  },
  {
    icon: ShieldCheck,
    title: 'Finance and staff operations',
    description:
      'Keep fee structures, invoices, payments, wallets, and ledger records in the school context.',
    preview: 'Fees · payments · wallets',
    color: 'bg-mint text-forest',
  },
] as const;

const setupSteps = [
  {
    title: 'School information',
    description: 'Identity, school type, motto, vision, and mission',
  },
  {
    title: 'Location details',
    description: 'School location or branch details',
  },
  {
    title: 'School documents',
    description: 'Registration and fire-safety certificates',
  },
  {
    title: 'Contact information',
    description: 'Official school contact details',
  },
  {
    title: 'Review and confirmation',
    description: 'Check the details before submitting',
  },
] as const;

function Brand() {
  return (
    <Link
      to="/"
      aria-label="Darasa360° home"
      className="inline-flex items-center gap-3 rounded-xl focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none"
    >
      <span className="flex size-9 items-center justify-center rounded-[13px] bg-forest text-on-forest shadow-[0_7px_18px_-8px_rgba(26,107,69,0.8)] sm:size-10 sm:rounded-[14px]">
        <BookOpen aria-hidden="true" className="size-4 sm:size-5" />
      </span>
      <span>
        <span translate="no" className="block text-[14px] font-bold tracking-tight text-deep sm:text-[15px]">
          Darasa<span className="text-forest">360°</span>
        </span>
        <span className="hidden whitespace-nowrap text-[10px] font-semibold tracking-[0.12em] text-muted-foreground min-[380px]:block">
          SCHOOL MANAGEMENT
        </span>
      </span>
    </Link>
  );
}

function ProductPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[570px]">
      <div
        aria-hidden="true"
        className="absolute -inset-8 rounded-[3rem] blur-2xl"
        style={{
          background:
            'radial-gradient(ellipse at center, var(--landing-preview-glow), transparent 68%)',
        }}
      />
      <div className="relative rounded-[1.75rem] border border-line-strong bg-surface p-3 shadow-[0_32px_90px_-38px_rgba(13,47,34,0.35)] sm:p-4">
        <div className="overflow-hidden rounded-[1.2rem] border border-line-soft bg-soft">
          <div className="flex items-center justify-between border-b border-line-soft bg-surface px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-[10px] bg-forest text-on-forest">
                <BookOpen aria-hidden="true" className="size-4" />
              </span>
              <span>
                <span className="block text-xs font-bold text-deep">School operations</span>
                <span className="block text-[10px] text-muted-foreground">
                  An illustrative workspace
                </span>
              </span>
            </div>
            <span className="hidden rounded-full bg-mint-soft px-2.5 py-1 text-[10px] font-semibold text-forest sm:inline-flex">
              Schema-led
            </span>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Connected records
                </p>
                <h3 className="mt-1 text-base font-bold tracking-tight text-deep">
                  One school, many moving parts.
                </h3>
              </div>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-mint text-forest">
                <Layers3 aria-hidden="true" className="size-4" />
              </span>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {features.map(({ icon: Icon, title, preview, color }) => (
                <div
                  key={title}
                  className="flex min-w-0 items-center gap-3 rounded-2xl border border-line-soft bg-surface p-3.5"
                >
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${color}`}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-deep">{title}</span>
                    <span className="mt-0.5 block text-[10px] leading-4 text-muted-foreground">
                      {preview}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-line-soft bg-surface px-4 py-3 sm:px-5">
            <span className="text-[10px] text-muted-foreground">
              Built around connected school records
            </span>
            <span className="flex items-center gap-1.5 text-[10px] font-semibold text-forest">
              School · people · learning
              <GraduationCap aria-hidden="true" className="size-3.5" />
            </span>
          </div>
        </div>
      </div>
      <div className="absolute -bottom-5 -left-2 hidden items-center gap-2 rounded-2xl border border-line-strong bg-surface px-4 py-3 shadow-[0_18px_45px_-24px_rgba(13,47,34,0.38)] sm:flex">
        <span className="flex size-8 items-center justify-center rounded-xl bg-mint text-forest">
          <Check aria-hidden="true" className="size-4" />
        </span>
        <span>
          <span className="block text-[11px] font-bold text-deep">Connected by school</span>
          <span className="block text-[10px] text-muted-foreground">
            From branches to learner records
          </span>
        </span>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page p-6">
        <LoadingBlock label="Checking your session…" />
      </div>
    );
  }
  if (user) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-page">
      <header className="relative z-10 border-b-0 bg-page">
        <nav
          aria-label="Main navigation"
          className="mx-auto flex min-h-[68px] max-w-7xl items-center justify-between gap-2 px-3.5 sm:min-h-[76px] sm:gap-5 sm:px-8 lg:px-10"
        >
          <Brand />
          <div className="hidden items-center gap-8 md:flex">
            <a
              href="#features"
              className="text-sm font-medium text-accent transition-colors hover:text-accent-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none"
            >
              What it covers
            </a>
            <a
              href="#getting-started"
              className="text-sm font-medium text-accent transition-colors hover:text-accent-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none"
            >
              Getting started
            </a>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3">
            <ThemeControl />
            <Link
              to="/login"
              className="inline-flex min-h-10 items-center whitespace-nowrap rounded-xl px-2 py-2 text-xs font-semibold text-accent transition-colors hover:bg-soft hover:text-accent-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none sm:px-4 sm:text-sm"
            >
              Sign in
            </Link>
            <Link
              to="/onboard"
              className="inline-flex min-h-10 items-center gap-1 whitespace-nowrap rounded-xl bg-forest px-2.5 py-2 text-[11px] font-semibold text-on-forest shadow-[0_8px_18px_-10px_rgba(26,107,69,0.75)] transition-all hover:bg-forest-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none sm:gap-2 sm:px-4 sm:text-sm"
            >
              Get started
              <ArrowUpRight aria-hidden="true" className="size-3.5 text-on-forest sm:size-4" />
            </Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="relative isolate">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background:
                'radial-gradient(ellipse at 76% 38%, var(--landing-glow-primary), transparent 35%), radial-gradient(ellipse at 0% 5%, var(--landing-glow-secondary), transparent 30%)',
            }}
          />
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-16 pt-10 sm:gap-14 sm:px-8 sm:pb-28 sm:pt-20 lg:grid-cols-[0.93fr_1.07fr] lg:gap-10 lg:px-10 lg:pb-32 lg:pt-24">
            <div className="relative z-10 max-w-xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-forest shadow-sm">
                <Sparkles aria-hidden="true" className="size-3.5" />
                A connected foundation for school life
              </span>
              <h1 className="mt-6 text-[2.15rem] font-semibold leading-[1.08] tracking-[-0.055em] text-deep min-[380px]:text-[2.6rem] sm:mt-7 sm:text-6xl lg:text-[4.25rem]">
                Your whole school,
                <br />
                <span className="relative inline-block text-forest">
                  thoughtfully
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 290 14"
                    className="absolute -bottom-1 left-0 w-full text-mint-strong"
                    fill="none"
                  >
                    <path
                      d="M4 9C72 3 190 2 286 8"
                      stroke="currentColor"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>{' '}
                connected.
              </h1>
              <p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
                Bring school and branch records, admissions, people, academics, and
                day-to-day operations into one school management system.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  to="/onboard"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-on-forest shadow-[0_12px_25px_-13px_rgba(26,107,69,0.85)] transition-all hover:-translate-y-0.5 hover:bg-forest-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none"
                >
                  Get started for your school
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
                <a
                  href="#features"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-5 text-sm font-semibold text-accent transition-colors hover:border-accent/30 hover:bg-soft hover:text-accent-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none"
                >
                  Explore what it covers
                  <ArrowDown aria-hidden="true" className="size-4 text-forest" />
                </a>
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Check aria-hidden="true" className="size-3.5 text-forest" />
                  School and branch records
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check aria-hidden="true" className="size-3.5 text-forest" />
                  Learners, families, and staff
                </span>
              </div>
            </div>

            <div className="relative lg:pl-2">
              <ProductPreview />
            </div>
          </div>
          <a
            href="#features"
            aria-label="Explore Darasa360° features"
            className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-accent transition-colors hover:text-accent-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none lg:inline-flex"
          >
            Scroll to explore
            <ArrowDown aria-hidden="true" className="size-3.5" />
          </a>
        </section>

        <section id="features" className="scroll-mt-10 border-y border-line-soft bg-surface py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-forest">
                A better foundation
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-deep sm:text-4xl">
                School operations, connected
              </h2>
              <p className="mt-4 text-sm leading-6 text-muted-foreground sm:text-base">
                The schema brings school identity, people, learning, and operations into a
                shared school context.
              </p>
            </div>

            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {features.map(({ icon: Icon, title, description }) => (
                <article
                  key={title}
                  className="group rounded-2xl border border-line-soft bg-soft p-6 transition-all duration-200 hover:-translate-y-1 hover:border-mint-strong hover:shadow-[0_20px_45px_-32px_rgba(13,47,34,0.35)] sm:p-7"
                >
                  <div className="flex size-11 items-center justify-center rounded-2xl bg-mint text-forest">
                    <Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
                  </div>
                  <h3 className="mt-6 text-lg font-semibold tracking-tight text-deep">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="getting-started" className="scroll-mt-10 bg-mint-soft py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:px-10">
            <div className="max-w-lg">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-forest">
                School onboarding
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-deep sm:text-4xl">
                Start with a complete school profile.
              </h2>
              <p className="mt-4 text-sm leading-6 text-muted-foreground sm:text-base">
                Follow the same guided flow used to add school information, locations,
                required documents, and contacts before review.
              </p>
              <Link
                to="/onboard"
                className="mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-on-forest transition-colors hover:bg-forest-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none"
              >
                Start school setup
                <ArrowRight aria-hidden="true" className="size-4 text-on-forest" />
              </Link>
            </div>

            <div className="rounded-[1.75rem] border border-line-strong bg-surface p-5 shadow-[0_24px_65px_-42px_rgba(13,47,34,0.3)] sm:p-7">
              <div className="flex items-start gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-mint text-forest">
                  <ClipboardCheck aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-deep">Five clear steps</h3>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    The onboarding flow follows the information your school needs to provide.
                  </p>
                </div>
              </div>
              <ol className="mt-6 space-y-3">
                {setupSteps.map(({ title, description }, index) => (
                  <li
                    key={title}
                    className="flex items-center gap-3 rounded-xl bg-soft px-4 py-3"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-xs font-semibold text-forest">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-deep">{title}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {description}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section className="bg-sidebar px-5 py-16 text-center text-white sm:px-8 sm:py-20">
          <div className="mx-auto max-w-2xl">
            <span className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-white/10 text-mint-strong">
              <BookOpen aria-hidden="true" className="size-5" />
            </span>
            <h2 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
              A clearer picture of your school starts here.
            </h2>
            <p className="mt-3 text-sm leading-6 text-white/70 sm:text-base">
              Create your school profile, then build from a foundation shaped around your
              school’s records.
            </p>
            <Link
              to="/onboard"
              className="mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-on-forest transition-colors hover:bg-forest-dark focus-visible:ring-4 focus-visible:ring-mint-strong/40 focus-visible:outline-none"
            >
              Get started
              <ArrowUpRight aria-hidden="true" className="size-4 text-on-forest" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t-0 bg-page px-5 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Brand />
          <p className="text-center text-xs text-muted-foreground">
            © {new Date().getFullYear()} Darasa360°. School management, made simple.
          </p>
          <div className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
            <Link
              className="inline-flex min-h-10 items-center px-2 text-accent transition-colors hover:text-accent-dark"
              to="/login"
            >
              Sign in
            </Link>
            <Link
              className="inline-flex min-h-10 items-center px-2 text-accent transition-colors hover:text-accent-dark"
              to="/onboard"
            >
              School setup
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;
