import React, { useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Send,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import heroCampusImg from '@/assets/images/african_academy_campus_1796366282825.jpg';
import courtyardImg from '@/assets/images/darasa_campus_courtyard_1796277036850.jpg';
import classroomImg from '@/assets/images/interactive_modern_classroom_1796366283813.jpg';
import bursarImg from '@/assets/images/school_bursar_finance_1796366284439.jpg';
import { LoadingBlock } from '@/components/common/EmptyState';
import { ThemeControl } from '@/components/common/ThemeControl';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

if (
  typeof window !== 'undefined' &&
  typeof (window as unknown as { IntersectionObserver?: unknown }).IntersectionObserver === 'undefined'
) {
  (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    readonly root = null;
    readonly rootMargin = '';
    readonly thresholds: number[] = [];
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  };
}

interface RolePreview {
  role: string;
  discipline: string;
  title: string;
  summary: string;
  kpis: { label: string; value: string; hint: string }[];
  highlightActions: string[];
  snapshotTitle: string;
  snapshotQueue: { label: string; value: string; emphasis?: boolean }[];
}

const rolePreviews: Record<string, RolePreview> = {
  principal: {
    role: 'School Principal',
    discipline: 'Executive Oversight',
    title: 'Cross-campus governance and live roster health',
    summary:
      'Monitor daily learner attendance across campuses, review compliance certificates before term inspections, and steer branch leadership from one calm workspace.',
    kpis: [
      { label: 'Overall Attendance', value: '98.4%', hint: 'Across 3 regional branches' },
      { label: 'Enrolled Learners', value: '1,420', hint: 'CBC & secondary cohorts' },
      { label: 'Faculty Active', value: '78 / 80', hint: '2 on planned academic leave' },
    ],
    highlightActions: [
      'Approve term academic calendars and assessment windows',
      'Inspect Ministry registration, fire-safety, and health clearances',
      'Review cross-branch fee collection velocity and arrears',
    ],
    snapshotTitle: 'Term 1 2026 · Multi-Branch Summary',
    snapshotQueue: [
      { label: 'Main Campus Attendance', value: '98.7% Present', emphasis: true },
      { label: 'Pending Admissions Review', value: '12 Applications' },
      { label: 'Campus Safety Clearances', value: '3 / 3 Verified', emphasis: true },
    ],
  },
  bursar: {
    role: 'Campus Bursar',
    discipline: 'Finance & General Ledger',
    title: 'Cashless fee invoicing and audited parent wallets',
    summary:
      'Issue term invoices with tuition, boarding, and transport line items, accept cashless settlements, trigger Bulk SMS fee reminders, and keep double-entry books balanced.',
    kpis: [
      { label: 'Today Collections', value: 'KSh 842.5k', hint: 'Direct cashless settlements' },
      { label: 'Reconciliation Rate', value: '99.8%', hint: 'M-Pesa, bank & wallet matched' },
      { label: 'Overdue Reminders', value: '14 Queued', hint: 'Brilio & Africa’s Talking SMS' },
    ],
    highlightActions: [
      'Generate batch term fee invoices by grade level and boarding status',
      'Reconcile guardian digital wallets with immutable reason codes',
      'Dispatch overdue fee balance alerts via Brilio or Africa’s Talking',
    ],
    snapshotTitle: 'Bursar Ledger · Daily Reconciliation',
    snapshotQueue: [
      { label: 'Term 1 Fee Settlement', value: 'KSh 842,500 Cleared', emphasis: true },
      { label: 'Overdue SMS Reminder Batch', value: '50 / 50 Delivered', emphasis: true },
      { label: 'Trial Balance Variance', value: '0.00 KES' },
    ],
  },
  dean: {
    role: 'Academic Dean',
    discipline: 'Curriculum & Scheduling',
    title: 'Conflict-free timetabling and competency assessments',
    summary:
      'Build weekly lesson allocations that protect double periods, resolve teacher and room clashes before term opens, and run multi-track CBC grading ladders cleanly.',
    kpis: [
      { label: 'Weekly Periods', value: '420', hint: 'Zero scheduling conflicts' },
      { label: 'Teacher Load', value: '92%', hint: 'Balanced weekly allocation' },
      { label: 'CBC Rubric Tiers', value: '4 Levels', hint: 'EE, ME, AE, BE calibrated' },
    ],
    highlightActions: [
      'Validate master timetables against teacher and lab constraints',
      'Assign emergency teacher substitutions without breaking double periods',
      'Publish term assessment ladders and learner progress cards',
    ],
    snapshotTitle: 'Master Timetable · Weekly Verification',
    snapshotQueue: [
      { label: 'Form 3 Math Double Period', value: '08:00 – 09:20' },
      { label: 'Teacher Substitution Queue', value: '0 Unassigned', emphasis: true },
      { label: 'CBC Term Rubric Grading', value: '96% Submitted' },
    ],
  },
  guardian: {
    role: 'Parent & Guardian',
    discipline: 'Family Portal',
    title: 'Clear child records, SMS updates, and instant fee payments',
    summary:
      'Inspect itemized fee balances across linked children, settle tuition from a prepaid family wallet, receive instant Bulk SMS notices, and request weekend boarding exeats.',
    kpis: [
      { label: 'Wallet Balance', value: 'KSh 14,250', hint: 'Ready for tuition & canteen' },
      { label: 'Linked Children', value: '2 Students', hint: 'Joy (Gr. 6) · Kevin (Form 2)' },
      { label: 'Term Fee Status', value: 'Cleared', hint: 'Receipt #RCP-2026-081 ready' },
    ],
    highlightActions: [
      'Top up the family wallet and allocate balances across invoices',
      'Download timestamped official fee clearance receipts anytime',
      'Submit and verify digital exeat permissions for boarding students',
    ],
    snapshotTitle: 'Family Portal · Guardian Overview',
    snapshotQueue: [
      { label: 'Term 1 Tuition Statement', value: 'Cleared', emphasis: true },
      { label: 'Weekend Exeat Request', value: 'Housemaster Approved', emphasis: true },
      { label: 'Attendance & SMS Alerts', value: 'Active (+254712•••678)' },
    ],
  },
};

const setupSteps = [
  {
    step: '01',
    title: 'School information',
    description: 'Identity, registration number, school type, motto, and core values.',
  },
  {
    step: '02',
    title: 'Location details',
    description: 'Campuses, regional branches, physical address, and GPS coordinates.',
  },
  {
    step: '03',
    title: 'School documents',
    description: 'Ministry registration, fire-safety certificate, and health clearances.',
  },
  {
    step: '04',
    title: 'Contact information',
    description: 'Official school email, administrative telephone, and bursar office channels.',
  },
  {
    step: '05',
    title: 'Review and confirmation',
    description: 'Verify institutional records before launching your school instance.',
  },
] as const;

const faqItems = [
  {
    q: 'How does Darasa360° support CBC and 8-4-4 curriculum structures?',
    a: 'Darasa360° uses a configurable curriculum engine. Schools can manage Kenya CBC four-tier competency rubrics (Exceeding, Meeting, Approaching, Below Expectations) alongside percentage-based secondary grading scales, complete with custom subject areas and term ladders.',
  },
  {
    q: 'How does Bulk SMS parent alerting work with Brilio and Africa’s Talking?',
    a: 'Schools can choose either Brilio Technologies or the Africa’s Talking SMS gateway from the Communications workspace. Darasa360° automatically targets overdue fee guardians, classrooms, or grade cohorts, normalizes East African numbers to E.164 format, and chunks batches at 50 recipients per request.',
  },
  {
    q: 'Can our institution manage multiple campuses under one workspace?',
    a: 'Yes. Darasa360° enforces multi-branch tenant isolation. Principals and directors review cross-campus metrics in one place, while branch administrators, bursars, housemasters, and teachers work strictly within their assigned campus scope.',
  },
  {
    q: 'How does the cashless guardian wallet prevent fee leakage?',
    a: 'Each family wallet links directly to student invoices and a double-entry general ledger. Top-ups and invoice settlements create immutable journal entries with idempotency protection so bursars reconcile bank and mobile money records with zero drift.',
  },
  {
    q: 'Is residential boarding management optional for day schools?',
    a: 'Yes. Boarding is an opt-in module. When enabled, housemasters gain single-gender hostel allocation, evening and lights-out roll-call tracking, per-term property checklists, and guardian-confirmed exeat gate passes.',
  },
];

function ImageWithFallback({
  src,
  alt,
  fallbackTitle,
  className,
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
  loading?: 'eager' | 'lazy';
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn(
          'flex h-full w-full flex-col items-center justify-center bg-soft px-6 text-center',
          className
        )}
      >
        <p className="font-serif text-lg text-ink">{fallbackTitle}</p>
        <p className="mt-1 max-w-xs text-xs text-muted-foreground">{alt}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function TimetableConflictDemo() {
  const [scenario, setScenario] = useState<'teacher_clash' | 'resolved'>('teacher_clash');

  const scheduleSlots = [
    {
      day: 'Mon',
      p1: 'English (Gr 8A)',
      p2:
        scenario === 'teacher_clash'
          ? 'Math · Mr. Otieno (Double-booked)'
          : 'Math · Mrs. Wanjiku',
      p3: 'Kiswahili (Gr 8A)',
    },
    { day: 'Tue', p1: 'Science Lab 1', p2: 'Social Studies', p3: 'Creative Arts' },
    { day: 'Wed', p1: 'French (Gr 8A)', p2: 'Physical Education', p3: 'CRE / IRE' },
    { day: 'Thu', p1: 'Agriculture Lab', p2: 'Music Cohort', p3: 'Library Period' },
    { day: 'Fri', p1: 'Assembly & Homeroom', p2: 'Math Double Period', p3: 'Clubs & Societies' },
  ];

  return (
    <div className="rounded-xl border border-border bg-surface p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-forest">Timetable Validation · Interactive Demo</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight text-foreground">
            Spot teacher double-bookings before term begins
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Test how Darasa360° detects overlapping teacher assignments and applies a clean substitution.
          </p>
        </div>

        <div className="shrink-0">
          {scenario === 'teacher_clash' ? (
            <button
              type="button"
              onClick={() => setScenario('resolved')}
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-forest px-4 py-2 text-xs font-semibold text-on-forest transition-colors duration-150 hover:bg-forest-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
            >
              <Wand2 aria-hidden="true" className="size-3.5" />
              Apply substitution
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setScenario('teacher_clash')}
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-border bg-page px-4 py-2 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Simulate conflict
            </button>
          )}
        </div>
      </div>

      <div className="mt-5">
        <AnimatePresence mode="wait">
          {scenario === 'teacher_clash' ? (
            <motion.div
              key="clash-alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-error-border bg-error-soft px-4 py-3 text-xs text-error"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
                <span>
                  <strong>Scheduling conflict:</strong> Mr. Otieno is assigned to Grade 8A and Grade 9B during Period 2.
                </span>
              </div>
              <span className="font-mono tabular-nums font-semibold">1 conflict</span>
            </motion.div>
          ) : (
            <motion.div
              key="resolved-alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-mint-strong bg-mint-soft px-4 py-3 text-xs text-forest"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                <span>
                  <strong>Schedule cleared:</strong> Mrs. Wanjiku assigned to Period 2. All 420 weekly slots valid.
                </span>
              </div>
              <span className="font-mono tabular-nums font-semibold">0 conflicts</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="py-2.5 pr-4 font-semibold">Day</th>
              <th className="px-4 py-2.5 font-semibold">Period 1 (08:00 – 08:45)</th>
              <th className="px-4 py-2.5 font-semibold">Period 2 (08:45 – 09:30)</th>
              <th className="py-2.5 pl-4 font-semibold">Period 3 (09:45 – 10:30)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {scheduleSlots.map((row) => (
              <tr key={row.day}>
                <td className="py-3 pr-4 font-semibold text-foreground">{row.day}</td>
                <td className="px-4 py-3 text-muted-foreground">{row.p1}</td>
                <td className="px-4 py-3">
                  {row.day === 'Mon' ? (
                    <span
                      className={cn(
                        'inline-block rounded-md px-2.5 py-1 font-medium transition-colors duration-150',
                        scenario === 'teacher_clash'
                          ? 'bg-error-soft text-error font-semibold'
                          : 'bg-mint-soft text-forest'
                      )}
                    >
                      {row.p2}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{row.p2}</span>
                  )}
                </td>
                <td className="py-3 pl-4 text-muted-foreground">{row.p3}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InstitutionalFeeCalculator() {
  const [learners, setLearners] = useState<number>(850);
  const [campuses, setCampuses] = useState<number>(2);
  const [avgTuition, setAvgTuition] = useState<number>(45000);

  const termThroughput = learners * avgTuition;
  const hoursSavedMonthly = Math.round(learners * 0.04 + campuses * 8);
  const walletTransactions = Math.round(learners * 3.4);

  return (
    <div className="rounded-xl border border-border bg-surface p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-2 border-b border-border pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-forest">Term Operations Estimator</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight text-foreground">
            Estimate administrative hours saved per term
          </h3>
        </div>
        <p className="text-xs text-muted-foreground">
          Adjust enrollment, branch count, and average term tuition
        </p>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
        <div className="space-y-6">
          <div>
            <div className="flex justify-between text-xs font-semibold">
              <label htmlFor="slider-learners" className="text-foreground">
                Enrolled Learners
              </label>
              <span className="font-mono tabular-nums font-bold text-forest">
                {learners.toLocaleString()} Students
              </span>
            </div>
            <input
              id="slider-learners"
              type="range"
              min={150}
              max={3000}
              step={50}
              value={learners}
              onChange={(e) => setLearners(Number(e.target.value))}
              className="mt-2.5 h-2 w-full cursor-pointer accent-forest"
            />
            <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
              <span>150</span>
              <span>1,500</span>
              <span>3,000+</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold">
              <label htmlFor="slider-campuses" className="text-foreground">
                Campuses / Regional Branches
              </label>
              <span className="font-mono tabular-nums font-bold text-forest">
                {campuses} Campus{campuses > 1 ? 'es' : ''}
              </span>
            </div>
            <input
              id="slider-campuses"
              type="range"
              min={1}
              max={6}
              step={1}
              value={campuses}
              onChange={(e) => setCampuses(Number(e.target.value))}
              className="mt-2.5 h-2 w-full cursor-pointer accent-forest"
            />
            <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
              <span>1 campus</span>
              <span>3 branches</span>
              <span>6 campuses</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold">
              <label htmlFor="slider-tuition" className="text-foreground">
                Average Term Tuition per Learner
              </label>
              <span className="font-mono tabular-nums font-bold text-forest">
                KSh {avgTuition.toLocaleString()}
              </span>
            </div>
            <input
              id="slider-tuition"
              type="range"
              min={15000}
              max={150000}
              step={5000}
              value={avgTuition}
              onChange={(e) => setAvgTuition(Number(e.target.value))}
              className="mt-2.5 h-2 w-full cursor-pointer accent-forest"
            />
            <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
              <span>KSh 15k</span>
              <span>KSh 80k</span>
              <span>KSh 150k</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-border rounded-xl border border-border bg-page">
          <div className="p-5">
            <p className="text-xs text-muted-foreground">Term Invoiced Volume</p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
              KSh {(termThroughput / 1_000_000).toFixed(1)}M
            </p>
            <p className="mt-1 text-xs font-medium text-forest">Cashless fee settlement</p>
          </div>

          <div className="p-5">
            <p className="text-xs text-muted-foreground">Admin Hours Saved</p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-forest">
              ~{hoursSavedMonthly} hrs/mo
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Billing &amp; roster prep</p>
          </div>

          <div className="p-5">
            <p className="text-xs text-muted-foreground">Wallet Transactions</p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
              {walletTransactions.toLocaleString()} / term
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Tuition, canteen &amp; trips</p>
          </div>

          <div className="p-5">
            <p className="text-xs text-muted-foreground">Ledger Variance</p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-forest">0.00</p>
            <p className="mt-1 text-xs text-muted-foreground">Double-entry audited</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { user, loading } = useAuth();
  const [activeRoleKey, setActiveRoleKey] = useState<string>('principal');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [inquirySubmitted, setInquirySubmitted] = useState(false);
  const [inquiryError, setInquiryError] = useState<string | null>(null);
  const [inquiryForm, setInquiryForm] = useState({
    name: '',
    email: '',
    schoolName: '',
    learnerCount: '250-500',
  });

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

  const activeRole = rolePreviews[activeRoleKey] ?? rolePreviews.principal;

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = inquiryForm.name.trim();
    const trimmedEmail = inquiryForm.email.trim();
    if (!trimmedName) {
      setInquiryError('Please enter your name so our onboarding team knows who to address.');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setInquiryError('Please enter a valid school email address.');
      return;
    }
    setInquiryError(null);
    setInquirySubmitted(true);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen overflow-x-clip bg-page text-foreground">
        {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
        <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-md">
          <nav
            aria-label="Main navigation"
            className="mx-auto flex h-16 max-w-[100rem] items-center justify-between gap-8 px-3 sm:px-5 lg:px-6"
          >
            {/* Zone 1: Single text element wordmark */}
            <Link
              to="/"
              translate="no"
              className="shrink-0 whitespace-nowrap font-serif text-xl tracking-tight text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
            >
              Darasa<span className="text-forest">360°</span>
            </Link>

            {/* Zone 2: 5 concise single-line text links */}
            <div className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
              <a
                href="#capabilities"
                className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
              >
                Capabilities
              </a>
              <a
                href="#tour"
                className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
              >
                Role Tour
              </a>
              <a
                href="#calculator"
                className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
              >
                Estimator
              </a>
              <a
                href="#getting-started"
                className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
              >
                Onboarding
              </a>
              <Link
                to="/login"
                className="shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
              >
                Sign in
              </Link>
            </div>

            {/* Zone 3: Single primary action */}
            <div className="flex shrink-0 items-center gap-3">
              <Link
                to="/login"
                className="shrink-0 whitespace-nowrap text-sm font-medium text-foreground underline-offset-4 hover:underline md:hidden"
              >
                Sign in
              </Link>
              <Link
                to="/onboard"
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-on-forest transition-colors duration-150 hover:bg-forest-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
              >
                Get started
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </nav>
        </header>

        <main>
          {/* PROPOSITION: Hero Split + Full-Width Proof Strip */}
          <section className="border-b border-border bg-surface py-14 sm:py-20 lg:py-24">
            <div className="mx-auto max-w-[100rem] px-3 sm:px-5 lg:px-6">
              <div className="grid items-stretch gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
                {/* Left Column */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col justify-center"
                >
                  <p className="text-xs font-medium text-forest">
                    Multi-Branch School Operations · Kenya CBC &amp; 8-4-4
                  </p>

                  <h1 className="mt-4 max-w-2xl text-balance font-serif text-[clamp(2.25rem,4.2vw,3.75rem)] leading-[1.08] font-normal tracking-tight text-ink">
                    Your whole school,{' '}
                    <span className="italic text-forest">thoughtfully</span> connected.
                  </h1>

                  <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
                    Unify student admissions, conflict-free master timetables, cashless parent
                    wallets, double-entry fee ledgers, bulk SMS alerts, and boarding care in one
                    audited workspace.
                  </p>

                  <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Link
                      to="/onboard"
                      className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest px-6 py-2.5 text-sm font-semibold text-on-forest transition-colors duration-150 hover:bg-forest-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                    >
                      Get started for your school
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                    <Link
                      to="/login"
                      className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-border bg-page px-5 py-2.5 text-sm font-semibold text-foreground transition-colors duration-150 hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                    >
                      Open demo workspace
                      <ArrowUpRight aria-hidden="true" className="size-4 text-muted-foreground" />
                    </Link>
                  </div>

                  {/* Zero-pill unboxed metadata */}
                  <div className="mt-8 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                    <span>Branch-isolated permissions</span>
                    <span aria-hidden="true">·</span>
                    <span>Cashless family wallets</span>
                    <span aria-hidden="true">·</span>
                    <span>Brilio &amp; Africa’s Talking Bulk SMS</span>
                    <span aria-hidden="true">·</span>
                    <span>Ministry compliance tracking</span>
                  </div>
                </motion.div>

                {/* Right Column: Dominant Focal Campus Visual */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col overflow-hidden rounded-xl border border-border bg-page"
                >
                  <div className="relative min-h-[280px] flex-1 overflow-hidden bg-soft">
                    <ImageWithFallback
                      src={heroCampusImg}
                      alt="Modern Kenyan school campus courtyard with stone buildings and students walking between classes"
                      fallbackTitle="Darasa360° Campus Operations"
                      loading="eager"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <div className="absolute right-5 bottom-5 left-5 flex flex-wrap items-end justify-between gap-3 text-white">
                      <div>
                        <p className="text-xs font-medium text-mint-strong">
                          Nairobi Multi-Campus Network
                        </p>
                        <p className="mt-0.5 text-sm font-semibold">
                          Term 1 2026 Academic Session Live
                        </p>
                      </div>
                      <span className="font-mono text-xs font-medium tabular-nums text-white/90">
                        1,420 Enrolled · 3 Branches
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-border border-t border-border bg-surface px-4 py-4 text-center">
                    <div>
                      <p className="font-mono text-base font-bold tabular-nums text-foreground">
                        98.4%
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Attendance</p>
                    </div>
                    <div>
                      <p className="font-mono text-base font-bold tabular-nums text-forest">
                        99.8%
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Fee Reconciled</p>
                    </div>
                    <div>
                      <p className="font-mono text-base font-bold tabular-nums text-foreground">
                        0
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Timetable Clashes</p>
                    </div>
                  </div>
                </motion.div>
              </div>

              {/* 4-Column KPI Impact Strip directly below hero split */}
              <div className="mt-14 grid grid-cols-2 divide-border border-t border-border pt-10 lg:grid-cols-4 lg:divide-x">
                <div className="pb-6 pr-6 lg:pb-0">
                  <p className="font-mono text-2xl font-bold tabular-nums text-forest sm:text-3xl">
                    4.8 hrs
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-foreground">
                    Saved weekly per teacher
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Automated lesson blocks &amp; substitutions
                  </p>
                </div>
                <div className="pb-6 pl-4 lg:px-8 lg:pb-0">
                  <p className="font-mono text-2xl font-bold tabular-nums text-forest sm:text-3xl">
                    100%
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-foreground">
                    Cashless wallet ledger
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    M-Pesa, bank &amp; guardian wallet sync
                  </p>
                </div>
                <div className="pt-4 pr-6 lg:px-8 lg:pt-0">
                  <p className="font-mono text-2xl font-bold tabular-nums text-forest sm:text-3xl">
                    50 / req
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-foreground">
                    Auto-batched Bulk SMS
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Via Brilio &amp; Africa’s Talking gateways
                  </p>
                </div>
                <div className="pt-4 pl-4 lg:pl-8 lg:pt-0">
                  <p className="font-mono text-2xl font-bold tabular-nums text-forest sm:text-3xl">
                    0.00 KES
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-foreground">
                    Unreconciled fee drift
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Double-entry verified student accounts
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* CAPABILITIES: Asymmetric Bento Grid with Editorial Numbering */}
          <section id="capabilities" className="scroll-mt-16 border-b border-border bg-page py-20 sm:py-24">
            <div className="mx-auto max-w-[100rem] px-3 sm:px-5 lg:px-6">
              <div className="flex flex-col justify-between gap-4 border-b border-border pb-8 md:flex-row md:items-end">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium text-forest">Platform Architecture</p>
                  <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-ink sm:text-4xl">
                    School operations, connected
                  </h2>
                </div>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  Six integrated modules built to keep academics, bursary accounts, boarding rosters,
                  and guardian communication aligned every term.
                </p>
              </div>

              <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {/* 01. Span 2 */}
                <article className="flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-surface p-6 md:col-span-2 lg:p-8">
                  <div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-mono font-semibold text-forest">01</span>
                      <span>CBC Four-Tier Rubrics · 8-4-4 · Master Timetables</span>
                    </div>
                    <h3 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                      01. Timetable Engine &amp; Competency Assessments
                    </h3>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                      Build weekly class schedules that guard double-period slots, resolve teacher
                      and science lab clashes automatically, and grade learners across Kenyan CBC
                      competency tiers or percentage scales.
                    </p>
                  </div>

                  <div className="mt-6">
                    <div className="aspect-[16/8] w-full overflow-hidden rounded-lg border border-border bg-soft">
                      <ImageWithFallback
                        src={classroomImg}
                        alt="Teacher guiding students on tablets inside a sunlit modern school classroom"
                        fallbackTitle="Classroom & Timetable Operations"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                      <span>Teacher Substitutions · Room Allocations · Subject Tracks</span>
                      <span className="font-mono tabular-nums font-medium text-forest">
                        420 weekly periods verified
                      </span>
                    </div>
                  </div>
                </article>

                {/* 02. Span 1 */}
                <article className="flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-surface p-6 lg:p-7">
                  <div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-mono font-semibold text-forest">02</span>
                      <span>Double-Entry · M-Pesa &amp; Wallet</span>
                    </div>
                    <h3 className="mt-3 text-lg font-bold tracking-tight text-foreground">
                      02. Parent Wallets &amp; General Ledger
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Guardians maintain a prepaid digital balance for term tuition and canteen
                      charges while bursars review pre-ledger drafts and Chart of Accounts journals.
                    </p>
                  </div>

                  <div className="mt-6">
                    <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border border-border bg-soft">
                      <ImageWithFallback
                        src={bursarImg}
                        alt="School bursar reconciling fee invoices alongside a financial dashboard"
                        fallbackTitle="Bursary & General Ledger"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                      <span className="text-muted-foreground">Idempotent settlements</span>
                      <span className="font-mono tabular-nums font-semibold text-forest">
                        KSh 0.00 drift
                      </span>
                    </div>
                  </div>
                </article>

                {/* 03. Bulk SMS (New!) */}
                <article className="flex flex-col justify-between rounded-xl border border-border bg-surface p-6 lg:p-7">
                  <div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-mono font-semibold text-forest">03</span>
                      <span>Brilio &amp; Africa’s Talking</span>
                    </div>
                    <h3 className="mt-3 text-lg font-bold tracking-tight text-foreground">
                      03. Bulk SMS &amp; Parent Alerts
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Target overdue fee balances, specific classrooms, or CSV recipient sheets
                      through either Brilio Technologies or Africa’s Talking using your school’s
                      approved Sender ID.
                    </p>
                  </div>

                  <div className="mt-6 space-y-2 border-t border-border pt-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Supported gateways</span>
                      <span className="font-medium text-foreground">Brilio v1 · AT SDK</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Phone normalization</span>
                      <span className="font-mono tabular-nums font-medium text-forest">
                        E.164 (+254...)
                      </span>
                    </div>
                  </div>
                </article>

                {/* 04. Boarding & Hostels */}
                <article className="flex flex-col justify-between rounded-xl border border-border bg-surface p-6 lg:p-7">
                  <div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-mono font-semibold text-forest">04</span>
                      <span>Opt-In Residential Module</span>
                    </div>
                    <h3 className="mt-3 text-lg font-bold tracking-tight text-foreground">
                      04. Boarding, Hostels &amp; Exeats
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Manage single-gender hostels, bed allocations, evening and lights-out roll
                      calls, per-term property checklists, and guardian-confirmed exeat gate passes.
                    </p>
                  </div>

                  <div className="mt-6">
                    <div className="aspect-[16/9] w-full overflow-hidden rounded-lg border border-border bg-soft">
                      <ImageWithFallback
                        src={courtyardImg}
                        alt="Timber and stone school residential courtyard surrounded by pine trees"
                        fallbackTitle="Boarding & Hostel Care"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                      <span className="text-muted-foreground">Roll-call &amp; exeat audit</span>
                      <span className="font-medium text-forest">Housemaster approved</span>
                    </div>
                  </div>
                </article>

                {/* 05. Library & Branch Governance */}
                <article className="flex flex-col justify-between rounded-xl border border-border bg-surface p-6 lg:p-7">
                  <div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-mono font-semibold text-forest">05</span>
                      <span>Circulation &amp; Governance</span>
                    </div>
                    <h3 className="mt-3 text-lg font-bold tracking-tight text-foreground">
                      05. Library Desk &amp; Multi-Branch Scope
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Track copy accessions, active student and staff loans, and overdue fines while
                      isolating staff access strictly by module permission and branch assignment.
                    </p>
                  </div>

                  <div className="mt-6 space-y-2 border-t border-border pt-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Active borrower tracking</span>
                      <span className="font-mono tabular-nums font-medium text-foreground">
                        Copy-level barcodes
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Data isolation</span>
                      <span className="font-medium text-forest">Tenant &amp; branch scoped</span>
                    </div>
                  </div>
                </article>
              </div>

              {/* Embedded Live Timetable Demo */}
              <div className="mt-10">
                <TimetableConflictDemo />
              </div>
            </div>
          </section>

          {/* ROLE TOUR: Interactive Workspace Switcher */}
          <section id="tour" className="scroll-mt-16 border-b border-border bg-surface py-20 sm:py-24">
            <div className="mx-auto max-w-[100rem] px-3 sm:px-5 lg:px-6">
              <div className="mx-auto max-w-2xl text-center">
                <p className="text-xs font-medium text-forest">Role-Based Workspaces</p>
                <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-ink sm:text-4xl">
                  Built for every desk on campus.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Principals, bursars, academic deans, and guardians see only the records and
                  controls relevant to their responsibility.
                </p>

                <div
                  role="tablist"
                  aria-label="School role preview selector"
                  className="mt-8 inline-flex flex-wrap items-center justify-center gap-1 rounded-lg bg-soft p-1"
                >
                  {Object.entries(rolePreviews).map(([key, data]) => {
                    const isActive = activeRoleKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveRoleKey(key)}
                        className={cn(
                          'whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest',
                          isActive
                            ? 'bg-surface text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {data.role}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-12 rounded-xl border border-border bg-page p-6 sm:p-8 lg:p-10">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeRoleKey}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-semibold text-forest">{activeRole.discipline}</span>
                        <span aria-hidden="true">·</span>
                        <span>{activeRole.role}</span>
                      </div>
                      <h3 className="mt-2 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                        {activeRole.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                        {activeRole.summary}
                      </p>

                      <div className="mt-6 grid grid-cols-3 gap-4 border-y border-border py-5">
                        {activeRole.kpis.map((kpi) => (
                          <div key={kpi.label} className="min-w-0">
                            <p className="font-mono text-lg font-bold tabular-nums text-foreground sm:text-xl">
                              {kpi.value}
                            </p>
                            <p className="mt-0.5 truncate text-xs font-semibold text-foreground">
                              {kpi.label}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">{kpi.hint}</p>
                          </div>
                        ))}
                      </div>

                      <ul className="mt-6 space-y-2.5">
                        {activeRole.highlightActions.map((action) => (
                          <li key={action} className="flex items-start gap-2.5 text-sm text-foreground">
                            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-forest" />
                            <span>{action}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-8">
                        <Link
                          to="/login"
                          className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-forest px-4 py-2 text-xs font-semibold text-on-forest transition-colors duration-150 hover:bg-forest-dark"
                        >
                          Open {activeRole.role} demo
                          <ArrowRight aria-hidden="true" className="size-3.5" />
                        </Link>
                      </div>
                    </div>

                    {/* Clean single-level surface snapshot without nested card clutter */}
                    <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-6">
                      <div>
                        <div className="flex items-center justify-between border-b border-border pb-4">
                          <span className="text-xs font-semibold text-foreground">
                            {activeRole.snapshotTitle}
                          </span>
                          <span className="text-xs text-muted-foreground">Demo View</span>
                        </div>

                        <div className="divide-y divide-border">
                          {activeRole.snapshotQueue.map((row) => (
                            <div
                              key={row.label}
                              className="flex items-center justify-between gap-4 py-4 text-xs"
                            >
                              <span className="text-muted-foreground">{row.label}</span>
                              <span
                                className={cn(
                                  'font-mono tabular-nums font-semibold',
                                  row.emphasis ? 'text-forest' : 'text-foreground'
                                )}
                              >
                                {row.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4 border-t border-border pt-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground">Audit Trail Integrity</span>
                          <span className="inline-flex items-center gap-1 font-medium text-forest">
                            <ShieldCheck aria-hidden="true" className="size-3.5" />
                            Active
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Every financial posting, grade entry, and exeat approval records actor ID and timestamp.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </section>

          {/* PROOF & INSTITUTIONAL OUTCOMES (Adjacent to capabilities & tour) */}
          <section id="impact" className="scroll-mt-16 border-b border-border bg-page py-20 sm:py-24">
            <div className="mx-auto max-w-[100rem] px-3 sm:px-5 lg:px-6">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-forest">Operational Evidence</p>
                <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-ink sm:text-4xl">
                  Measured results from Kenyan campuses.
                </h2>
              </div>

              <div className="mt-12 grid gap-8 border-t border-border pt-10 md:grid-cols-3">
                <article className="flex flex-col justify-between">
                  <div>
                    <p className="font-mono text-2xl font-bold tabular-nums text-forest">99.2%</p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      Tuition collected before mid-term break
                    </p>
                    <blockquote className="mt-4 text-sm leading-relaxed text-muted-foreground">
                      “Pairing cashless guardian wallets with automated Brilio fee reminders
                      eliminated manual bank slip queues in our bursar office within one term.”
                    </blockquote>
                  </div>
                  <div className="mt-6 border-t border-border pt-4 text-xs">
                    <p className="font-semibold text-foreground">Sarah Ochieng</p>
                    <p className="text-muted-foreground">
                      Chief Financial Officer · Greenhills Campuses
                    </p>
                  </div>
                </article>

                <article className="flex flex-col justify-between">
                  <div>
                    <p className="font-mono text-2xl font-bold tabular-nums text-forest">
                      0 clashes
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      Across 420 weekly subject periods
                    </p>
                    <blockquote className="mt-4 text-sm leading-relaxed text-muted-foreground">
                      “The timetable checker caught over 30 room and teacher overlaps before opening
                      day that our old spreadsheets routinely missed.”
                    </blockquote>
                  </div>
                  <div className="mt-6 border-t border-border pt-4 text-xs">
                    <p className="font-semibold text-foreground">James Kariuki</p>
                    <p className="text-muted-foreground">Academic Dean · St. Austin’s School</p>
                  </div>
                </article>

                <article className="flex flex-col justify-between">
                  <div>
                    <p className="font-mono text-2xl font-bold tabular-nums text-forest">
                      100% digital
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      Evening boarding roll-call &amp; exeat audit
                    </p>
                    <blockquote className="mt-4 text-sm leading-relaxed text-muted-foreground">
                      “Parents receive clear confirmation when weekend exeats are approved, and
                      housemasters close evening roll-call across all dormitories in minutes.”
                    </blockquote>
                  </div>
                  <div className="mt-6 border-t border-border pt-4 text-xs">
                    <p className="font-semibold text-foreground">Dr. David Mwangi</p>
                    <p className="text-muted-foreground">Executive Principal · Nairobi Academy</p>
                  </div>
                </article>
              </div>
            </div>
          </section>

          {/* ROI / TERM SIMULATOR */}
          <section id="calculator" className="scroll-mt-16 border-b border-border bg-surface py-20 sm:py-24">
            <div className="mx-auto max-w-[100rem] px-3 sm:px-5 lg:px-6">
              <InstitutionalFeeCalculator />
            </div>
          </section>

          {/* GUIDED ONBOARDING STEPS */}
          <section
            id="getting-started"
            className="scroll-mt-16 border-b border-border bg-mint-soft py-20 sm:py-24"
          >
            <div className="mx-auto max-w-[100rem] px-3 sm:px-5 lg:px-6">
              <div className="grid items-start gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
                <div className="max-w-xl">
                  <p className="text-xs font-medium text-forest">Guided Institutional Setup</p>
                  <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-ink sm:text-4xl">
                    Start with a complete, structured school profile.
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                    Onboarding follows an orderly verification pipeline so Ministry registration
                    certificates, campus locations, and leadership contacts are verified upfront.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <Link
                      to="/onboard"
                      className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest px-5 py-2 text-sm font-semibold text-on-forest transition-colors duration-150 hover:bg-forest-dark"
                    >
                      Start school setup
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                    <Link
                      to="/login"
                      className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors duration-150 hover:bg-page"
                    >
                      Open demo workspace
                    </Link>
                  </div>
                </div>

                {/* Preserves exact test match string "Five clear steps" without nested card boxes */}
                <div className="rounded-xl border border-border bg-surface p-6 sm:p-8">
                  <div className="border-b border-border pb-4">
                    <h3 className="text-base font-bold text-foreground">Five clear steps</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Verified institutional registration flow
                    </p>
                  </div>

                  <ol className="divide-y divide-border">
                    {setupSteps.map(({ step, title, description }) => (
                      <li key={step} className="flex items-start gap-4 py-4 first:pt-5 last:pb-0">
                        <span className="w-7 shrink-0 font-mono text-xs font-bold tabular-nums text-forest">
                          {step}.
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">{title}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          </section>

          {/* LEAD CAPTURE & FAQ SIDE-BY-SIDE */}
          <section id="faq" className="scroll-mt-16 border-b border-border bg-page py-20 sm:py-24">
            <div className="mx-auto max-w-[100rem] px-3 sm:px-5 lg:px-6">
              <div className="grid gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
                {/* FAQ Column */}
                <div>
                  <p className="text-xs font-medium text-forest">Institutional FAQ</p>
                  <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-ink">
                    Common questions from school leadership
                  </h2>

                  <div className="mt-8 divide-y divide-border border-y border-border">
                    {faqItems.map((item, idx) => {
                      const isOpen = openFaq === idx;
                      return (
                        <div key={item.q}>
                          <button
                            type="button"
                            onClick={() => setOpenFaq(isOpen ? null : idx)}
                            aria-expanded={isOpen}
                            className="flex w-full items-center justify-between gap-4 py-4 text-left text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                          >
                            <span>{item.q}</span>
                            {isOpen ? (
                              <ChevronUp
                                aria-hidden="true"
                                className="size-4 shrink-0 text-muted-foreground"
                              />
                            ) : (
                              <ChevronDown
                                aria-hidden="true"
                                className="size-4 shrink-0 text-muted-foreground"
                              />
                            )}
                          </button>
                          <AnimatePresence initial={false}>
                            {isOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                className="overflow-hidden"
                              >
                                <p className="pb-4 text-sm leading-relaxed text-muted-foreground">
                                  {item.a}
                                </p>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Consultation Request Form */}
                <div className="rounded-xl border border-border bg-surface p-6 sm:p-8">
                  <p className="text-xs font-medium text-forest">Schedule a Walkthrough</p>
                  <h3 className="mt-2 font-serif text-2xl font-normal text-ink">
                    Bring Darasa360° to your school.
                  </h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    Request a tailored review of your curriculum, fee ledger, and Bulk SMS setup.
                  </p>

                  {inquirySubmitted ? (
                    <div className="mt-6 rounded-lg border border-mint-strong bg-mint-soft p-6 text-center text-forest">
                      <CheckCircle2 aria-hidden="true" className="mx-auto size-9" />
                      <h4 className="mt-3 text-base font-bold text-foreground">
                        Walkthrough request received
                      </h4>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Our implementation team will follow up at {inquiryForm.email} within one
                        business day.
                      </p>
                      <div className="mt-5 flex justify-center gap-3">
                        <Link
                          to="/login"
                          className="inline-flex h-9 items-center rounded-lg bg-forest px-4 text-xs font-semibold text-on-forest hover:bg-forest-dark"
                        >
                          Open Demo Workspace
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleInquirySubmit} className="mt-6 space-y-4" noValidate>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="inquiry-name"
                            className="block text-xs font-semibold text-foreground"
                          >
                            Your Name
                          </label>
                          <input
                            id="inquiry-name"
                            type="text"
                            required
                            value={inquiryForm.name}
                            onChange={(e) =>
                              setInquiryForm({ ...inquiryForm, name: e.target.value })
                            }
                            placeholder="Dr. Jane Kamau"
                            className="mt-1.5 h-10 w-full rounded-lg border border-border bg-page px-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/30"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="inquiry-email"
                            className="block text-xs font-semibold text-foreground"
                          >
                            School Email
                          </label>
                          <input
                            id="inquiry-email"
                            type="email"
                            required
                            value={inquiryForm.email}
                            onChange={(e) =>
                              setInquiryForm({ ...inquiryForm, email: e.target.value })
                            }
                            placeholder="principal@academy.sc.ke"
                            className="mt-1.5 h-10 w-full rounded-lg border border-border bg-page px-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/30"
                          />
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="inquiry-school"
                            className="block text-xs font-semibold text-foreground"
                          >
                            Institution Name
                          </label>
                          <input
                            id="inquiry-school"
                            type="text"
                            value={inquiryForm.schoolName}
                            onChange={(e) =>
                              setInquiryForm({ ...inquiryForm, schoolName: e.target.value })
                            }
                            placeholder="St. Austin Academy"
                            className="mt-1.5 h-10 w-full rounded-lg border border-border bg-page px-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/30"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="inquiry-learners"
                            className="block text-xs font-semibold text-foreground"
                          >
                            Enrolled Learners
                          </label>
                          <select
                            id="inquiry-learners"
                            value={inquiryForm.learnerCount}
                            onChange={(e) =>
                              setInquiryForm({ ...inquiryForm, learnerCount: e.target.value })
                            }
                            className="mt-1.5 h-10 w-full rounded-lg border border-border bg-page px-3 text-sm text-foreground focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/30"
                          >
                            <option value="under-250">Under 250 students</option>
                            <option value="250-500">250 – 500 students</option>
                            <option value="500-1500">500 – 1,500 students</option>
                            <option value="1500+">1,500+ students (Multi-Campus)</option>
                          </select>
                        </div>
                      </div>

                      {inquiryError ? (
                        <p
                          role="alert"
                          className="rounded-lg border border-error-border bg-error-soft px-3.5 py-2 text-xs font-medium text-error"
                        >
                          {inquiryError}
                        </p>
                      ) : null}

                      <button
                        type="submit"
                        className="inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-on-forest transition-colors duration-150 hover:bg-forest-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                      >
                        Request walkthrough
                        <Send aria-hidden="true" className="size-3.5" />
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* CONVERSION BANNER */}
          <section className="bg-sidebar px-4 py-16 text-center text-white sm:px-8 sm:py-20">
            <div className="mx-auto max-w-2xl">
              <h2 className="font-serif text-3xl font-normal tracking-tight sm:text-4xl">
                A clearer picture of your school starts here.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/75 sm:text-base">
                Launch your multi-branch school workspace and connect academics, finance ledgers,
                Bulk SMS alerts, and guardian communities.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Link
                  to="/onboard"
                  className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest px-5 py-2 text-sm font-semibold text-on-forest transition-colors duration-150 hover:bg-forest-dark"
                >
                  Get started
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-white/20"
                >
                  Sign in to workspace
                </Link>
              </div>
            </div>
          </section>
        </main>

        {/* QUIET FOOTER */}
        <footer className="border-t border-border bg-surface py-10">
          <div className="mx-auto flex max-w-[100rem] flex-col items-center justify-between gap-6 px-3 sm:flex-row sm:px-5 lg:px-6">
            <div className="flex items-center gap-3">
              <Link to="/" translate="no" className="font-serif text-lg tracking-tight text-ink">
                Darasa<span className="text-forest">360°</span>
              </Link>
              <span aria-hidden="true" className="text-muted-foreground">
                ·
              </span>
              <span className="text-xs text-muted-foreground">
                © {new Date().getFullYear()} Darasa360°
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-muted-foreground">
              <a href="#capabilities" className="hover:text-foreground">
                Capabilities
              </a>
              <a href="#tour" className="hover:text-foreground">
                Role Tour
              </a>
              <Link to="/login" className="hover:text-foreground">
                Sign in
              </Link>
              <Link to="/onboard" className="hover:text-foreground">
                School setup
              </Link>
              <ThemeControl />
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

export default LandingPage;
