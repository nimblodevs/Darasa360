import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ArrowLeft, ArrowRight, BookOpen, Eye, EyeOff, KeyRound, Loader2, Moon, Sun } from 'lucide-react';
import { toast } from 'sonner';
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
import { useUiStore } from '@/stores/useUiStore';

const resetPasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters long.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordPage() {
  const { user, session, loading, updatePassword } = useAuth();
  const theme = useUiStore((state) => state.theme);
  const toggleTheme = useUiStore((state) => state.toggleTheme);
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const handleReset = async (values: ResetPasswordValues) => {
    setServerError(null);
    try {
      await updatePassword(values.password);
      toast.success('Password updated successfully.');
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to update password.');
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

      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-6 pt-6 md:px-10 md:pt-8">
        <Link to={user ? '/' : '/login'} className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-soft bg-surface text-forest shadow-xs">
            <BookOpen className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-ink">Darasa360°</p>
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              School Management
            </p>
          </div>
        </Link>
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

      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 items-center justify-center px-6 py-10">
        <div className="w-full rounded-3xl border border-line bg-surface/95 p-7 shadow-sm backdrop-blur-xs md:p-9">
          <div className="mb-6 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">
              Account recovery
            </p>
            <h1 className="mt-2 font-serif text-3xl font-normal tracking-tight text-ink">
              Set new password.
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Choose a strong password of at least 8 characters.
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-forest" />
              Verifying recovery link…
            </div>
          ) : !session ? (
            <div className="space-y-4 text-center">
              <p className="rounded-xl border border-error-border bg-error-soft px-4 py-3 text-sm text-error">
                This recovery link is invalid or has expired. Request a new password reset link
                from the sign-in page.
              </p>
              <Button asChild variant="outline" className="h-11 w-full rounded-xl">
                <Link to="/login">
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Back to sign in
                </Link>
              </Button>
            </div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleReset)} className="space-y-4" noValidate>
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <FloatingInput
                          type={showPassword ? 'text' : 'password'}
                          label="New password"
                          autoComplete="new-password"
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

                <FormField
                  control={form.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <FloatingInput
                          type={showPassword ? 'text' : 'password'}
                          label="Confirm new password"
                          autoComplete="new-password"
                          startIcon={<KeyRound className="h-4 w-4" />}
                          onPaste={(event) => event.preventDefault()}
                          onDrop={(event) => event.preventDefault()}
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

                <Button
                  type="submit"
                  variant="auth"
                  className="h-11 w-full rounded-md text-sm font-medium"
                  disabled={form.formState.isSubmitting}
                >
                  {form.formState.isSubmitting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  Update password
                  {!form.formState.isSubmitting ? (
                    <ArrowRight className="ml-1.5 h-4 w-4" />
                  ) : null}
                </Button>
              </form>
            </Form>
          )}
        </div>
      </main>

      <footer className="relative z-10 py-6 text-center text-xs text-muted-foreground">
        Copyright © {new Date().getFullYear()} Darasa360°. All rights reserved.
      </footer>
    </div>
  );
}
