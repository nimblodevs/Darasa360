import React, { useState } from 'react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
} from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileCheck2,
  GraduationCap,
  Layers3,
  Library,
  RotateCcw,
  School,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
  Wand2,
} from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { LoadingBlock } from '@/components/common/EmptyState';
import { ThemeControl } from '@/components/common/ThemeControl';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

if (typeof window !== 'undefined' && typeof (window as unknown as { IntersectionObserver?: unknown }).IntersectionObserver === 'undefined') {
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
  badge: string;
  title: string;
  tagline: string;
  summary: string;
  kpis: { label: string; value: string; hint: string }[];
  highlightActions: string[];
}

const rolePreviews: Record<string, RolePreview> = {
  principal: {
    role: 'School Principal',
    badge: 'Executive Oversight',
    title: 'Cross-Campus Governance & Real-Time Roster Health',
    tagline: 'Steward multiple branches, faculty allocations, and school accreditation from one view.',
    summary:
      'Monitor daily student attendance rates, pending admission applications across branches, and compliance certificates before term inspections.',
    kpis: [
      { label: 'Overall Attendance', value: '98.4%', hint: 'Across 3 regional branches' },
      { label: 'Enrolled Learners', value: '1,420', hint: 'CBC & secondary cohorts' },
      { label: 'Faculty Active', value: '78 / 80', hint: '2 on planned academic leave' },
    ],
    highlightActions: [
      'Approve term academic calendar & exam windows',
      'Inspect compliance documents & fire safety certs',
      'Audit cross-branch fee collection velocity',
    ],
  },
  bursar: {
    role: 'Campus Bursar',
    badge: 'Finance & Ledger',
    title: 'Cashless Fee Invoicing & Audited Parent Wallets',
    tagline: 'Automate pre-ledger fee items, digital settlements, and double-entry general ledger books.',
    summary:
      'Issue customized term invoices with boarding and activity line-items, accept real-time cashless settlements, and track wallet balances with zero ledger drift.',
    kpis: [
      { label: 'Today Collections', value: 'KSh 842.5k', hint: 'Direct cashless settlements' },
      { label: 'Reconciliation Rate', value: '99.8%', hint: 'Bank & mobile money matched' },
      { label: 'Overdue Invoices', value: '14', hint: 'Automated reminders queued' },
    ],
    highlightActions: [
      'Generate batch term fee invoices by grade level',
      'Adjust guardian digital wallets with reason codes',
      'Export verified journal entries to Chart of Accounts',
    ],
  },
  dean: {
    role: 'Academic Dean',
    badge: 'Curriculum & Scheduling',
    title: 'Conflict-Free Timetabling & Competency Assessments',
    tagline: 'Design balanced class periods, teacher allocations, and multi-track CBC grading rubrics.',
    summary:
      'Build lesson allocations that automatically safeguard double periods, resolve teacher room clashes in real-time, and track term attendance without paperwork.',
    kpis: [
      { label: 'Weekly Periods', value: '420', hint: 'Zero hard scheduling conflicts' },
      { label: 'Teacher Utilization', value: '92%', hint: 'Balanced teaching loads' },
      { label: 'CBC Assessment Bands', value: '4 Tiers', hint: 'EE, ME, AE, BE calibrated' },
    ],
    highlightActions: [
      'Validate weekly master timetable against room constraints',
      'Assign emergency teacher substitutions in one click',
      'Publish term performance ladders & grade cards',
    ],
  },
  guardian: {
    role: 'Parent & Guardian',
    badge: 'Family Portal',
    title: 'Transparent Child Records & Instant Fee Settlements',
    tagline: 'Empower parents with mobile-first wallet top-ups, attendance alerts, and academic progress.',
    summary:
      'Access authenticated student profiles, inspect itemized fee statements, settle school tuition with one-touch wallet authorization, and track boarding exeat status.',
    kpis: [
      { label: 'Wallet Balance', value: 'KSh 14,250', hint: 'Ready for tuition & canteen' },
      { label: 'Linked Children', value: '2 Students', hint: 'Joy (Gr. 6) · Kevin (Form 2)' },
      { label: 'Term Fee Status', value: 'Cleared', hint: 'Receipt #RCP-2026-081 ready' },
    ],
    highlightActions: [
      'Top up student digital wallet via cashless settlement',
      'Download timestamped official fee clearance certificate',
      'Sign digital exeat permissions for weekend boarding leave',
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
    q: 'How does Darasa360° support CBC (Competency-Based Curriculum) and 8-4-4 structures?',
    a: 'Darasa360° features a flexible curriculum engine. You can configure multiple active curricula—including Kenya CBC with 4-tier rubric evaluation (Exceeding, Meeting, Approaching, Below Expectations) and percentage-based secondary scales—complete with custom subject areas and grade bandings.',
  },
  {
    q: 'Can our institution manage multiple campuses under a single management subscription?',
    a: 'Yes. Darasa360° is designed with multi-branch tenant isolation. School principals and group directors can oversee cross-campus analytics, while branch admins, bursars, and teachers have scoped permissions restricted to their specific campus.',
  },
  {
    q: 'How does the cashless guardian wallet prevent fee leakage?',
    a: 'Every student account is linked to an audited guardian digital wallet. When parents top up or settle fees, an immutable double-entry ledger record is generated with idempotency protection. Bursars can inspect complete audit logs and reconcile bank statements with zero financial drift.',
  },
  {
    q: 'What happens to existing student records when we migrate to Darasa360°?',
    a: 'Our onboarding system and CSV import utilities allow smooth ingestion of historical student rosters, guardian relationships, fee categories, and classroom cohorts without interrupting ongoing term activities.',
  },
  {
    q: 'Is Darasa360° accessible on mobile devices for teachers and parents?',
    a: 'Yes. Every view—including the Guardian portal, attendance taking, timetable substitution board, and bursar ledger—is fully responsive and optimized for mobile screens, tablets, and desktop workstations.',
  },
];

function Brand() {
  return (
    <Link
      to="/"
      aria-label="Darasa360° home"
      className="flex items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest text-on-forest shadow-sm">
        <BookOpen aria-hidden="true" className="size-4.5" />
      </span>
      <span translate="no" className="text-lg font-bold tracking-tight text-foreground">
        Darasa<span className="text-forest">360°</span>
      </span>
    </Link>
  );
}

// Interactive Live Timetable Conflict Simulation Widget
function TimetableConflictDemo() {
  const [scenario, setScenario] = useState<'normal' | 'teacher_clash' | 'resolved'>('teacher_clash');

  const scheduleSlots = [
    { day: 'Mon', p1: 'English (Gr 8A)', p2: scenario === 'teacher_clash' ? 'Math (Mr. Otieno - Clash!)' : scenario === 'resolved' ? 'Math (Mrs. Wanjiku)' : 'Math (Mr. Otieno)', p3: 'Swahili (Gr 8A)' },
    { day: 'Tue', p1: 'Science Lab 1', p2: 'Social Studies', p3: 'Art & Craft' },
    { day: 'Wed', p1: 'French (Gr 8A)', p2: 'Physical Education', p3: 'CRE / IRE' },
    { day: 'Thu', p1: 'Agriculture Lab', p2: 'Music Cohort', p3: 'Library Period' },
    { day: 'Fri', p1: 'Assembly & Homeroom', p2: 'Math Double Period', p3: 'Club Activities' },
  ];

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest">
            <Cpu className="size-3.5" />
            Live Reactive Engine
          </span>
          <h4 className="mt-1 text-base font-bold text-foreground">
            Smart Timetable Conflict Detection
          </h4>
          <p className="text-xs text-muted-foreground">
            Test how Darasa360° prevents teacher double-bookings and double-period interruptions in real-time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {scenario === 'teacher_clash' ? (
            <button
              type="button"
              onClick={() => setScenario('resolved')}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-forest px-3 text-xs font-semibold text-on-forest transition-colors hover:bg-forest-dark"
            >
              <Wand2 className="size-3.5" />
              Auto-Resolve Clash
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setScenario('teacher_clash')}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-border bg-page px-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <RotateCcw className="size-3.5" />
              Simulate Conflict
            </button>
          )}
        </div>
      </div>

      {/* Reactive Alert Banner */}
      <div className="mt-4">
        <AnimatePresence mode="wait">
          {scenario === 'teacher_clash' ? (
            <motion.div
              key="clash-alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex items-center justify-between gap-3 rounded-lg border border-error-border bg-error-soft px-3.5 py-2.5 text-xs text-error"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 shrink-0" />
                <span>
                  <strong>Conflict Detected:</strong> Mr. Otieno is scheduled for Grade 8A and Grade 9B simultaneously.
                </span>
              </div>
              <span className="font-mono text-[11px] font-semibold uppercase">Rule 4 Violations: 1</span>
            </motion.div>
          ) : (
            <motion.div
              key="resolved-alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex items-center justify-between gap-3 rounded-lg border border-mint-strong/60 bg-mint-soft px-3.5 py-2.5 text-xs text-forest"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0 text-forest" />
                <span>
                  <strong>Clean Schedule:</strong> Substitution applied (Mrs. Wanjiku assigned). All 420 weekly periods clash-free!
                </span>
              </div>
              <span className="font-mono text-[11px] font-semibold text-forest">0 Conflicts</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Interactive Micro Timetable Grid */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="py-2 pr-3 font-semibold">Day</th>
              <th className="py-2 px-3 font-semibold">Period 1 (08:00 - 08:45)</th>
              <th className="py-2 px-3 font-semibold">Period 2 (08:45 - 09:30)</th>
              <th className="py-2 pl-3 font-semibold">Period 3 (09:45 - 10:30)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {scheduleSlots.map((row) => (
              <tr key={row.day} className="hover:bg-muted/30">
                <td className="py-2.5 pr-3 font-bold text-foreground">{row.day}</td>
                <td className="py-2.5 px-3 text-muted-foreground">{row.p1}</td>
                <td className="py-2.5 px-3">
                  {row.day === 'Mon' ? (
                    <motion.span
                      layout
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-medium transition-colors',
                        scenario === 'teacher_clash'
                          ? 'border border-error-border bg-error-soft text-error font-semibold'
                          : 'border border-mint-strong bg-mint-soft text-forest'
                      )}
                    >
                      {row.p2}
                    </motion.span>
                  ) : (
                    <span className="text-muted-foreground">{row.p2}</span>
                  )}
                </td>
                <td className="py-2.5 pl-3 text-muted-foreground">{row.p3}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Interactive Institutional Fee & Operational Calculator Widget
function InstitutionalFeeCalculator() {
  const [learners, setLearners] = useState<number>(850);
  const [campuses, setCampuses] = useState<number>(2);
  const [avgTuition, setAvgTuition] = useState<number>(45000);

  const termThroughput = learners * avgTuition;
  const hoursSavedMonthly = Math.round(learners * 0.04 + campuses * 8);
  const walletTransactions = Math.round(learners * 3.4);

  return (
    <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-forest text-on-forest">
            <Calculator className="size-4.5" />
          </span>
          <div>
            <h4 className="text-base font-bold text-foreground">Interactive Operational Value Calculator</h4>
            <p className="text-xs text-muted-foreground">
              Estimate time and reconciliation savings based on your school size.
            </p>
          </div>
        </div>
        <span className="hidden font-mono text-xs font-semibold text-forest sm:inline-block">
          Dynamic Simulator
        </span>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.1fr] lg:gap-10">
        {/* Sliders Column */}
        <div className="space-y-5">
          <div>
            <div className="flex justify-between text-xs font-semibold">
              <label htmlFor="slider-learners" className="text-foreground">Enrolled Learners</label>
              <span className="font-mono tabular-nums text-forest font-bold">{learners.toLocaleString()} Students</span>
            </div>
            <input
              id="slider-learners"
              type="range"
              min={150}
              max={3000}
              step={50}
              value={learners}
              onChange={(e) => setLearners(Number(e.target.value))}
              className="mt-2 h-2 w-full cursor-pointer accent-forest"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>150</span>
              <span>1,500</span>
              <span>3,000+</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold">
              <label htmlFor="slider-campuses" className="text-foreground">Campuses / Regional Branches</label>
              <span className="font-mono tabular-nums text-forest font-bold">{campuses} Campus{campuses > 1 ? 'es' : ''}</span>
            </div>
            <input
              id="slider-campuses"
              type="range"
              min={1}
              max={6}
              step={1}
              value={campuses}
              onChange={(e) => setCampuses(Number(e.target.value))}
              className="mt-2 h-2 w-full cursor-pointer accent-forest"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>1 Single Campus</span>
              <span>3 Branches</span>
              <span>6 Network Campuses</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold">
              <label htmlFor="slider-tuition" className="text-foreground">Average Term Tuition per Learner</label>
              <span className="font-mono tabular-nums text-forest font-bold">KSh {avgTuition.toLocaleString()}</span>
            </div>
            <input
              id="slider-tuition"
              type="range"
              min={15000}
              max={150000}
              step={5000}
              value={avgTuition}
              onChange={(e) => setAvgTuition(Number(e.target.value))}
              className="mt-2 h-2 w-full cursor-pointer accent-forest"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>KSh 15k</span>
              <span>KSh 80k</span>
              <span>KSh 150k</span>
            </div>
          </div>
        </div>

        {/* Calculated Results Card */}
        <div className="rounded-xl border border-border bg-page p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Projected Term Efficiency
          </p>

          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-border bg-surface p-3.5">
              <span className="text-[11px] text-muted-foreground">Term Invoiced Volume</span>
              <motion.p
                key={termThroughput}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground sm:text-xl"
              >
                KSh {(termThroughput / 1_000_000).toFixed(1)}M
              </motion.p>
              <span className="text-[10px] text-forest font-medium">100% Cashless Flow</span>
            </div>

            <div className="rounded-lg border border-border bg-surface p-3.5">
              <span className="text-[11px] text-muted-foreground">Admin Hours Saved</span>
              <motion.p
                key={hoursSavedMonthly}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-1 font-mono text-lg font-bold tabular-nums text-forest sm:text-xl"
              >
                ~{hoursSavedMonthly} hrs/mo
              </motion.p>
              <span className="text-[10px] text-muted-foreground">Billing & Rosters</span>
            </div>

            <div className="rounded-lg border border-border bg-surface p-3.5">
              <span className="text-[11px] text-muted-foreground">Wallet Micro-Payments</span>
              <motion.p
                key={walletTransactions}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground sm:text-xl"
              >
                {walletTransactions.toLocaleString()} tx/term
              </motion.p>
              <span className="text-[10px] text-muted-foreground">Canteen, Trips & Fees</span>
            </div>

            <div className="rounded-lg border border-border bg-surface p-3.5">
              <span className="text-[11px] text-muted-foreground">Ledger Discrepancies</span>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-forest sm:text-xl">
                0.00
              </p>
              <span className="text-[10px] text-muted-foreground">Double-Entry Cryptographic</span>
            </div>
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
    phone: '',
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
      setInquiryError('Please enter your name so we know who to address.');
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
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-surface/90 backdrop-blur-md">
        <nav
          aria-label="Main navigation"
          className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-8 lg:px-10"
        >
          {/* Zone 1: Single text element wordmark */}
          <Brand />

          {/* Zone 2: 4-5 single-line clean text links */}
          <div className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
            <a
              href="#capabilities"
              className="whitespace-nowrap transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
            >
              Capabilities
            </a>
            <a
              href="#tour"
              className="whitespace-nowrap transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-forest"
            >
              Role Tour
            </a>
            <a
              href="#calculator"
              className="whitespace-nowrap transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-forest"
            >
              ROI Simulator
            </a>
            <a
              href="#getting-started"
              className="whitespace-nowrap transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-forest"
            >
              Onboarding
            </a>
            <a
              href="#faq"
              className="whitespace-nowrap transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-forest"
            >
              FAQ
            </a>
          </div>

          {/* Zone 3: 1 primary action + Theme & Sign in */}
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeControl />
            <Link
              to="/login"
              className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted sm:text-sm"
            >
              Sign in
            </Link>
            <Link
              to="/onboard"
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest px-3.5 text-xs font-semibold text-on-forest shadow-xs transition-colors hover:bg-forest-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest sm:text-sm"
            >
              Get started
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>
        </nav>
      </header>

      <main>
        {/* HERO SECTION WITH FRAMER MOTION ANIMATION */}
        <section className="relative isolate border-b border-border/70 pb-16 pt-12 sm:pb-24 sm:pt-16 lg:pb-28 lg:pt-20">
          <motion.div
            aria-hidden="true"
            animate={{
              scale: [1, 1.06, 1],
              opacity: [0.55, 0.75, 0.55],
            }}
            transition={{
              repeat: Infinity,
              duration: 8,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background:
                'radial-gradient(ellipse 65% 50% at 50% -10%, var(--landing-glow-primary), transparent 70%)',
            }}
          />

          <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
            <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
              {/* Left Column: Heading, Subtitle, Actions, Trust metadata */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-forest">
                  <Sparkles aria-hidden="true" className="size-3.5" />
                  Connected school operating system
                </div>

                <h1 className="mt-4 text-balance font-serif text-[clamp(2.35rem,4.4vw,3.85rem)] leading-[1.08] font-normal tracking-tight text-ink">
                  Your whole school,{' '}
                  <span className="italic text-forest">thoughtfully</span> connected.
                </h1>

                <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
                  Unifying admissions rosters, competency curricula, timetable conflict resolution,
                  cashless guardian wallets, and boarding life into one calm, audited workspace.
                </p>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <motion.div whileTap={{ scale: 0.98 }}>
                    <Link
                      to="/onboard"
                      className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-forest px-6 text-sm font-semibold text-on-forest shadow-sm transition-all hover:bg-forest-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest sm:w-auto"
                    >
                      Get started for your school
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </motion.div>
                  <motion.div whileTap={{ scale: 0.98 }}>
                    <Link
                      to="/login"
                      className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border bg-surface px-5 text-sm font-semibold text-foreground transition-colors hover:border-forest/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest sm:w-auto"
                    >
                      Explore demo workspace
                      <ArrowUpRight aria-hidden="true" className="size-4 text-muted-foreground" />
                    </Link>
                  </motion.div>
                </div>

                {/* Zero-Pill Unboxed Metadata with · separator */}
                <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    <Check aria-hidden="true" className="size-3.5 text-forest" />
                    Multi-branch architecture
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    <Check aria-hidden="true" className="size-3.5 text-forest" />
                    CBC & 8-4-4 ready
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    <Check aria-hidden="true" className="size-3.5 text-forest" />
                    Audited fee ledgers
                  </span>
                </div>
              </motion.div>

              {/* Right Column: Hero Visual Asset + Live Operational Summary Card */}
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="relative"
              >
                <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
                    <img
                      src="/src/assets/images/african_academy_campus_1796366282825.jpg"
                      alt="Modern East African academy campus quad with stone architecture and sunlit courtyards"
                      className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                      loading="eager"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
                      <div>
                        <p className="text-xs font-semibold text-mint-strong">Riverside Academy Campus</p>
                        <p className="text-sm font-medium">Term 1 2026 Academic Session Live</p>
                      </div>
                      <span className="rounded-md bg-white/20 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-xs">
                        1,420 Enrolled
                      </span>
                    </div>
                  </div>

                  {/* Operational Telemetry Card below Image with gentle levitation animation */}
                  <motion.div
                    animate={{ y: [0, -4, 0] }}
                    transition={{ repeat: Infinity, duration: 4.5, ease: 'easeInOut' }}
                    className="grid grid-cols-3 divide-x divide-border border-t border-border bg-surface p-4 text-center"
                  >
                    <div>
                      <p className="font-mono text-base font-semibold tabular-nums text-foreground">98.4%</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Attendance</p>
                    </div>
                    <div>
                      <p className="font-mono text-base font-semibold tabular-nums text-forest">100%</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Cashless</p>
                    </div>
                    <div>
                      <p className="font-mono text-base font-semibold tabular-nums text-foreground">0</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Clashes</p>
                    </div>
                  </motion.div>
                </div>
              </motion.div>
            </div>

            {/* 4-Item KPI Impact Strip (full-width row below hero split) */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.6 }}
              className="mt-16 grid grid-cols-2 gap-4 rounded-2xl border border-border bg-surface p-6 sm:grid-cols-4 sm:p-7"
            >
              <div className="border-r-0 sm:border-r sm:border-border/60 sm:pr-4">
                <p className="font-mono text-2xl font-bold tabular-nums text-forest sm:text-3xl">4.8 hrs</p>
                <p className="mt-1 text-xs font-medium text-foreground">Saved weekly per teacher</p>
                <p className="mt-0.5 text-xs text-muted-foreground">On lesson & substitution scheduling</p>
              </div>
              <div className="sm:border-r sm:border-border/60 sm:px-4">
                <p className="font-mono text-2xl font-bold tabular-nums text-forest sm:text-3xl">100%</p>
                <p className="mt-1 text-xs font-medium text-foreground">Cashless fee collections</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Through audited parent digital wallets</p>
              </div>
              <div className="border-r-0 pt-4 sm:border-r sm:border-border/60 sm:px-4 sm:pt-0">
                <p className="font-mono text-2xl font-bold tabular-nums text-forest sm:text-3xl">12+</p>
                <p className="mt-1 text-xs font-medium text-foreground">Interconnected modules</p>
                <p className="mt-0.5 text-xs text-muted-foreground">From admissions to boarding life</p>
              </div>
              <div className="pt-4 sm:px-4 sm:pt-0">
                <p className="font-mono text-2xl font-bold tabular-nums text-forest sm:text-3xl">0 ms</p>
                <p className="mt-1 text-xs font-medium text-foreground">Ledger drift</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Double-entry verified balance sheets</p>
              </div>
            </motion.div>
          </div>
        </section>

        {/* INTERACTIVE ROLE-BASED TOUR WITH FRAMER MOTION LAYOUT & TRANSITIONS */}
        <section id="tour" className="scroll-mt-16 border-b border-border/70 bg-muted/40 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Interactive experience
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                Experience Darasa360° from every chair.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Whether you guide a multi-campus institution, audit the school ledger, arrange the master timetable,
                or settle tuition as a guardian, your perspective is purpose-built.
              </p>

              {/* Smooth Sliding Pill Role Switcher */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-1 rounded-xl border border-border bg-surface p-1 shadow-xs">
                {Object.entries(rolePreviews).map(([key, data]) => {
                  const isActive = activeRoleKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveRoleKey(key)}
                      className={cn(
                        'relative rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap',
                        isActive ? 'text-on-forest' : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="activeRoleTabPill"
                          className="absolute inset-0 rounded-lg bg-forest shadow-xs"
                          transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        />
                      )}
                      <span className="relative z-10">{data.role}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Role Showcase Card with AnimatePresence */}
            <div className="mt-12 rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeRoleKey}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-forest">{activeRole.badge}</span>
                      <span aria-hidden="true">·</span>
                      <span>Tailored workflow view</span>
                    </div>
                    <h3 className="mt-2 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                      {activeRole.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {activeRole.summary}
                    </p>

                    <div className="mt-6 grid grid-cols-3 gap-3 border-y border-border py-5">
                      {activeRole.kpis.map((kpi) => (
                        <div key={kpi.label} className="min-w-0">
                          <p className="font-mono text-lg font-bold tabular-nums text-foreground sm:text-xl">
                            {kpi.value}
                          </p>
                          <p className="mt-0.5 truncate text-xs font-semibold text-foreground">{kpi.label}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{kpi.hint}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Key capabilities enabled
                      </p>
                      {activeRole.highlightActions.map((action) => (
                        <div key={action} className="flex items-center gap-2.5 text-xs text-foreground">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-mint text-forest">
                            <Check className="size-3" />
                          </span>
                          <span>{action}</span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-8">
                      <Link
                        to="/login"
                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-forest px-4 text-xs font-semibold text-on-forest hover:bg-forest-dark"
                      >
                        Test-drive {activeRole.role} workspace
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </div>
                  </div>

                  {/* Simulated Workspace Snapshot Card */}
                  <div className="rounded-xl border border-border bg-muted/40 p-5">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <div className="flex items-center gap-2">
                        <span className="flex size-7 items-center justify-center rounded-md bg-forest text-on-forest">
                          <School className="size-3.5" />
                        </span>
                        <span className="text-xs font-semibold text-foreground">
                          Darasa360° Portal · {activeRole.role}
                        </span>
                      </div>
                      <span className="text-[11px] text-muted-foreground">Live Tenant Mock</span>
                    </div>

                    <div className="mt-4 space-y-3">
                      <div className="rounded-lg border border-border bg-surface p-3.5 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-foreground">Current School Term</p>
                          <span className="text-xs font-medium text-forest">Term 1 · 2026</span>
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Week 7 of 14 · Regular lesson periods in session
                        </p>
                      </div>

                      <div className="rounded-lg border border-border bg-surface p-3.5 shadow-2xs">
                        <p className="text-xs font-semibold text-foreground">Scheduled Action Queue</p>
                        <div className="mt-2 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">Form 3 Mathematics Double Slot</span>
                            <span className="font-mono tabular-nums text-foreground">08:00 - 09:20</span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">Term Fee Statement Settlement</span>
                            <span className="font-mono tabular-nums text-forest font-semibold">Cleared</span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">Dormitory Roll Call Verification</span>
                            <span className="font-mono tabular-nums text-foreground">100% Present</span>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-surface p-3.5 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground">Security & Audit Integrity</span>
                          <span className="flex items-center gap-1 text-[11px] font-medium text-forest">
                            <ShieldCheck className="size-3.5" /> Enforced
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          All transactions cryptographically recorded with operator ID and timestamp.
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* CORE CAPABILITIES / ASYMMETRIC BENTO GRID */}
        <section id="capabilities" className="scroll-mt-16 border-b border-border/70 bg-surface py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Comprehensive architecture
              </p>
              {/* Preserves test requirement exact match string */}
              <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                School operations, connected
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Explore the interconnected engine powering daily learning, institutional finance,
                boarding logistics, and family communication.
              </p>
            </div>

            {/* Asymmetric Bento Grid with Framer Motion scroll entrance */}
            <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {/* Card 1 (Span 2): Academic Life & Timetable Engine */}
              <motion.article
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-page p-6 transition-colors hover:border-forest/40 hover:shadow-sm md:col-span-2 lg:p-8"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-forest text-on-forest">
                      <GraduationCap className="size-5" />
                    </span>
                    <span className="text-xs text-muted-foreground">CBC & IGCSE Ready</span>
                  </div>
                  <h3 className="mt-5 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                    Timetable Engine & Competency Assessment
                  </h3>
                  <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
                    Automated conflict resolution that models teacher availabilities, room allocations,
                    and consecutive double-period integrity. Fully compliant with Kenyan CBC four-tier
                    grading ladders and traditional exam percentiles.
                  </p>
                </div>

                <div className="mt-6 overflow-hidden rounded-xl border border-border bg-surface">
                  <div className="aspect-[16/8] w-full overflow-hidden bg-muted">
                    <img
                      src="/src/assets/images/interactive_modern_classroom_1796366283813.jpg"
                      alt="Modern classroom with teacher and students engaged in collaborative digital learning"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-102"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3.5 text-xs text-muted-foreground">
                    <span>Teacher Substitutions · Lesson Locks · Room Management</span>
                    <span className="font-semibold text-forest">Live Module</span>
                  </div>
                </div>
              </motion.article>

              {/* Card 2: Cashless Parent Wallets */}
              <motion.article
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-page p-6 transition-colors hover:border-forest/40 hover:shadow-sm lg:p-7"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-forest text-on-forest">
                      <Wallet className="size-5" />
                    </span>
                    <span className="text-xs text-muted-foreground">Zero Leakage</span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold tracking-tight text-foreground">
                    Cashless Parent Wallets
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Guardians maintain a prepaid family balance to settle term tuition, transport fees,
                    and canteen allocations with instant receipt generation.
                  </p>
                </div>

                <div className="mt-6 rounded-xl border border-border bg-surface p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Sample Balance</span>
                    <span className="font-mono font-bold tabular-nums text-forest">KSh 38,500.00</span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span>Automated Settlement</span>
                    <span>1-Click Pay</span>
                  </div>
                </div>
              </motion.article>

              {/* Card 3: Bursar Accounting & General Ledger */}
              <motion.article
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-page p-6 transition-colors hover:border-forest/40 hover:shadow-sm md:col-span-2 lg:col-span-1 lg:p-7"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-forest text-on-forest">
                      <ShieldCheck className="size-5" />
                    </span>
                    <span className="text-xs text-muted-foreground">Double-Entry</span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold tracking-tight text-foreground">
                    General Ledger & Billing
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Pre-ledger draft review, chart of accounts integration, and strict financial audit trails
                    designed specifically for independent and academy bursaries.
                  </p>
                </div>

                <div className="mt-6 overflow-hidden rounded-xl border border-border bg-surface">
                  <div className="aspect-[4/3] w-full overflow-hidden bg-muted">
                    <img
                      src="/src/assets/images/school_bursar_finance_1796366284439.jpg"
                      alt="Organized school bursar office with ledger tablet and fee invoices"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-102"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  </div>
                </div>
              </motion.article>

              {/* Card 4: Boarding & House Management */}
              <motion.article
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-page p-6 transition-colors hover:border-forest/40 hover:shadow-sm lg:p-7"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-forest text-on-forest">
                      <Layers3 className="size-5" />
                    </span>
                    <span className="text-xs text-muted-foreground">Residential Care</span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold tracking-tight text-foreground">
                    Boarding & House Logistics
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Dormitory bed allocation, evening roll-call tracking, verified exeat gate passes,
                    and infirmary medical records kept safely accessible for housemasters.
                  </p>
                </div>

                <div className="mt-6 space-y-2 rounded-xl border border-border bg-surface p-3.5 text-xs text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>Dormitory Occupancy</span>
                    <span className="font-mono tabular-nums text-foreground font-semibold">94%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Exeat Passes Authorized</span>
                    <span className="text-forest font-medium">Digital Verification</span>
                  </div>
                </div>
              </motion.article>

              {/* Card 5: Library & Circulation Catalog */}
              <motion.article
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-page p-6 transition-colors hover:border-forest/40 hover:shadow-sm lg:p-7"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-forest text-on-forest">
                      <Library className="size-5" />
                    </span>
                    <span className="text-xs text-muted-foreground">Circulation Desk</span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold tracking-tight text-foreground">
                    Library Catalog & Circulation
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Accession prefixes, copy inventory tracking, automatic daily fine accruals, and
                    student loan histories all linked to learner ID cards.
                  </p>
                </div>

                <div className="mt-6 rounded-xl border border-border bg-surface p-3.5 text-xs text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>Active Borrowers</span>
                    <span className="font-mono tabular-nums text-foreground font-semibold">412 Students</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span>Automated Overdue Fines</span>
                    <span className="text-forest font-medium">KSh 20 / day</span>
                  </div>
                </div>
              </motion.article>
            </div>

            {/* Embedded Modern Tech Demo: Interactive Timetable Conflict Resolution */}
            <div className="mt-12">
              <TimetableConflictDemo />
            </div>
          </div>
        </section>

        {/* MODERN TECH SECTION: INTERACTIVE ROI & OPERATIONAL SIMULATOR */}
        <section id="calculator" className="scroll-mt-16 border-b border-border/70 bg-muted/40 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Custom Institutional Simulation
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                Simulate your school’s operational velocity.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Adjust student cohort size and branch count to see how automated ledgering and scheduling save administrative days.
              </p>
            </div>

            <div className="mt-12">
              <InstitutionalFeeCalculator />
            </div>
          </div>
        </section>

        {/* GUIDED ONBOARDING STEPS */}
        <section id="getting-started" className="scroll-mt-16 border-b border-border/70 bg-mint-soft py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
            <div className="grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
              <div className="max-w-xl">
                <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                  Guided institutional setup
                </p>
                <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                  Start with a complete, structured school profile.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Onboarding your institution follows an orderly verification flow ensuring all Ministry registration
                  details, campuses, and authorized leadership contacts are in place.
                </p>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link
                    to="/onboard"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-on-forest hover:bg-forest-dark"
                  >
                    Start school setup
                    <ArrowRight className="size-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:bg-muted"
                  >
                    Book walkthrough demo
                  </Link>
                </div>
              </div>

              {/* Steps Card: Preserves test requirement exact match string "Five clear steps" */}
              <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
                <div className="flex items-center gap-3 border-b border-border pb-4">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-mint text-forest">
                    <FileCheck2 className="size-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-foreground">Five clear steps</h3>
                    <p className="text-xs text-muted-foreground">Verified setup pipeline for institutional registration</p>
                  </div>
                </div>

                <ol className="mt-5 space-y-3">
                  {setupSteps.map(({ step, title, description }, idx) => (
                    <motion.li
                      key={step}
                      initial={{ opacity: 0, x: -10 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.35, delay: idx * 0.08 }}
                      className="flex items-start gap-3.5 rounded-xl border border-border/60 bg-page p-3.5 transition-colors hover:border-forest/30"
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface font-mono text-xs font-bold text-forest border border-border">
                        {step}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
                      </div>
                    </motion.li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* SOCIAL PROOF & EVIDENCE */}
        <section id="impact" className="scroll-mt-16 border-b border-border/70 bg-surface py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Proven operational outcomes
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                Trusted by educational leaders.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                How independent academies and secondary institutions eliminate administrative friction.
              </p>
            </div>

            <div className="mt-14 grid gap-6 md:grid-cols-3">
              <motion.article
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4 }}
                className="rounded-2xl border border-border bg-page p-6 sm:p-7"
              >
                <p className="font-mono text-2xl font-bold tabular-nums text-forest">99.2%</p>
                <p className="text-xs font-semibold text-foreground">Fee collection rate by term opening</p>
                <blockquote className="mt-4 text-xs leading-relaxed text-muted-foreground">
                  “The automated parent digital wallets eliminated the manual payment reconciliation chaos at the start of each term.”
                </blockquote>
                <div className="mt-5 border-t border-border pt-3 text-xs">
                  <p className="font-semibold text-foreground">Sarah Ochieng</p>
                  <p className="text-muted-foreground">Chief Financial Officer, Greenhills Campuses</p>
                </div>
              </motion.article>

              <motion.article
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.1 }}
                className="rounded-2xl border border-border bg-page p-6 sm:p-7"
              >
                <p className="font-mono text-2xl font-bold tabular-nums text-forest">0 clashes</p>
                <p className="text-xs font-semibold text-foreground">Across 420 weekly lesson slots</p>
                <blockquote className="mt-4 text-xs leading-relaxed text-muted-foreground">
                  “The timetable engine caught over 30 room and teacher double-bookings that our previous spreadsheet process missed.”
                </blockquote>
                <div className="mt-5 border-t border-border pt-3 text-xs">
                  <p className="font-semibold text-foreground">James Kariuki</p>
                  <p className="text-muted-foreground">Academic Dean, St. Austin’s School</p>
                </div>
              </motion.article>

              <motion.article
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.2 }}
                className="rounded-2xl border border-border bg-page p-6 sm:p-7"
              >
                <p className="font-mono text-2xl font-bold tabular-nums text-forest">100% digital</p>
                <p className="text-xs font-semibold text-foreground">Boarding exeat and roll-call audit</p>
                <blockquote className="mt-4 text-xs leading-relaxed text-muted-foreground">
                  “Parents appreciate knowing exactly when their child checks into the dormitory and having verified exeat passes.”
                </blockquote>
                <div className="mt-5 border-t border-border pt-3 text-xs">
                  <p className="font-semibold text-foreground">Dr. David Mwangi</p>
                  <p className="text-muted-foreground">Executive Principal, Nairobi Academy</p>
                </div>
              </motion.article>
            </div>
          </div>
        </section>

        {/* INQUIRY / LEAD CAPTURE FORM */}
        <section className="border-b border-border/70 bg-muted/40 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
            <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-10">
              <div className="text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                  Schedule an institutional consultation
                </p>
                <h2 className="mt-2 font-serif text-2xl font-normal text-foreground sm:text-3xl">
                  Bring Darasa360° to your school.
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Connect with our implementation team for a tailored review of your curriculum and fee workflow.
                </p>
              </div>

              {inquirySubmitted ? (
                <div className="mt-8 rounded-xl border border-mint-strong/50 bg-mint-soft p-6 text-center text-forest">
                  <CheckCircle2 className="mx-auto size-10" />
                  <h3 className="mt-3 text-base font-bold text-deep">Consultation request received!</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    An educational operations specialist will reach out within 24 hours to schedule your walkthrough.
                  </p>
                  <div className="mt-6 flex justify-center gap-3">
                    <Link
                      to="/login"
                      className="inline-flex h-9 items-center rounded-lg bg-forest px-4 text-xs font-semibold text-on-forest hover:bg-forest-dark"
                    >
                      Open Demo Workspace
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleInquirySubmit} className="mt-8 space-y-4" noValidate>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="inquiry-name" className="block text-xs font-semibold text-foreground">
                        Your Name
                      </label>
                      <input
                        id="inquiry-name"
                        type="text"
                        required
                        value={inquiryForm.name}
                        onChange={(e) => setInquiryForm({ ...inquiryForm, name: e.target.value })}
                        placeholder="e.g. Dr. Jane Kamau"
                        className="mt-1.5 h-10 w-full rounded-lg border border-border bg-page px-3 text-xs text-foreground placeholder:text-muted-foreground/60 focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
                      />
                    </div>
                    <div>
                      <label htmlFor="inquiry-email" className="block text-xs font-semibold text-foreground">
                        School Email
                      </label>
                      <input
                        id="inquiry-email"
                        type="email"
                        required
                        value={inquiryForm.email}
                        onChange={(e) => setInquiryForm({ ...inquiryForm, email: e.target.value })}
                        placeholder="principal@academy.sc.ke"
                        className="mt-1.5 h-10 w-full rounded-lg border border-border bg-page px-3 text-xs text-foreground placeholder:text-muted-foreground/60 focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="inquiry-school" className="block text-xs font-semibold text-foreground">
                        Institution Name
                      </label>
                      <input
                        id="inquiry-school"
                        type="text"
                        value={inquiryForm.schoolName}
                        onChange={(e) => setInquiryForm({ ...inquiryForm, schoolName: e.target.value })}
                        placeholder="e.g. St. Austin Academy"
                        className="mt-1.5 h-10 w-full rounded-lg border border-border bg-page px-3 text-xs text-foreground placeholder:text-muted-foreground/60 focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
                      />
                    </div>
                    <div>
                      <label htmlFor="inquiry-learners" className="block text-xs font-semibold text-foreground">
                        Enrolled Learners
                      </label>
                      <select
                        id="inquiry-learners"
                        value={inquiryForm.learnerCount}
                        onChange={(e) => setInquiryForm({ ...inquiryForm, learnerCount: e.target.value })}
                        className="mt-1.5 h-10 w-full rounded-lg border border-border bg-page px-3 text-xs text-foreground focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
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
                    className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 text-xs font-semibold text-on-forest transition-colors hover:bg-forest-dark sm:text-sm"
                  >
                    Request consultation & walkthrough
                    <Send className="size-3.5" />
                  </button>
                  <p className="text-center text-[11px] text-muted-foreground">
                    Direct access also available via{' '}
                    <Link to="/login" className="font-medium text-forest hover:underline">
                      instant demo sign-in
                    </Link>
                    .
                  </p>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* FREQUENTLY ASKED QUESTIONS WITH ANIMATEPRESENCE ACCORDION */}
        <section id="faq" className="scroll-mt-16 border-b border-border/70 bg-surface py-20 sm:py-24">
          <div className="mx-auto max-w-4xl px-4 sm:px-8">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">Institutional FAQ</p>
              <h2 className="mt-2 font-serif text-3xl font-normal text-foreground sm:text-4xl">
                Frequently asked questions
              </h2>
            </div>

            <div className="mt-10 space-y-3">
              {faqItems.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="overflow-hidden rounded-xl border border-border bg-page transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                    >
                      <span>{item.q}</span>
                      {isOpen ? (
                        <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                      )}
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="border-t border-border px-5 py-4 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                            {item.a}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* CALL TO ACTION BANNER */}
        <section className="bg-sidebar px-4 py-16 text-center text-white sm:px-8 sm:py-20">
          <div className="mx-auto max-w-2xl">
            <span className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-white/10 text-mint-strong">
              <BookOpen aria-hidden="true" className="size-5" />
            </span>
            <h2 className="mt-5 font-serif text-3xl font-normal tracking-tight sm:text-4xl">
              A clearer picture of your school starts here.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70 sm:text-base">
              Create your institutional instance and bring classrooms, finance ledgers, and guardian communities together.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/onboard"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-on-forest hover:bg-forest-dark"
              >
                Get started
                <ArrowUpRight aria-hidden="true" className="size-4 text-on-forest" />
              </Link>
              <Link
                to="/login"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20"
              >
                Sign in to workspace
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* QUIET FOOTER */}
      <footer className="border-t border-border bg-page py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-8 lg:px-10">
          <Brand />
          <p className="text-center text-xs text-muted-foreground">
            © {new Date().getFullYear()} Darasa360°. School management, timetable, and cashless parent portal.
          </p>
          <div className="flex items-center gap-4 text-xs font-medium text-muted-foreground">
            <a href="#capabilities" className="hover:text-foreground">
              Capabilities
            </a>
            <Link to="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link to="/onboard" className="hover:text-foreground">
              School setup
            </Link>
          </div>
        </div>
      </footer>
    </div>
    </MotionConfig>
  );
}

export default LandingPage;
