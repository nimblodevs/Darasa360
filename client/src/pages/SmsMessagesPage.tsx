import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MessageSquare, Send, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchSmsCreditSummary, topUpSmsCreditsWithMpesa } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { SmsCreditBalanceSummary, SmsCreditTopupResponse } from '@/types/types';

const PACKAGE_OPTIONS = [50, 100, 250, 500, 1000, 2000] as const;

function formatMovementTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export default function SmsMessagesPage() {
  const { tenant, can, isAdmin, isPlatformAdmin } = useWorkspace();

  const hasAccess =
    isPlatformAdmin ||
    isAdmin ||
    can('communications') ||
    can('organization') ||
    can('students') ||
    can('invoices') ||
    can('finance');

  const canTopUp =
    isPlatformAdmin ||
    isAdmin ||
    can('communications') ||
    can('organization') ||
    can('finance');

  const [loading, setLoading] = useState(hasAccess);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SmsCreditBalanceSummary | null>(null);

  const [selectedPackage, setSelectedPackage] = useState<number>(50);
  const [customMessages, setCustomMessages] = useState<string>('');
  const [mpesaPhone, setMpesaPhone] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [lastTopup, setLastTopup] = useState<SmsCreditTopupResponse | null>(null);

  const buySectionRef = useRef<HTMLDivElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);

  const tenantId = tenant?.id ?? null;

  const loadSummary = useCallback(async () => {
    if (!tenantId || !hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSmsCreditSummary(tenantId);
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load SMS credit balance.');
    } finally {
      setLoading(false);
    }
  }, [tenantId, hasAccess]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const parsedCustom = customMessages.trim() === '' ? null : Number(customMessages.trim());
  const effectiveMessages = useMemo(() => {
    if (parsedCustom !== null && Number.isFinite(parsedCustom)) {
      return Math.round(parsedCustom);
    }
    return selectedPackage;
  }, [parsedCustom, selectedPackage]);

  const pricePerSms = summary?.pricePerSmsKes ?? 1;
  const totalAmountKes = effectiveMessages > 0 ? effectiveMessages * pricePerSms : 0;

  const handleFocusTopUp = () => {
    buySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    phoneInputRef.current?.focus();
  };

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) return;
    setFormError(null);

    if (
      !Number.isInteger(effectiveMessages) ||
      effectiveMessages < 10 ||
      effectiveMessages > 10000
    ) {
      setFormError('Enter between 10 and 10,000 messages to buy.');
      return;
    }

    const cleanedPhone = mpesaPhone.trim().replace(/[\s\-()]/g, '');
    if (!/^(\+?254|0)[17]\d{8}$/.test(cleanedPhone)) {
      setFormError('Enter a valid Kenyan M-Pesa phone number (e.g. 254712345678 or 0712345678).');
      return;
    }

    setPurchasing(true);
    try {
      const res = await topUpSmsCreditsWithMpesa({
        tenantId,
        messagesCount: effectiveMessages,
        phoneNumber: cleanedPhone,
      });
      setSummary(res.summary);
      setLastTopup(res);
      setCustomMessages('');
      toast.success(
        `Added ${res.messagesAdded.toLocaleString()} SMS credits via M-Pesa (${res.reference}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'M-Pesa top-up request failed.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setPurchasing(false);
    }
  };

  if (!hasAccess) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">SMS messages</h1>
        <Alert variant="destructive">
          <AlertDescription>
            You do not have Communications, Students, Invoices, or Finance permission to view SMS
            credits.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">SMS messages</h1>
        <EmptyState
          title="No active school selected"
          description="Select a school workspace before viewing or topping up SMS messages."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">SMS messages</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your monthly messages and top-ups. Paying plans include free messages every month; buy
            more whenever you run low.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild className="shrink-0 self-start">
          <Link to="/communications/sms">
            <Send className="mr-1.5 h-3.5 w-3.5" />
            Send Bulk SMS
          </Link>
        </Button>
      </div>

      {loading ? (
        <LoadingBlock label="Loading SMS message credits…" />
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm font-medium text-destructive">
              Could not load SMS message balance
            </p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void loadSummary()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : summary ? (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left Card: Messages Balance */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4.5 w-4.5 text-primary" aria-hidden="true" />
                    <CardTitle className="text-base font-semibold">Messages</CardTitle>
                  </div>
                  {canTopUp ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleFocusTopUp}
                      className="rounded-lg bg-forest px-3.5 text-xs font-semibold text-on-forest hover:bg-forest-dark"
                    >
                      Top up
                    </Button>
                  ) : null}
                </div>
                <CardDescription className="pt-1 text-sm leading-relaxed">
                  One message is one SMS. Included messages reset each month; bought messages roll
                  over.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5">
                <div>
                  <p className="font-sans text-4xl font-bold tracking-tight tabular-nums text-foreground">
                    {summary.totalAvailable.toLocaleString()}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">messages available</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border bg-page/60 px-4 py-3">
                    <p className="text-xs text-muted-foreground">Free this month</p>
                    <p className="mt-1 font-semibold tabular-nums text-foreground">
                      {summary.freeRemaining} of {summary.freeTotal}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-page/60 px-4 py-3">
                    <p className="text-xs text-muted-foreground">Bought</p>
                    <p className="mt-1 font-semibold tabular-nums text-foreground">
                      {summary.boughtRemaining.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-dashed border-border bg-page/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
                  {summary.hasActivePlan && summary.freeTotal > 0 ? (
                    <>
                      Monthly allowance active on your school plan. Additional purchased messages
                      never expire and roll over every month.
                    </>
                  ) : (
                    <>
                      Your free monthly messages come with an active plan. Buy messages below to
                      send now, or upgrade to get the monthly allowance.
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Right Card: Buy messages with M-Pesa */}
            <Card ref={buySectionRef}>
              <CardHeader className="pb-4">
                <CardTitle className="text-base font-semibold">Buy messages</CardTitle>
                <CardDescription>
                  Pick how many messages you need and pay with M-Pesa.
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={(e) => void handlePurchase(e)} className="space-y-4" noValidate>
                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-foreground">Packages</Label>
                    <div className="grid grid-cols-3 gap-2.5">
                      {PACKAGE_OPTIONS.map((pkg) => {
                        const isSelected = customMessages.trim() === '' && selectedPackage === pkg;
                        return (
                          <button
                            key={pkg}
                            type="button"
                            disabled={!canTopUp || purchasing}
                            onClick={() => {
                              setSelectedPackage(pkg);
                              setCustomMessages('');
                              setFormError(null);
                            }}
                            aria-pressed={isSelected}
                            className={cn(
                              'h-10 rounded-lg border px-3 text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest',
                              isSelected
                                ? 'border-forest bg-mint-soft font-semibold text-forest'
                                : 'border-border bg-card text-foreground hover:bg-muted/50'
                            )}
                          >
                            {pkg.toLocaleString()} msg
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="custom-messages-input"
                      className="text-xs font-medium text-foreground"
                    >
                      Custom messages (10–10000)
                    </Label>
                    <Input
                      id="custom-messages-input"
                      type="number"
                      min={10}
                      max={10000}
                      placeholder="e.g. 10"
                      disabled={!canTopUp || purchasing}
                      value={customMessages}
                      onChange={(e) => {
                        setCustomMessages(e.target.value);
                        setFormError(null);
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="mpesa-phone-input"
                      className="text-xs font-medium text-foreground"
                    >
                      M-Pesa phone
                    </Label>
                    <div className="relative">
                      <Smartphone
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      />
                      <Input
                        ref={phoneInputRef}
                        id="mpesa-phone-input"
                        type="tel"
                        placeholder="2547..."
                        disabled={!canTopUp || purchasing}
                        value={mpesaPhone}
                        onChange={(e) => {
                          setMpesaPhone(e.target.value);
                          setFormError(null);
                        }}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
                    <span className="text-muted-foreground">You will get</span>
                    <div className="text-right">
                      <span className="font-semibold tabular-nums text-foreground">
                        {Math.max(0, effectiveMessages).toLocaleString()} messages
                      </span>
                      <span className="ml-2 font-mono tabular-nums text-muted-foreground">
                        · KES {totalAmountKes.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {formError ? (
                    <p
                      role="alert"
                      className="rounded-lg border border-error-border bg-error-soft px-3 py-2 text-xs font-medium text-error"
                    >
                      {formError}
                    </p>
                  ) : null}

                  {lastTopup ? (
                    <div className="flex items-center gap-2 rounded-lg border border-mint-strong bg-mint-soft px-3 py-2 text-xs text-forest">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Topped up +{lastTopup.messagesAdded.toLocaleString()} messages (Ref:{' '}
                        <span className="font-mono font-semibold">{lastTopup.reference}</span>).
                      </span>
                    </div>
                  ) : null}

                  <Button
                    type="submit"
                    disabled={!canTopUp || purchasing}
                    className="h-10 w-full bg-forest text-sm font-semibold text-on-forest hover:bg-forest-dark"
                  >
                    {purchasing ? 'Processing M-Pesa payment…' : 'Pay with M-Pesa'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Bottom Card: Recent movements */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Recent movements</CardTitle>
            </CardHeader>
            <CardContent>
              {summary.movements.length === 0 ? (
                <EmptyState
                  title="No message movements yet"
                  description="Grants, M-Pesa credit top-ups, and Bulk SMS deductions will appear here."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {summary.movements.map((mov) => {
                    const isPositive = mov.delta >= 0;
                    return (
                      <li
                        key={mov.id}
                        className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">{mov.title}</p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {formatMovementTimestamp(mov.created_at)} · {mov.reason}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p
                            className={cn(
                              'font-mono text-sm font-semibold tabular-nums',
                              isPositive ? 'text-forest' : 'text-foreground'
                            )}
                          >
                            {isPositive ? `+${mov.delta.toLocaleString()}` : mov.delta.toLocaleString()}
                          </p>
                          <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                            balance {mov.balance_after.toLocaleString()}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
