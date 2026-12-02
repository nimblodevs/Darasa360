import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { toast } from 'sonner';
import { AuthActionButton } from '@/components/common/AuthActionButton';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/components/ui/form';
import { FloatingInput } from '@/components/ui/floating-input';
import { useAuth } from '@/contexts/AuthContext';
import { isSupabaseMock } from '@/lib/supabase';
import { useUiStore } from '@/stores/useUiStore';

const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

const registerSchema = z
  .object({
    firstName: z.string().trim().min(1, 'First name is required.'),
    lastName: z.string().trim().min(1, 'Last name is required.'),
    email: z.string().trim().email('Enter a valid email address.'),
    password: z.string().min(8, 'Password must be at least 8 characters long.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    agreed: z.boolean().refine((value) => value === true, {
      message: 'Please accept the User Agreement and Privacy Policy to continue.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type SignInValues = z.infer<typeof signInSchema>;
type ForgotValues = z.infer<typeof forgotSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

const HIGHLIGHTS = [
  'One organized home for your school',
  'A clear view of your school information',
  'A workspace that grows with your community',
];

export default function LoginPage() {
  const { signIn, signUp, sendPasswordReset } = useAuth();
  const theme = useUiStore((state) => state.theme);
  const toggleTheme = useUiStore((state) => state.toggleTheme);
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/';

  const [mode, setMode] = useState<'signin' | 'register' | 'forgot'>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [demoSubmitting, setDemoSubmitting] = useState(false);

  const signInForm = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      confirmPassword: '',
      agreed: false,
    },
  });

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

  const handleRegister = async (values: RegisterValues) => {
    setServerError(null);
    try {
      const { requiresEmailConfirmation } = await signUp({
        email: values.email,
        password: values.password,
        firstName: values.firstName,
        lastName: values.lastName,
      });
      if (requiresEmailConfirmation) {
        toast.success('Account created. Check your email to confirm before signing in.');
        return;
      }
      toast.success('Account created. You are now signed in.');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to create account');
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden bg-page text-ink">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 22% 35%, var(--landing-glow-secondary), transparent 48%), radial-gradient(circle at 75% 70%, var(--landing-glow-primary), transparent 45%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-[36%] h-64 w-64 rounded-full border border-line-soft/80"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-6 pt-6 md:px-10 md:pt-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-soft bg-surface text-forest shadow-xs">
            <BookOpen className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-ink">Darasa360°</p>
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              School Management
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 text-muted-foreground hover:text-forest"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-12 px-6 py-10 md:px-10 lg:grid-cols-2 lg:gap-16">
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-line-soft bg-surface px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink shadow-xs">
            <Sparkles className="h-3.5 w-3.5 text-forest" />
            Your school, in sync
          </div>

          <h1 className="max-w-lg text-balance text-4xl font-semibold leading-[1.1] tracking-tight text-accent sm:text-5xl">
            A clearer way to
            <br />
            manage school life.
          </h1>

          <p className="max-w-md text-pretty text-sm leading-relaxed text-muted-foreground md:text-base">
            Bring your school&apos;s people, places, and daily work together in one thoughtful
            workspace.
          </p>

          <ul className="space-y-3 pt-2">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-center gap-3 text-sm text-ink/90">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-forest">
                  <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mx-auto w-full max-w-[420px]">
          <div className="rounded-3xl border border-line bg-surface/95 p-7 shadow-sm backdrop-blur-xs md:p-9">
            <div className="mb-6 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">
                {mode === 'forgot' ? 'Account recovery' : 'School operations, in one place'}
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-ink">
                {mode === 'signin'
                  ? 'Welcome back.'
                  : mode === 'forgot'
                    ? 'Reset password.'
                    : 'Create account.'}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {mode === 'signin'
                  ? 'Sign in to continue to your school workspace.'
                  : mode === 'forgot'
                    ? 'Enter your email and we will send you a password reset link.'
                    : 'Register your staff account to request workspace access.'}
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
                            label="Email address"
                            autoComplete="email"
                            startIcon={<Mail className="h-4 w-4" />}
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
                            startIcon={<KeyRound className="h-4 w-4" />}
                            endAdornment={
                              <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="rounded-md p-1 text-muted-foreground transition-colors hover:text-ink"
                              >
                                {showPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            }
                            {...field}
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
                      className="text-xs font-medium text-accent transition-colors hover:text-accent-dark"
                    >
                      Forgot password?
                    </button>
                  </div>

                  {serverError ? (
                    <p
                      role="alert"
                      className="rounded-md border border-error-border bg-error-soft px-3.5 py-2.5 text-sm text-error"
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
                    trailingIcon={<ArrowRight className="ml-1.5 h-4 w-4" />}
                  >
                    Continue
                  </AuthActionButton>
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
                <div className="space-y-4 text-center">
                  <div className="rounded-md border border-mint-strong/50 bg-mint-soft px-4 py-3 text-sm text-forest">
                    We sent a password reset link to <span className="font-semibold">{resetSentTo}</span>.
                    Open the link in your email to set a new password.
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => switchMode('signin')}
                    className="h-11 w-full rounded-md"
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
                              label="Email address"
                              autoComplete="email"
                              startIcon={<Mail className="h-4 w-4" />}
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
                        className="rounded-md border border-error-border bg-error-soft px-3.5 py-2.5 text-sm text-error"
                      >
                        {serverError}
                      </p>
                    ) : null}
                    <AuthActionButton
                      type="submit"
                      variant="auth"
                      loading={forgotForm.formState.isSubmitting}
                      loadingLabel="Sending reset link…"
                      trailingIcon={<ArrowRight className="ml-1.5 h-4 w-4" />}
                    >
                      Send reset link
                    </AuthActionButton>
                  </form>
                </Form>
              )
            ) : (
              <Form {...registerForm}>
                <form
                  onSubmit={registerForm.handleSubmit(handleRegister)}
                  className="space-y-3.5"
                  noValidate
                >
                  <div className="grid grid-cols-2 gap-3">
                    <FormField
                      control={registerForm.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <FloatingInput label="First name" className="h-11" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={registerForm.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <FloatingInput label="Last name" className="h-11" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={registerForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <FloatingInput
                            type="email"
                            label="Email address"
                            autoComplete="email"
                            startIcon={<Mail className="h-4 w-4" />}
                            className="h-11"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={registerForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <FloatingInput
                            type={showRegPassword ? 'text' : 'password'}
                            label="Password"
                            autoComplete="new-password"
                            startIcon={<KeyRound className="h-4 w-4" />}
                            endAdornment={
                              <button
                                type="button"
                                onClick={() => setShowRegPassword((prev) => !prev)}
                                aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                                className="rounded-md p-1 text-muted-foreground transition-colors hover:text-ink"
                              >
                                {showRegPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            }
                            className="h-11"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={registerForm.control}
                    name="confirmPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <FloatingInput
                            type={showRegConfirm ? 'text' : 'password'}
                            label="Confirm password"
                            autoComplete="new-password"
                            startIcon={<KeyRound className="h-4 w-4" />}
                            endAdornment={
                              <button
                                type="button"
                                onClick={() => setShowRegConfirm((prev) => !prev)}
                                aria-label={
                                  showRegConfirm ? 'Hide confirm password' : 'Show confirm password'
                                }
                                className="rounded-md p-1 text-muted-foreground transition-colors hover:text-ink"
                              >
                                {showRegConfirm ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            }
                            className="h-11"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={registerForm.control}
                    name="agreed"
                    render={({ field }) => (
                      <FormItem>
                        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-md border border-line bg-soft/60 px-3 py-2">
                          <FormControl>
                            <Checkbox
                              checked={field.value}
                              onCheckedChange={(value) => field.onChange(value === true)}
                              className="mt-0.5"
                            />
                          </FormControl>
                          <span className="text-pretty text-xs leading-relaxed text-muted-foreground">
                            I agree to the User Agreement and Privacy Policy. Account data is
                            processed for school administration purposes only.
                          </span>
                        </label>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {serverError ? (
                    <p
                      role="alert"
                      className="rounded-md border border-error-border bg-error-soft px-3.5 py-2.5 text-sm text-error"
                    >
                      {serverError}
                    </p>
                  ) : null}
                  <AuthActionButton
                    type="submit"
                    variant="auth"
                    loading={registerForm.formState.isSubmitting}
                    loadingLabel="Creating your account…"
                  >
                    Create account
                  </AuthActionButton>
                </form>
              </Form>
            )}
          </div>

          <p className="mt-5 text-center text-xs text-muted-foreground">
            {mode === 'signin' ? (
              <>
                New to Darasa360°?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-medium text-accent transition-colors hover:text-accent-dark"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="font-medium text-accent transition-colors hover:text-accent-dark"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 px-6 pb-6 text-xs text-muted-foreground sm:flex-row md:px-10">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-forest" />
          A thoughtful foundation for your school
        </span>
        <span>Copyright © {new Date().getFullYear()} Darasa360°. All rights reserved.</span>
      </footer>
    </div>
  );
}
