import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Calendar,
   CheckCircle,
  Clock,
  CreditCard,
  Download,
  FileText,
  HelpCircle,
  MessageSquare,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageContainer } from '@/components/common/PageContainer';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import {
  DEMO_REQUEST_STATUS_LABEL,
  DEMO_REQUEST_STATUS_TONE,
  findDemoRequestByEmail,
  getDemoRequestById,
  listDemoRequests,
} from '@/lib/demo-requests';
import { formatDateTime } from '@/lib/format';
import { listRegistrationInvites } from '@/lib/school-approvals';

export default function DemoStatusPage() {
  const { user } = useAuth();
  const location = useLocation();
  const state = (location.state as {
    requestId?: string;
    email?: string;
    schoolName?: string;
    firstName?: string;
    lastName?: string;
    role?: string;
  } | null);

  const matchedRequest =
    (state?.requestId ? getDemoRequestById(state.requestId) : null) ??
    (state?.email ? findDemoRequestByEmail(state.email) : null) ??
    (!state ? listDemoRequests()[0] ?? null : null);

  const activeInvite = matchedRequest
    ? listRegistrationInvites().find(
        (inv) => inv.demoRequestId === matchedRequest.id && !inv.usedAt && !inv.expiredAt
      ) ?? null
    : null;

  const requestStatus = matchedRequest?.status ?? 'PENDING';
  const demoDetails = {
    referenceCode: matchedRequest?.reference_code ?? 'DEMO-2026-1042',
    email: matchedRequest?.email ?? state?.email ?? 'educator@school.edu',
    schoolName: matchedRequest?.school_name ?? state?.schoolName ?? 'Cedar Grove Academy',
    applicantName: matchedRequest
      ? `${matchedRequest.first_name} ${matchedRequest.last_name}`
      : state && state.firstName
        ? `${state.firstName} ${state.lastName ?? ''}`.trim()
        : 'Alex Morgan',
    role: matchedRequest?.role_title ?? state?.role ?? 'Administrator',
    requestDate: matchedRequest
      ? formatDateTime(matchedRequest.created_at)
      : new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    status: DEMO_REQUEST_STATUS_LABEL[requestStatus],
    statusTone: DEMO_REQUEST_STATUS_TONE[requestStatus],
    specialistAssigned: matchedRequest?.assigned_specialist
      ? `${matchedRequest.assigned_specialist} (Senior Education Consultant)`
      : 'Dr. Sarah Lin (Senior Education Consultant)',
    estimatedContact: matchedRequest?.scheduled_for
      ? `Scheduled: ${formatDateTime(matchedRequest.scheduled_for)}`
      : 'Within 24 hours',
    reviewNotes: matchedRequest?.review_notes ?? null,
    rejectionReason: matchedRequest?.rejection_reason ?? null,
  };

  const [activeTab, setActiveTab] = useState('all');
  const [questionText, setQuestionText] = useState('');

  const handleAskQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    toast.success('Question sent to your assigned specialist! They will reply via email shortly.');
    setQuestionText('');
  };

  const handleDownloadBrochure = () => {
    toast.success('Downloading Darasa360° Comprehensive School Operations Brochure (PDF)…');
  };

  return (
    <div className="min-h-dvh bg-page text-ink flex flex-col">
      {/* Header */}
      <header className="border-b border-line bg-surface px-3 py-4 flex items-center justify-between sm:px-5 sticky top-0 z-20 backdrop-blur-md bg-surface/90">
        <Link to={user ? '/' : '/login'} className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-page text-forest">
            <BookOpen aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span translate="no" className="text-base font-semibold tracking-tight text-ink">
            Darasa360°
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadBrochure}
            className="hidden sm:inline-flex gap-1.5 border-line text-muted-foreground hover:text-forest"
          >
            <Download className="h-3.5 w-3.5" />
            Download Brochure
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5 border-line">
            <Link to="/login">
              <ArrowLeft className="h-3.5 w-3.5" />
              Sign In
            </Link>
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <PageContainer as="main" width="wide" className="px-3 py-8 sm:px-5 space-y-10 flex-1">
        {/* Hero Banner with Status Tracker */}
        <div className="relative overflow-hidden rounded-3xl border border-line bg-surface p-8 sm:p-10 shadow-xs">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-mint-strong/20 blur-3xl pointer-events-none" />
          
          <div className="relative z-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <StatusBadge label={demoDetails.status} tone={demoDetails.statusTone} />
                  <span className="font-mono text-xs text-muted-foreground">
                    Ref: {demoDetails.referenceCode}
                  </span>
                </div>
                <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-normal tracking-tight text-ink">
                  Welcome, {demoDetails.applicantName}.
                </h1>
                <p className="mt-1 text-sm sm:text-base text-muted-foreground">
                  {requestStatus === 'APPROVED' ? (
                    <>
                      Your demo request for <strong className="text-ink font-medium">{demoDetails.schoolName}</strong> has been approved and cleared for onboarding.
                    </>
                  ) : requestStatus === 'CONTACTED' ? (
                    <>
                      Our specialist has contacted your team regarding <strong className="text-ink font-medium">{demoDetails.schoolName}</strong> and is finalizing next steps.
                    </>
                  ) : requestStatus === 'DEMO_SCHEDULED' ? (
                    <>
                      Your live walkthrough for <strong className="text-ink font-medium">{demoDetails.schoolName}</strong> has been scheduled.
                    </>
                  ) : requestStatus === 'REJECTED' ? (
                    <>
                      Your demo request for <strong className="text-ink font-medium">{demoDetails.schoolName}</strong> requires follow-up before provisioning.
                    </>
                  ) : (
                    <>
                      Your demo request for <strong className="text-ink font-medium">{demoDetails.schoolName}</strong> has been received and is pending review.
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                {requestStatus === 'APPROVED' ? (
                  <Button asChild className="bg-forest text-on-forest hover:bg-forest-dark gap-2">
                    <Link
                      to={
                        activeInvite
                          ? `/register?token=${encodeURIComponent(activeInvite.token)}`
                          : '/register'
                      }
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Complete school registration
                    </Link>
                  </Button>
                ) : null}
                <Button
                  onClick={() => toast.success(`Specialist notification sent! ${demoDetails.specialistAssigned.split(' (')[0]} will reach out soon.`)}
                  variant={requestStatus === 'APPROVED' ? 'outline' : 'default'}
                  className={
                    requestStatus === 'APPROVED'
                      ? 'border-line gap-2'
                      : 'bg-forest text-on-forest hover:bg-forest-dark gap-2'
                  }
                >
                  <MessageSquare className="h-4 w-4" />
                  Contact Specialist
                </Button>
                <Button
                  variant="outline"
                  onClick={handleDownloadBrochure}
                  className="border-line gap-2"
                >
                  <Download className="h-4 w-4" />
                  Overview PDF
                </Button>
              </div>
            </div>

            {activeInvite && requestStatus === 'APPROVED' ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-foreground">
                <p className="font-semibold">Single-use school registration invite ready</p>
                <p className="mt-1 text-muted-foreground">
                  Token <span className="font-mono font-semibold text-foreground">{activeInvite.token}</span> · Expires {formatDateTime(activeInvite.expiresAt)}. Complete registration within 7 days to unlock pending-approval setup.
                </p>
              </div>
            ) : null}

            {demoDetails.rejectionReason ? (
              <div className="rounded-xl border border-error-border bg-error-soft p-4 text-sm text-error">
                <p className="font-semibold">Review Feedback</p>
                <p className="mt-1 text-xs leading-relaxed">{demoDetails.rejectionReason}</p>
              </div>
            ) : demoDetails.reviewNotes ? (
              <div className="rounded-xl border border-mint-strong/50 bg-mint-soft/70 p-4 text-sm text-forest">
                <p className="font-semibold">Specialist Note</p>
                <p className="mt-1 text-xs leading-relaxed">{demoDetails.reviewNotes}</p>
              </div>
            ) : null}

            {/* Stepper Progress */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-6 border-t border-line-soft">
              <div className="space-y-1.5 p-3 rounded-xl bg-mint-soft/60 border border-mint-strong/40">
                <div className="flex items-center justify-between text-xs font-semibold text-forest">
                  <span>Step 1</span>
                  <CheckCircle className="h-4 w-4 text-forest" />
                </div>
                <p className="text-xs font-medium text-ink">Pending review</p>
                <p className="text-[11px] text-muted-foreground">{demoDetails.requestDate}</p>
              </div>

              <div
                className={`space-y-1.5 p-3 rounded-xl border ${
                  requestStatus === 'DEMO_SCHEDULED' ||
                  requestStatus === 'CONTACTED' ||
                  requestStatus === 'APPROVED'
                    ? 'bg-mint-soft/60 border-mint-strong/40'
                    : 'bg-surface border-line shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-forest">
                  <span>Step 2</span>
                  {requestStatus === 'DEMO_SCHEDULED' ||
                  requestStatus === 'CONTACTED' ||
                  requestStatus === 'APPROVED' ? (
                    <CheckCircle className="h-4 w-4 text-forest" />
                  ) : (
                    <Clock className="h-4 w-4 text-forest" />
                  )}
                </div>
                <p className="text-xs font-medium text-ink">Demo scheduled</p>
                <p className="text-[11px] text-muted-foreground">
                  {requestStatus === 'PENDING'
                    ? 'Awaiting booking'
                    : requestStatus === 'REJECTED'
                      ? 'Closed'
                      : demoDetails.estimatedContact}
                </p>
              </div>

              <div
                className={`space-y-1.5 p-3 rounded-xl border ${
                  requestStatus === 'CONTACTED' || requestStatus === 'APPROVED'
                    ? 'bg-mint-soft/60 border-mint-strong/40'
                    : requestStatus === 'DEMO_SCHEDULED'
                      ? 'bg-surface border-line shadow-xs'
                      : 'bg-surface border-line opacity-75'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                  <span
                    className={
                      requestStatus === 'CONTACTED' || requestStatus === 'APPROVED'
                        ? 'text-forest'
                        : ''
                    }
                  >
                    Step 3
                  </span>
                  {requestStatus === 'CONTACTED' || requestStatus === 'APPROVED' ? (
                    <CheckCircle className="h-4 w-4 text-forest" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-line-strong" />
                  )}
                </div>
                <p className="text-xs font-medium text-ink">Contacted</p>
                <p className="text-[11px] text-muted-foreground">
                  {matchedRequest?.contacted_at
                    ? formatDateTime(matchedRequest.contacted_at)
                    : requestStatus === 'CONTACTED' || requestStatus === 'APPROVED'
                      ? 'Follow-up completed'
                      : 'After walkthrough'}
                </p>
              </div>

              <div
                className={`space-y-1.5 p-3 rounded-xl border ${
                  requestStatus === 'APPROVED'
                    ? 'bg-mint-soft/60 border-mint-strong/40'
                    : requestStatus === 'REJECTED'
                      ? 'bg-error-soft/50 border-error-border'
                      : 'bg-surface border-line opacity-75'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                  <span className={requestStatus === 'APPROVED' ? 'text-forest' : ''}>
                    Step 4
                  </span>
                  {requestStatus === 'APPROVED' ? (
                    <CheckCircle className="h-4 w-4 text-forest" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-line-strong" />
                  )}
                </div>
                <p className="text-xs font-medium text-ink">
                  {requestStatus === 'REJECTED' ? 'Declined' : 'Approved'}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {requestStatus === 'APPROVED'
                    ? 'Cleared for onboarding'
                    : requestStatus === 'REJECTED'
                      ? 'See feedback above'
                      : 'Final review decision'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Details Grid & Ask Specialist */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <Card className="border-line bg-surface shadow-xs lg:col-span-2">
            <CardHeader className="border-b border-line-soft">
              <CardTitle className="font-serif text-xl font-normal">Request & Specialist Summary</CardTitle>
              <CardDescription>Review your submitted appointment preferences</CardDescription>
            </CardHeader>
            <CardContent className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Applicant Profile</span>
                <p className="text-sm font-medium text-ink">{demoDetails.applicantName} ({demoDetails.role})</p>
                <p className="text-xs text-muted-foreground">{demoDetails.email}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Institution</span>
                <p className="text-sm font-medium text-ink">{demoDetails.schoolName}</p>
                <p className="text-xs text-muted-foreground">Multi-Branch Campus Configuration</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Assigned Consultant</span>
                <p className="text-sm font-medium text-ink">{demoDetails.specialistAssigned}</p>
                <p className="text-xs text-muted-foreground">Specializing in K-12 & Tertiary Operations</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Response SLA</span>
                <p className="text-sm font-medium text-ink">{demoDetails.estimatedContact}</p>
                <p className="text-xs text-muted-foreground">Direct calendar invite via email</p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-line bg-surface shadow-xs">
            <CardHeader className="border-b border-line-soft">
              <CardTitle className="font-serif text-xl font-normal">Have a Quick Question?</CardTitle>
              <CardDescription>Message your specialist directly</CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <form onSubmit={handleAskQuestion} className="space-y-3">
                <textarea
                  rows={4}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="e.g., Can we import our existing student CSV rosters?"
                  className="w-full rounded-lg border border-line bg-page p-3 text-sm text-ink placeholder:text-muted-foreground outline-none focus:border-forest focus:ring-2 focus:ring-forest/15"
                  required
                />
                <Button type="submit" className="w-full bg-forest text-on-forest hover:bg-forest-dark gap-2">
                  <Send className="h-4 w-4" />
                  Send to Specialist
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* System Information & Core Features Showcase with Tabs */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line-soft pb-4">
            <div>
              <h2 className="font-serif text-2xl font-normal text-ink">System Information & Core Features</h2>
              <p className="text-sm text-muted-foreground">Explore the unified modules included in Darasa360°</p>
            </div>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full sm:w-auto">
              <TabsList className="bg-soft border border-line">
                <TabsTrigger value="all">All Modules</TabsTrigger>
                <TabsTrigger value="academic">Academic & Roster</TabsTrigger>
                <TabsTrigger value="finance">Finance & Wallets</TabsTrigger>
                <TabsTrigger value="governance">Governance</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {(activeTab === 'all' || activeTab === 'academic') && (
              <>
                <Card className="border-line bg-surface shadow-xs transition-all hover:border-forest/50">
                  <CardHeader className="pb-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-page text-forest mb-2">
                      <Users className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-base font-semibold">Admissions & Student Rosters</CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      Complete student lifecycle management from application inquiry, document uploads, term cohort placement, to graduation tracking.
                    </CardDescription>
                  </CardHeader>
                </Card>

                <Card className="border-line bg-surface shadow-xs transition-all hover:border-forest/50">
                  <CardHeader className="pb-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-page text-forest mb-2">
                      <Calendar className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-base font-semibold">Academic Calendar & Timetables</CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      Multi-term scheduling, exam timetables, co-curricular club management, and automated daily attendance registers.
                    </CardDescription>
                  </CardHeader>
                </Card>

                <Card className="border-line bg-surface shadow-xs transition-all hover:border-forest/50">
                  <CardHeader className="pb-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-page text-forest mb-2">
                      <Building2 className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-base font-semibold">Multi-Branch Campus Management</CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      Unified administration across multiple school campuses with regional currency settings and branch-specific reporting.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </>
            )}

            {(activeTab === 'all' || activeTab === 'finance') && (
              <>
                <Card className="border-line bg-surface shadow-xs transition-all hover:border-forest/50">
                  <CardHeader className="pb-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-page text-forest mb-2">
                      <CreditCard className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-base font-semibold">Fee Ledgers & Student Wallets</CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      Automated term invoicing, digital student wallet balances, receipt reconciliation, and secure payment settlements.
                    </CardDescription>
                  </CardHeader>
                </Card>

                <Card className="border-line bg-surface shadow-xs transition-all hover:border-forest/50">
                  <CardHeader className="pb-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-page text-forest mb-2">
                      <FileText className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-base font-semibold">General Ledger & Accounting</CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      Double-entry chart of accounts, expense tracking, balance sheets, and real-time financial reporting for bursars.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </>
            )}

            {(activeTab === 'all' || activeTab === 'governance') && (
              <>
                <Card className="border-line bg-surface shadow-xs transition-all hover:border-forest/50">
                  <CardHeader className="pb-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-page text-forest mb-2">
                      <ShieldCheck className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-base font-semibold">Guardian Portal & RBAC</CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      Role-scoped access controls ensuring parents view only linked children's grades, fee balances, and notices securely.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </>
            )}
          </div>
        </div>

        {/* FAQ Section */}
        <div className="space-y-6">
          <div className="border-b border-line-soft pb-3 flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-forest" />
            <h2 className="font-serif text-xl font-normal text-ink">Frequently Asked Questions</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-line bg-surface p-6 space-y-2">
              <h3 className="font-semibold text-sm text-ink">How long does the live demo walkthrough take?</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Typically 30 to 45 minutes, tailored specifically to your school's curriculum structure, fee collection workflows, and multi-branch setup.
              </p>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-6 space-y-2">
              <h3 className="font-semibold text-sm text-ink">Can we test drive the system with our own data?</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Yes! Following your demo call, your specialist will provision a fully configured sandbox environment pre-loaded or ready for your CSV data imports.
              </p>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-6 space-y-2">
              <h3 className="font-semibold text-sm text-ink">Is Darasa360° secure and GDPR / FERPA compliant?</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Absolutely. All institutional records are encrypted at rest and in transit with strict role-scoped access control and immutable audit logging.
              </p>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-6 space-y-2">
              <h3 className="font-semibold text-sm text-ink">How do we transition from our legacy software?</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Our customer success engineers assist with complete data migration, staff training, and term-start setup at zero downtime.
              </p>
            </div>
          </div>
        </div>

        {/* Call to Action */}
        <div className="rounded-3xl border border-line bg-gradient-to-br from-surface to-mint-soft p-8 sm:p-12 text-center space-y-4">
          <h3 className="font-serif text-2xl font-normal">Want to explore right now?</h3>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto">
            You can sign in to the pre-seeded demo workspace immediately to test live rosters, fee ledgers, and reporting tools.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-3">
            <Button asChild className="bg-forest text-on-forest hover:bg-forest-dark h-11 px-8 rounded-xl">
              <Link to="/login">Sign In / Explore Demo Workspace</Link>
            </Button>
          </div>
        </div>
      </PageContainer>

      {/* Footer */}
      <footer className="border-t border-line bg-surface px-3 py-6 text-center text-xs text-muted-foreground sm:px-5">
        © {new Date().getFullYear()} <span translate="no">Darasa360°</span> · Comprehensive School Operations Operating System
      </footer>
    </div>
  );
}
