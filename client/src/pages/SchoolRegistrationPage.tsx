import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  Lock,
  MailCheck,
  PhoneCall,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DocumentPreviewDialog,
  type PreviewableDocument,
} from '@/components/common/DocumentPreviewDialog';
import { PageContainer } from '@/components/common/PageContainer';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatDateTime } from '@/lib/format';
import {
  CURRENT_DPA_VERSION,
  CURRENT_TERMS_VERSION,
  listRegistrationInvites,
  PLAN_MODULE_OPTIONS,
  SCHOOL_APPROVAL_STATUS_LABEL,
  SCHOOL_APPROVAL_STATUS_TONE,
  submitInviteRegistration,
  validateRegistrationInvite,
} from '@/lib/school-approvals';
import { cn } from '@/lib/utils';
import type {
  SchoolApprovalRecord,
  SchoolDocumentType,
  SchoolOwnershipType,
  SchoolPlanModuleKey,
} from '@/types/types';

interface UploadedRegDoc {
  type: SchoolDocumentType;
  label: string;
  fileName: string;
  fileUrl: string;
  mimeType: string;
  size: number;
}

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || SAMPLE_PNG_DATA_URL));
    reader.onerror = () => reject(new Error('Failed to read uploaded file.'));
    reader.readAsDataURL(file);
  });
}

export default function SchoolRegistrationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';

  const [tokenInput, setTokenInput] = useState(initialToken);
  const inviteCheck = useMemo(() => validateRegistrationInvite(tokenInput), [tokenInput]);
  const availableInvites = useMemo(
    () => listRegistrationInvites().filter((i) => !i.usedAt && !i.expiredAt),
    []
  );

  const prefillSchoolName =
    inviteCheck.status === 'VALID'
      ? inviteCheck.demoRequest?.school_name || inviteCheck.invite.schoolName
      : '';
  const prefillAdminName =
    inviteCheck.status === 'VALID' ? inviteCheck.invite.recipientName : '';
  const prefillEmail =
    inviteCheck.status === 'VALID' ? inviteCheck.invite.recipientEmail : '';

  const [schoolName, setSchoolName] = useState(prefillSchoolName);
  const [moeRegistrationNo, setMoeRegistrationNo] = useState('');
  const [schoolType, setSchoolType] = useState<'STANDALONE' | 'MULTI_BRANCH'>('STANDALONE');
  const [ownershipType, setOwnershipType] = useState<SchoolOwnershipType>('private');
  const [branchCount, setBranchCount] = useState('1');
  const [schoolLevel, setSchoolLevel] = useState('Primary & Junior School (CBC)');
  const [county, setCounty] = useState('Nairobi');
  const [physicalAddress, setPhysicalAddress] = useState('');

  const [adminName, setAdminName] = useState(prefillAdminName);
  const [adminEmail, setAdminEmail] = useState(prefillEmail);
  const [officialPhone, setOfficialPhone] = useState(
    inviteCheck.status === 'VALID' && inviteCheck.invite.recipientPhone
      ? inviteCheck.invite.recipientPhone
      : '+2547'
  );
  const [schoolEmail, setSchoolEmail] = useState(prefillEmail);

  // Email & Phone OTP verification
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);

  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);

  // Documents
  const [schoolProofDoc, setSchoolProofDoc] = useState<UploadedRegDoc | null>(null);
  const [registrantProofDoc, setRegistrantProofDoc] = useState<UploadedRegDoc | null>(null);
  const [fireSafetyDoc, setFireSafetyDoc] = useState<UploadedRegDoc | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewableDocument | null>(null);

  // Modules & Terms
  const [selectedModules, setSelectedModules] = useState<SchoolPlanModuleKey[]>([
    'CORE_ACADEMICS',
    'FINANCE_WALLETS',
  ]);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<SchoolApprovalRecord | null>(null);

  const applyInviteToken = (nextToken: string) => {
    setTokenInput(nextToken);
    const nextParams = new URLSearchParams(searchParams);
    if (nextToken.trim()) {
      nextParams.set('token', nextToken.trim());
    } else {
      nextParams.delete('token');
    }
    setSearchParams(nextParams, { replace: true });

    const check = validateRegistrationInvite(nextToken);
    if (check.status === 'VALID') {
      setSchoolName(check.demoRequest?.school_name || check.invite.schoolName);
      setAdminName(check.invite.recipientName);
      setAdminEmail(check.invite.recipientEmail);
      setSchoolEmail(check.invite.recipientEmail);
      if (check.invite.recipientPhone) {
        setOfficialPhone(check.invite.recipientPhone);
      }
      setEmailVerified(false);
      setPhoneVerified(false);
      setEmailOtpSent(false);
      setPhoneOtpSent(false);
    }
  };

  const handleUploadDoc = async (
    event: ChangeEvent<HTMLInputElement>,
    type: SchoolDocumentType,
    label: string,
    setter: (doc: UploadedRegDoc) => void
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setter({
        type,
        label,
        fileName: file.name,
        fileUrl: dataUrl,
        mimeType: file.type || 'image/png',
        size: file.size || 102400,
      });
      toast.success(`Attached ${file.name}`);
    } catch {
      toast.error('Could not read the selected file.');
    }
  };

  const toggleModule = (key: SchoolPlanModuleKey, checked: boolean) => {
    if (key === 'CORE_ACADEMICS' || key === 'FINANCE_WALLETS') return;
    setSelectedModules((prev) =>
      checked ? Array.from(new Set([...prev, key])) : prev.filter((item) => item !== key)
    );
  };

  const handleVerifyEmailOtp = () => {
    if (emailOtpCode.trim().length < 4) {
      toast.error('Enter the verification code sent to your email.');
      return;
    }
    setEmailVerified(true);
    toast.success('Administrator email verified via OTP.');
  };

  const handleVerifyPhoneOtp = () => {
    if (phoneOtpCode.trim().length < 4) {
      toast.error('Enter the SMS verification code sent to your phone.');
      return;
    }
    setPhoneVerified(true);
    toast.success('Official phone verified via OTP.');
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const effectiveSchoolName =
      inviteCheck.status === 'VALID'
        ? inviteCheck.demoRequest?.school_name || inviteCheck.invite.schoolName
        : schoolName.trim();

    if (!effectiveSchoolName) {
      toast.error('Enter the official school name.');
      return;
    }
    if (!moeRegistrationNo.trim() || !county.trim() || !physicalAddress.trim()) {
      toast.error('Complete school registration / MOE number, county, and physical address.');
      return;
    }
    if (!adminName.trim() || !adminEmail.trim() || !officialPhone.trim() || !schoolEmail.trim()) {
      toast.error('Complete administrator and official school contact fields.');
      return;
    }
    if (!emailVerified || !phoneVerified) {
      toast.error('Verify both your email and phone number via OTP before submitting.');
      return;
    }
    if (!schoolProofDoc || !registrantProofDoc) {
      toast.error(
        'Upload both mandatory documents: proof of the school and proof of registrant authorization.'
      );
      return;
    }
    if (!termsAccepted) {
      toast.error('Accept the Terms of Service and Children’s Data Processing Agreement.');
      return;
    }

    setSubmitting(true);
    try {
      const docs = [schoolProofDoc, registrantProofDoc, ...(fireSafetyDoc ? [fireSafetyDoc] : [])];
      const { approval } = submitInviteRegistration({
        token: inviteCheck.status === 'VALID' ? inviteCheck.invite.token : undefined,
        schoolName: effectiveSchoolName,
        schoolType,
        ownershipType,
        branchCount: schoolType === 'MULTI_BRANCH' ? Math.max(2, Number(branchCount) || 2) : 1,
        moeRegistrationNo,
        schoolLevel,
        county,
        physicalAddress,
        adminName,
        adminEmail,
        officialPhone,
        schoolEmail,
        selectedModules,
        documents: docs,
        emailVerified,
        phoneVerified,
        termsVersion: CURRENT_TERMS_VERSION,
        dpaVersion: CURRENT_DPA_VERSION,
      });

      setSubmittedRecord(approval);
      toast.success('School registration submitted. Pending-approval workspace access is ready.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit school registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-page text-ink">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/95 px-3 py-4 backdrop-blur-md sm:px-5">
        <Link to="/landing" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-page text-forest">
            <BookOpen aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span translate="no" className="text-base font-semibold tracking-tight text-ink">
            Darasa360°
          </span>
        </Link>
        <div className="flex items-center gap-2.5">
          <Button asChild variant="outline" size="sm">
            <Link to="/demo/status">
              <ArrowLeft className="h-3.5 w-3.5" />
              Demo status
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
      </header>

      <PageContainer as="main" width="wide" className="px-3 py-8 sm:px-5 sm:py-10">
        {submittedRecord ? (
          <Card className="border-line bg-surface shadow-xs">
            <CardContent className="space-y-6 p-6 sm:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      label={SCHOOL_APPROVAL_STATUS_LABEL[submittedRecord.status]}
                      tone={SCHOOL_APPROVAL_STATUS_TONE[submittedRecord.status]}
                    />
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {submittedRecord.school_code}
                    </span>
                  </div>
                  <h1 className="font-serif text-2xl font-normal tracking-tight text-ink sm:text-3xl">
                    {submittedRecord.school_name} is registered
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Your compliance packet is queued for reviewer verification (target: 1 to 2 business days).
                  </p>
                </div>
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="h-6 w-6" />
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                  <h2 className="text-sm font-semibold text-foreground">
                    Unlocked immediately (Pending-Approval Mode)
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Keep setup momentum while verification runs:
                  </p>
                  <ul className="mt-3 space-y-1.5 text-xs text-foreground">
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      Set up school profile, branding & campused branches
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      Configure academic year, terms, grade levels & classes
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      Invite staff accounts & draft fee plans using sample data
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
                  <h2 className="text-sm font-semibold text-foreground">
                    Held until approval completes
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    High-risk actions unlock automatically once verified:
                  </p>
                  <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                    <li>· Sending SMS or email broadcasts to parents</li>
                    <li>· Collecting M-Pesa, Stripe, bank, or cash payments</li>
                    <li>· Issuing real student invoices & billing batches</li>
                    <li>· Importing real pupil records & creating parent portal logins</li>
                  </ul>
                </div>
              </div>

              {submittedRecord.terms_acceptance ? (
                <div className="rounded-lg border border-line bg-page px-4 py-3 text-xs tabular-nums text-muted-foreground">
                  Accepted Terms v{submittedRecord.terms_acceptance.termsVersion} & Children&apos;s DPA{' '}
                  {submittedRecord.terms_acceptance.dpaVersion} by{' '}
                  <span className="font-medium text-foreground">
                    {submittedRecord.terms_acceptance.acceptedByName}
                  </span>{' '}
                  at {formatDateTime(submittedRecord.terms_acceptance.acceptedAt)} (IP{' '}
                  {submittedRecord.terms_acceptance.ip}).
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <Button asChild variant="outline">
                  <Link to="/demo/status">View application status</Link>
                </Button>
                <Button asChild>
                  <Link to="/login">Sign in to workspace</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">
                Self-registration · Approval as a gate
              </p>
              <h1 className="font-serif text-3xl font-normal tracking-tight text-ink">
                Complete your school registration
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                Verify your contact details, upload proof of school and registrant authorization, and start configuring your workspace immediately while platform reviewers confirm your packet.
              </p>
            </div>

            {/* Invite link validation strip */}
            <Card className="border-line bg-surface shadow-xs">
              <CardContent className="space-y-3 p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Label htmlFor="invite-token-input">Single-use registration invite code</Label>
                    <Input
                      id="invite-token-input"
                      value={tokenInput}
                      onChange={(e) => applyInviteToken(e.target.value)}
                      placeholder="e.g., INV-LAKEVIEW-2026"
                      className="font-mono text-sm"
                    />
                  </div>
                  {availableInvites.length > 0 && inviteCheck.status !== 'VALID' ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => applyInviteToken(availableInvites[0].token)}
                    >
                      Use active invite ({availableInvites[0].schoolName})
                    </Button>
                  ) : null}
                </div>

                {inviteCheck.status === 'VALID' ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Valid single-use invite for{' '}
                      <strong className="font-semibold">{inviteCheck.invite.schoolName}</strong> · Expires{' '}
                      <span className="tabular-nums">{formatDateTime(inviteCheck.invite.expiresAt)}</span>
                    </span>
                  </div>
                ) : inviteCheck.status === 'USED' ? (
                  <div className="flex items-center gap-2 rounded-lg border border-error-border bg-error-soft px-3 py-2 text-xs text-error">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      This single-use registration link was already redeemed on{' '}
                      {formatDateTime(inviteCheck.invite?.usedAt ?? null)}.
                    </span>
                  </div>
                ) : inviteCheck.status === 'EXPIRED' ? (
                  <div className="flex items-center gap-2 rounded-lg border border-error-border bg-error-soft px-3 py-2 text-xs text-error">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      This registration invite has expired (30-day window elapsed). Request a fresh link from onboarding.
                    </span>
                  </div>
                ) : tokenInput.trim() ? (
                  <p className="text-xs text-destructive">
                    Invite code not recognized. Double-check the token from your approval email or continue with manual registration below.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Opened from an approval email? Paste your invite token above, or enter your school registration details directly.
                  </p>
                )}
              </CardContent>
            </Card>

            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              {/* 1. School Identity */}
              <Card className="border-line bg-surface shadow-xs">
                <CardHeader className="border-b border-line pb-4">
                  <CardTitle className="text-base">1. School identity & registration</CardTitle>
                  <CardDescription>
                    Official institutional name, Ministry of Education / NEMIS registration number, level, and location.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="reg-school-name">Official school name</Label>
                    <div className="relative">
                      <Input
                        id="reg-school-name"
                        value={
                          inviteCheck.status === 'VALID'
                            ? inviteCheck.demoRequest?.school_name || inviteCheck.invite.schoolName
                            : schoolName
                        }
                        onChange={(e) => setSchoolName(e.target.value)}
                        readOnly={inviteCheck.status === 'VALID'}
                        className={cn(inviteCheck.status === 'VALID' && 'bg-muted/50 pr-9')}
                        placeholder="e.g., Lakeview International Academy"
                        required
                      />
                      {inviteCheck.status === 'VALID' ? (
                        <Lock
                          aria-hidden="true"
                          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                        />
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="reg-moe-no">Ministry of Education / NEMIS / Centre no.</Label>
                    <Input
                      id="reg-moe-no"
                      value={moeRegistrationNo}
                      onChange={(e) => setMoeRegistrationNo(e.target.value)}
                      placeholder="e.g., MOE/KSM/PR/77412"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="reg-school-level">School type & curriculum level</Label>
                    <Input
                      id="reg-school-level"
                      value={schoolLevel}
                      onChange={(e) => setSchoolLevel(e.target.value)}
                      placeholder="e.g., Primary & Junior Secondary"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="reg-structure">Campus structure</Label>
                    <Select
                      value={schoolType}
                      onValueChange={(value) => setSchoolType(value as 'STANDALONE' | 'MULTI_BRANCH')}
                    >
                      <SelectTrigger id="reg-structure">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="STANDALONE">Standalone campus</SelectItem>
                        <SelectItem value="MULTI_BRANCH">Multi-branch group</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="reg-ownership">Ownership</Label>
                    <Select
                      value={ownershipType}
                      onValueChange={(value) => setOwnershipType(value as SchoolOwnershipType)}
                    >
                      <SelectTrigger id="reg-ownership">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="private">Private</SelectItem>
                        <SelectItem value="public">Public</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {schoolType === 'MULTI_BRANCH' ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-branch-count">Number of campuses</Label>
                      <Input
                        id="reg-branch-count"
                        type="number"
                        min={2}
                        max={25}
                        value={branchCount}
                        onChange={(e) => setBranchCount(e.target.value)}
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-county">County</Label>
                      <Input
                        id="reg-county"
                        value={county}
                        onChange={(e) => setCounty(e.target.value)}
                        placeholder="e.g., Kisumu"
                        required
                      />
                    </div>
                  )}

                  {schoolType === 'MULTI_BRANCH' ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-county">Primary county</Label>
                      <Input
                        id="reg-county"
                        value={county}
                        onChange={(e) => setCounty(e.target.value)}
                        placeholder="e.g., Nairobi"
                        required
                      />
                    </div>
                  ) : null}

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="reg-address">Physical street / estate address</Label>
                    <Input
                      id="reg-address"
                      value={physicalAddress}
                      onChange={(e) => setPhysicalAddress(e.target.value)}
                      placeholder="e.g., Milimani Road, Plot 42"
                      required
                    />
                  </div>
                </CardContent>
              </Card>

              {/* 2. Administrator Details & OTP Verification */}
              <Card className="border-line bg-surface shadow-xs">
                <CardHeader className="border-b border-line pb-4">
                  <CardTitle className="text-base">
                    2. Primary administrator & OTP contact verification
                  </CardTitle>
                  <CardDescription>
                    Both administrator email and official school phone must pass OTP verification before review begins.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5 pt-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-admin-name">Administrator full name</Label>
                      <Input
                        id="reg-admin-name"
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        placeholder="e.g., Miriam Achieng"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-school-email">Official school email</Label>
                      <Input
                        id="reg-school-email"
                        type="email"
                        value={schoolEmail}
                        onChange={(e) => setSchoolEmail(e.target.value)}
                        placeholder="info@school.ac.ke"
                        required
                      />
                    </div>
                  </div>

                  {/* Email OTP */}
                  <div className="rounded-xl border border-line bg-page/60 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Label htmlFor="reg-admin-email">Administrator email (OTP verified)</Label>
                        <Input
                          id="reg-admin-email"
                          type="email"
                          value={adminEmail}
                          onChange={(e) => {
                            setAdminEmail(e.target.value);
                            setEmailVerified(false);
                          }}
                          placeholder="principal@school.ac.ke"
                          required
                        />
                      </div>
                      {emailVerified ? (
                        <span className="inline-flex h-9 items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <MailCheck className="h-4 w-4" />
                          Email verified
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (!adminEmail.trim()) {
                              toast.error('Enter an administrator email first.');
                              return;
                            }
                            setEmailOtpSent(true);
                            toast.success(`Verification code dispatched to ${adminEmail.trim()}.`);
                          }}
                        >
                          Send email OTP
                        </Button>
                      )}
                    </div>

                    {emailOtpSent && !emailVerified ? (
                      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                        <div className="space-y-1">
                          <Label htmlFor="reg-email-otp" className="text-xs">
                            6-digit email OTP (test code: <span className="font-mono">482910</span>)
                          </Label>
                          <Input
                            id="reg-email-otp"
                            value={emailOtpCode}
                            onChange={(e) => setEmailOtpCode(e.target.value)}
                            placeholder="482910"
                            className="h-8 w-40 font-mono text-xs"
                          />
                        </div>
                        <Button type="button" size="sm" onClick={handleVerifyEmailOtp}>
                          Verify email OTP
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {/* Phone OTP */}
                  <div className="rounded-xl border border-line bg-page/60 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Label htmlFor="reg-phone">Official school phone (OTP verified)</Label>
                        <Input
                          id="reg-phone"
                          value={officialPhone}
                          onChange={(e) => {
                            setOfficialPhone(e.target.value);
                            setPhoneVerified(false);
                          }}
                          placeholder="+254712345678"
                          required
                        />
                      </div>
                      {phoneVerified ? (
                        <span className="inline-flex h-9 items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <PhoneCall className="h-4 w-4" />
                          Phone verified
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (officialPhone.trim().length < 9) {
                              toast.error('Enter a valid school phone number first.');
                              return;
                            }
                            setPhoneOtpSent(true);
                            toast.success(`SMS verification code sent to ${officialPhone.trim()}.`);
                          }}
                        >
                          Send phone OTP
                        </Button>
                      )}
                    </div>

                    {phoneOtpSent && !phoneVerified ? (
                      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                        <div className="space-y-1">
                          <Label htmlFor="reg-phone-otp" className="text-xs">
                            6-digit SMS OTP (test code: <span className="font-mono">739104</span>)
                          </Label>
                          <Input
                            id="reg-phone-otp"
                            value={phoneOtpCode}
                            onChange={(e) => setPhoneOtpCode(e.target.value)}
                            placeholder="739104"
                            className="h-8 w-40 font-mono text-xs"
                          />
                        </div>
                        <Button type="button" size="sm" onClick={handleVerifyPhoneOtp}>
                          Verify phone OTP
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </CardContent>
              </Card>

              {/* 3. Mandatory Documents */}
              <Card className="border-line bg-surface shadow-xs">
                <CardHeader className="border-b border-line pb-4">
                  <CardTitle className="text-base">3. Required compliance documents</CardTitle>
                  <CardDescription>
                    Keep signup friction minimal: start with one proof of the school and one proof of registrant authorization.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-5">
                  {[
                    {
                      id: 'doc-school-proof',
                      type: 'SCHOOL_REGISTRATION_CERT' as SchoolDocumentType,
                      label: 'Proof of school (Registration certificate or Ministry licence) *',
                      doc: schoolProofDoc,
                      setter: setSchoolProofDoc,
                    },
                    {
                      id: 'doc-registrant-proof',
                      type: 'REGISTRANT_AUTHORIZATION' as SchoolDocumentType,
                      label:
                        'Proof of registrant (Signed authorization letter or Principal/Proprietor ID) *',
                      doc: registrantProofDoc,
                      setter: setRegistrantProofDoc,
                    },
                    {
                      id: 'doc-fire-safety',
                      type: 'FIRE_SAFETY_CERT' as SchoolDocumentType,
                      label: 'Fire safety / county clearance certificate (Optional)',
                      doc: fireSafetyDoc,
                      setter: setFireSafetyDoc,
                    },
                  ].map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-page/50 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1">
                        <Label htmlFor={item.id} className="text-sm font-medium text-foreground">
                          {item.label}
                        </Label>
                        {item.doc ? (
                          <p className="flex items-center gap-1.5 truncate text-xs text-forest">
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span>{item.doc.fileName}</span>
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Accepts PDF, PNG, or JPG
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.doc ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setPreviewDoc({
                                label: item.doc!.label,
                                originalName: item.doc!.fileName,
                                contentType: item.doc!.mimeType,
                                size: item.doc!.size,
                                url: item.doc!.fileUrl,
                              })
                            }
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </Button>
                        ) : null}
                        <label
                          htmlFor={item.id}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-muted"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {item.doc ? 'Replace' : 'Upload file'}
                          <input
                            id={item.id}
                            type="file"
                            accept="application/pdf,image/png,image/jpeg,image/webp"
                            className="sr-only"
                            onChange={(e) =>
                              void handleUploadDoc(e, item.type, item.label, item.setter)
                            }
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* 4. Optional Modules */}
              <Card className="border-line bg-surface shadow-xs">
                <CardHeader className="border-b border-line pb-4">
                  <CardTitle className="text-base">4. Modules & plan configuration</CardTitle>
                  <CardDescription>
                    Core academics and finance are enabled by default. Specialized modules stay off unless selected.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 pt-5 sm:grid-cols-2">
                  {PLAN_MODULE_OPTIONS.map((mod) => {
                    const checked = selectedModules.includes(mod.key);
                    return (
                      <label
                        key={mod.key}
                        className="flex items-start gap-3 rounded-xl border border-line bg-page/40 p-3.5 text-sm"
                      >
                        <Checkbox
                          checked={checked}
                          disabled={mod.alwaysOn}
                          onCheckedChange={(val) => toggleModule(mod.key, Boolean(val))}
                          aria-label={mod.label}
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">{mod.label}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{mod.description}</p>
                        </div>
                      </label>
                    );
                  })}
                </CardContent>
              </Card>

              {/* 5. Terms & DPA */}
              <Card className="border-line bg-surface shadow-xs">
                <CardHeader className="border-b border-line pb-4">
                  <CardTitle className="text-base">
                    5. Terms of Service & Children’s Data Processing Agreement
                  </CardTitle>
                  <CardDescription>
                    Version {CURRENT_TERMS_VERSION} · DPA {CURRENT_DPA_VERSION}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-5">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Under the Darasa360 Data Processing Agreement ({CURRENT_DPA_VERSION}), your school remains the{' '}
                    <strong className="font-medium text-foreground">Data Controller</strong> for all learner and guardian records. Because children&apos;s data is sensitive, real learner CSV imports, parent portal accounts, and messaging unlock only after verification and signed DPA acceptance.
                  </p>
                  <label className="flex items-start gap-3 rounded-xl border border-line bg-page/60 p-3.5 text-xs">
                    <Checkbox
                      checked={termsAccepted}
                      onCheckedChange={(val) => setTermsAccepted(Boolean(val))}
                      aria-label="Accept Terms and Data Processing Agreement"
                    />
                    <span className="leading-relaxed text-foreground">
                      I confirm that I am authorized to register this institution, accept the Terms of Service ({CURRENT_TERMS_VERSION}) and Children&apos;s Data Processing Agreement ({CURRENT_DPA_VERSION}), and agree to log my acceptance timestamp.
                    </span>
                  </label>
                </CardContent>
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Review target: 1 to 2 business days · Pending-approval setup starts right away
                </p>
                <Button type="submit" disabled={submitting} className="whitespace-nowrap">
                  <ShieldCheck className="h-4 w-4" />
                  Submit school registration
                </Button>
              </div>
            </form>
          </div>
        )}
      </PageContainer>

      <DocumentPreviewDialog
        document={previewDoc}
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
