import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { toast } from 'sonner';
import campusCourtyardImg from '@/assets/images/darasa_campus_courtyard_1796277036850.jpg';
import { AuthActionButton } from '@/components/common/AuthActionButton';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/components/ui/form';
import { FloatingInput } from '@/components/ui/floating-input';
import { useAuth } from '@/contexts/AuthContext';
import { createDemoRequest } from '@/lib/demo-requests';
import { isSupabaseMock } from '@/lib/supabase';
import { useUiStore } from '@/stores/useUiStore';

const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

const demoRequestSchema = z
  .object({
    firstName: z.string().trim().min(1, 'First name is required.'),
    lastName: z.string().trim().min(1, 'Last name is required.'),
    email: z.string().trim().email('Enter a valid work email address.'),
    schoolName: z.string().trim().min(1, 'School name is required.'),
    role: z.string().trim().min(1, 'Role or title is required.'),
    password: z.string().min(8, 'Password must be at least 8 characters long.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

function getPasswordStrength(password: string): { score: number; label: string; color: string } {
  if (!password) return { score: 0, label: '', color: 'bg-line' };
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-error' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-warning' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-info' };
  return { score: 4, label: 'Strong', color: 'bg-success' };
}

type SignInValues = z.infer<typeof signInSchema>;
type ForgotValues = z.infer<typeof forgotSchema>;
type DemoRequestValues = z.infer<typeof demoRequestSchema>;

const PILLARS = [
  {
    index: '01',
    title: 'Admissions & rosters',
    detail: 'Students, branches, and term cohorts',
  },
  {
    index: '02',
    title: 'Fee ledger & wallets',
    detail: 'Invoices, settlements, and audit trails',
  },
  {
    index: '03',
    title: 'Guardian access',
    detail: 'Linked families and scoped visibility',
  },
] as const;

export default function LoginPage() {
  const { user, signIn, sendPasswordReset } = useAuth();
  const theme = useUiStore((state) => state.theme);
  const toggleTheme = useUiStore((state) => state.toggleTheme);
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/';

  const [mode, setMode] = useState<'signin' | 'register' | 'forgot'>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);
  const [demoRequested, setDemoRequested] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [demoSubmitting, setDemoSubmitting] = useState(false);
  const [campusImgFailed, setCampusImgFailed] = useState(false);

  const signInForm = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const demoForm = useForm<DemoRequestValues>({
    resolver: zodResolver(demoRequestSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      schoolName: '',
      role: '',
      password: '',
      confirmPassword: '',
    },
  });

  const demoPasswordValue = demoForm.watch('password') || '';
  const passwordStrength = getPasswordStrength(demoPasswordValue);

  const switchMode = (next: 'signin' | 'register' | 'forgot') => {
    if (next === 'forgot') {
      const currentEmail = signInForm.getValues('email').trim();
      if (currentEmail) {
        forgotForm.setValue('email', currentEmail);
      }
      setResetSentTo(null);
    }
    setMode(next);
    setServerError(null);
  };

  const handleLogin = async (values: SignInValues) => {
    setServerError(null);
    try {
      await signIn(values.email, values.password);
      toast.success('Signed in successfully');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in');
    }
  };

  const handleDemoLogin = async () => {
    setServerError(null);
    setDemoSubmitting(true);
    try {
      await signIn('admin@darasa360.edu', 'demo1234');
      toast.success('Signed in to demo workspace');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setDemoSubmitting(false);
    }
  };

  const handleForgotPassword = async (values: ForgotValues) => {
    setServerError(null);
    try {
      await sendPasswordReset(values.email);
      setResetSentTo(values.email.trim().toLowerCase());
      toast.success('Password reset link sent. Check your email.');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to send password reset email');
    }
  };

  const handleDemoRequest = async (values: DemoRequestValues) => {
    setServerError(null);
    try {
      await new Promise((r) => setTimeout(r, 400));
      const created = createDemoRequest({
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        schoolName: values.schoolName,
        role: values.role,
      });
      toast.success(`Demo request ${created.reference_code} submitted for ${values.email}!`);
      navigate('/demo/status', { state: { ...values, requestId: created.id } });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to submit demo request');
    }
  };

  const formKicker =
    mode === 'forgot'
      ? 'Account recovery'
      : mode === 'register'
        ? 'Live walkthrough'
        : 'Workspace access';

  const formHeading =
    mode === 'signin'
      ? 'Sign in to your school.'
      : mode === 'forgot'
        ? 'Reset password.'
        : 'Book a live demo.';

  const formDescription =
    mode === 'signin'
      ? 'Enter your school credentials to open your workspace.'
      : mode === 'forgot'
        ? 'Enter your email and we will send you a password reset link.'
        : 'See how Darasa360° unifies administration, fee billing, and guardian portals for your school.';

  const floatingFieldClass = 'border-line-strong/80 rounded-lg';

  return (
    <div className="grid min-h-dvh w-full grid-cols-1 lg:grid-cols-2 lg:grid-rows-[1fr_auto] overflow-x-hidden bg-surface text-ink">
      <aside
        aria-label="Darasa360° campus overview"
        className="hidden flex-col justify-between bg-surface p-10 text-ink lg:flex xl:p-14"
      >
        <Link to={user ? '/' : '/login'} className="flex w-fit items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-page text-forest">
            <BookOpen aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <span
            translate="no"
            className="whitespace-nowrap text-base font-semibold tracking-tight text-ink"
          >
            Darasa360°
          </span>
        </Link>

        <div className="my-auto max-w-xl py-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-wide text-forest">
            <span>School administration</span>
            <span aria-hidden="true">·</span>
            <span>Fee billing</span>
            <span aria-hidden="true">·</span>
            <span>Guardian portal</span>
          </div>

          <h1 className="mt-3 max-w-lg font-serif text-[clamp(2.1rem,3vw,3rem)] leading-[1.08] font-normal tracking-tight text-balance text-ink">
            Thoughtful stewardship for every term, campus, and family.
          </h1>

          <p className="mt-3 max-w-md text-pretty text-sm leading-relaxed text-muted-foreground xl:text-base">
            Bring student records, classroom cohorts, fee ledgers, and guardian settlements together in
            one calm workspace.
          </p>

          <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-page">
            {!campusImgFailed ? (
              <img
                src={campusCourtyardImg}
                alt="Sunlit cedar timber and glass school campus courtyard surrounded by trees"
                width={900}
                height={560}
                referrerPolicy="no-referrer"
                fetchPriority="high"
                onError={() => setCampusImgFailed(true)}
                className="h-56 w-full object-cover object-center xl:h-64"
              />
            ) : (
              <div className="flex h-56 w-full flex-col items-center justify-center gap-2 bg-mint-soft/50 text-forest xl:h-64">
                <Building2 aria-hidden="true" className="h-8 w-8" />
                <span className="text-xs font-medium">Cedar Grove Learning Commons</span>
              </div>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-3 gap-5 border-t border-line pt-6">
          {PILLARS.map((pillar) => (
            <div key={pillar.index} className="min-w-0">
              <dt className="flex items-baseline gap-2 text-xs font-semibold text-ink">
                <span className="font-mono text-[11px] font-medium text-forest tabular-nums">
                  {pillar.index}
                </span>
                <span className="truncate">{pillar.title}</span>
              </dt>
              <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {pillar.detail}
              </dd>
            </div>
          ))}
        </dl>
      </aside>

      <div className="flex min-h-full flex-col justify-between bg-surface px-6 py-6 sm:px-10 lg:px-12 xl:px-16">
        <header className="flex items-center justify-between gap-4">
          <Link to={user ? '/' : '/login'} className="flex items-center gap-2.5 lg:invisible">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-page text-forest">
              <BookOpen aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span
              translate="no"
              className="whitespace-nowrap text-sm font-semibold tracking-tight text-ink"
            >
              Darasa360°
            </span>
          </Link>

          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-10 w-10 shrink-0 border-line bg-surface text-muted-foreground hover:text-forest"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? (
              <Sun aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Moon aria-hidden="true" className="h-4 w-4" />
            )}
          </Button>
        </header>

        <main className="mx-auto my-auto w-full max-w-[440px] py-6">
          <section
            aria-label={formHeading}
            className="rounded-2xl border border-line-strong/80 bg-surface p-6 sm:p-8"
          >
            <div className="mb-6 border-b border-line-soft pb-5">
              <p className="text-xs font-medium tracking-wide text-forest">{formKicker}</p>
              <h2 className="mt-1.5 font-serif text-[1.9rem] leading-[1.15] font-normal tracking-tight text-balance text-ink">
                {formHeading}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {formDescription}
              </p>
            </div>

            {mode === 'signin' ? (
              <Form {...signInForm}>
                <form
                  onSubmit={signInForm.handleSubmit(handleLogin)}
                  className="space-y-4"
                  noValidate
                >
                  <FormField
                    control={signInForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <FloatingInput
                            type="email"
                            inputMode="email"
                            autoCapitalize="none"
                            spellCheck={false}
                            label="Email address"
                            autoComplete="email"
                            startIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
                            className={floatingFieldClass}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={signInForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <FloatingInput
                            type={showPassword ? 'text' : 'password'}
                            label="Password"
                            autoComplete="current-password"
                            startIcon={<KeyRound aria-hidden="true" className="h-4 w-4" />}
                            className={floatingFieldClass}
                            endAdornment={
                              <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                              >
                                {showPassword ? (
                                  <EyeOff aria-hidden="true" className="h-4 w-4" />
                                ) : (
                                  <Eye aria-hidden="true" className="h-4 w-4" />
                                )}
                              </button>
                            }
                            {...field}
                            onCopy={(e) => e.preventDefault()}
                            onPaste={(e) => e.preventDefault()}
                            onCut={(e) => e.preventDefault()}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="rounded-sm text-xs font-medium text-accent transition-colors hover:text-accent-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                    >
                      Forgot password?
                    </button>
                  </div>

                  {serverError ? (
                    <p
                      role="alert"
                      aria-live="polite"
                      className="rounded-lg border border-error-border bg-error-soft px-3.5 py-2.5 text-sm text-error"
                    >
                      {serverError}
                    </p>
                  ) : null}

                  <AuthActionButton
                    type="submit"
                    variant="auth"
                    loading={signInForm.formState.isSubmitting}
                    loadingLabel="Signing you in…"
                    disabled={demoSubmitting}
                    trailingIcon={<ArrowRight aria-hidden="true" className="ml-1.5 h-4 w-4" />}
                  >
                    Continue
                  </AuthActionButton>

                  <p className="border-t border-line-soft pt-4 text-center text-xs text-muted-foreground">
                    Want to see it in action?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setDemoRequested(false);
                        switchMode('register');
                      }}
                      className="rounded-sm font-medium text-accent transition-colors hover:text-accent-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                    >
                      Book a live demo
                    </button>
                  </p>

                  {isSupabaseMock ? (
                    <AuthActionButton
                      type="button"
                      variant="outline"
                      onClick={handleDemoLogin}
                      loading={demoSubmitting}
                      loadingLabel="Opening demo workspace…"
                      disabled={signInForm.formState.isSubmitting}
                    >
                      Explore demo workspace
                    </AuthActionButton>
                  ) : null}
                </form>
              </Form>
            ) : mode === 'forgot' ? (
              resetSentTo ? (
                <div className="space-y-4">
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-lg border border-mint-strong/50 bg-mint-soft px-4 py-3.5 text-sm leading-relaxed text-forest"
                  >
                    We sent a password reset link to <span className="font-semibold">{resetSentTo}</span>.
                    Open the link in your email to set a new password.
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => switchMode('signin')}
                    className="h-11 w-full rounded-lg border-line"
                  >
                    Back to sign in
                  </Button>
                </div>
              ) : (
                <Form {...forgotForm}>
                  <form
                    onSubmit={forgotForm.handleSubmit(handleForgotPassword)}
                    className="space-y-4"
                    noValidate
                  >
                    <FormField
                      control={forgotForm.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <FloatingInput
                              type="email"
                              inputMode="email"
                              autoCapitalize="none"
                              spellCheck={false}
                              label="Email address"
                              autoComplete="email"
                              startIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
                              className={floatingFieldClass}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    {serverError ? (
                      <p
                        role="alert"
                        aria-live="polite"
                        className="rounded-lg border border-error-border bg-error-soft px-3.5 py-2.5 text-sm text-error"
                      >
                        {serverError}
                      </p>
                    ) : null}
                    <AuthActionButton
                      type="submit"
                      variant="auth"
                      loading={forgotForm.formState.isSubmitting}
                      loadingLabel="Sending reset link…"
                      trailingIcon={<ArrowRight aria-hidden="true" className="ml-1.5 h-4 w-4" />}
                    >
                      Send reset link
                    </AuthActionButton>
                    <div className="border-t border-line-soft pt-4 text-center">
                      <button
                        type="button"
                        onClick={() => switchMode('signin')}
                        className="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-accent transition-colors hover:text-accent-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                      >
                        <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                        Back to sign in
                      </button>
                    </div>
                  </form>
                </Form>
              )
            ) : (
              demoRequested ? (
                <div className="space-y-4">
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-lg border border-mint-strong/50 bg-mint-soft px-4 py-4 text-sm leading-relaxed text-forest"
                  >
                    <p className="font-semibold text-base mb-1">Demo requested successfully!</p>
                    Thank you for your interest in Darasa360°. Our education specialist team will reach out within 24 hours to schedule your personalized walkthrough.
                  </div>
                  <div className="space-y-3">
                    <Button
                      type="button"
                      asChild
                      className="h-11 w-full bg-forest text-on-forest hover:bg-forest-dark rounded-lg"
                    >
                      <Link
                        to="/demo/status"
                        state={{
                          email: demoForm.getValues('email'),
                          schoolName: demoForm.getValues('schoolName'),
                          firstName: demoForm.getValues('firstName'),
                          lastName: demoForm.getValues('lastName'),
                        }}
                      >
                        View Request Status & System Features
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setDemoRequested(false);
                        switchMode('signin');
                      }}
                      className="h-11 w-full rounded-lg border-line"
                    >
                      Back to sign in
                    </Button>
                  </div>
                </div>
              ) : (
                <Form {...demoForm}>
                  <form
                    onSubmit={demoForm.handleSubmit(handleDemoRequest)}
                    className="space-y-3"
                    noValidate
                  >
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <FormField
                        control={demoForm.control}
                        name="firstName"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <FloatingInput
                                label="First name"
                                autoComplete="given-name"
                                className={floatingFieldClass}
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={demoForm.control}
                        name="lastName"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <FloatingInput
                                label="Last name"
                                autoComplete="family-name"
                                className={floatingFieldClass}
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <FormField
                      control={demoForm.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <FloatingInput
                              type="email"
                              inputMode="email"
                              autoCapitalize="none"
                              spellCheck={false}
                              label="Work email address"
                              autoComplete="email"
                              startIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
                              className={floatingFieldClass}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={demoForm.control}
                      name="schoolName"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <FloatingInput
                              label="School / Institution name"
                              autoComplete="organization"
                              startIcon={<Building2 aria-hidden="true" className="h-4 w-4" />}
                              className={floatingFieldClass}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={demoForm.control}
                      name="role"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <FloatingInput
                              label="Role / Title (e.g., Principal, Bursar)"
                              autoComplete="organization-title"
                              className={floatingFieldClass}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={demoForm.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <FloatingInput
                              type={showRegPassword ? 'text' : 'password'}
                              label="Password"
                              autoComplete="new-password"
                              startIcon={<KeyRound aria-hidden="true" className="h-4 w-4" />}
                              className={floatingFieldClass}
                              endAdornment={
                                <button
                                  type="button"
                                  onClick={() => setShowRegPassword((prev) => !prev)}
                                  aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                                >
                                  {showRegPassword ? (
                                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                                  ) : (
                                    <Eye aria-hidden="true" className="h-4 w-4" />
                                  )}
                                </button>
                              }
                              {...field}
                              onCopy={(e) => e.preventDefault()}
                              onPaste={(e) => e.preventDefault()}
                              onCut={(e) => e.preventDefault()}
                            />
                          </FormControl>
                          {demoPasswordValue ? (
                            <div className="space-y-1 pt-1.5">
                              <div className="flex gap-1 h-1.5 w-full overflow-hidden rounded-full bg-line-soft">
                                {[1, 2, 3, 4].map((level) => (
                                  <div
                                    key={level}
                                    className={`h-full flex-1 transition-all duration-300 ${
                                      passwordStrength.score >= level ? passwordStrength.color : 'bg-transparent'
                                    }`}
                                  />
                                ))}
                              </div>
                              <div className="flex justify-between text-[11px] text-muted-foreground">
                                <span>Strength: <strong className="font-medium text-ink">{passwordStrength.label}</strong></span>
                                <span>8+ chars with uppercase & number</span>
                              </div>
                            </div>
                          ) : null}
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={demoForm.control}
                      name="confirmPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <FloatingInput
                              type={showRegConfirm ? 'text' : 'password'}
                              label="Confirm password"
                              autoComplete="new-password"
                              startIcon={<KeyRound aria-hidden="true" className="h-4 w-4" />}
                              className={floatingFieldClass}
                              endAdornment={
                                <button
                                  type="button"
                                  onClick={() => setShowRegConfirm((prev) => !prev)}
                                  aria-label={
                                    showRegConfirm ? 'Hide confirm password' : 'Show confirm password'
                                  }
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                                >
                                  {showRegConfirm ? (
                                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                                  ) : (
                                    <Eye aria-hidden="true" className="h-4 w-4" />
                                  )}
                                </button>
                              }
                              {...field}
                              onCopy={(e) => e.preventDefault()}
                              onPaste={(e) => e.preventDefault()}
                              onCut={(e) => e.preventDefault()}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {serverError ? (
                      <p
                        role="alert"
                        aria-live="polite"
                        className="rounded-lg border border-error-border bg-error-soft px-3.5 py-2.5 text-sm text-error"
                      >
                        {serverError}
                      </p>
                    ) : null}

                    <div className="pt-1">
                      <AuthActionButton
                        type="submit"
                        variant="auth"
                        loading={demoForm.formState.isSubmitting}
                        loadingLabel="Submitting request…"
                        trailingIcon={<ArrowRight aria-hidden="true" className="ml-1.5 h-4 w-4" />}
                      >
                        Request live demo
                      </AuthActionButton>
                    </div>

                    <p className="border-t border-line-soft pt-4 text-center text-xs text-muted-foreground">
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('signin')}
                        className="rounded-sm font-medium text-accent transition-colors hover:text-accent-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                      >
                        Sign in
                      </button>
                    </p>
                  </form>
                </Form>
              )
            )}
          </section>
        </main>

      </div>

      <footer className="lg:col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft bg-surface px-6 py-4 sm:px-10 lg:px-12 xl:px-16 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-forest" />
          Role-scoped school access
        </span>
        <span className="tabular-nums">
          © {new Date().getFullYear()} <span translate="no">Darasa360°</span>
        </span>
      </footer>
    </div>
  );
}
