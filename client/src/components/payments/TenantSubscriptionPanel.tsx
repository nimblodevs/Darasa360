import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CreditCard, ExternalLink, Info, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StripeCheckoutDialog } from '@/components/payments/StripeCheckoutDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { createStripePortalSession, fetchTenantSubscription } from '@/lib/api';
import { formatCurrency, formatDate, SUBSCRIPTION_TIER_LABEL } from '@/lib/format';
import type { BillingInterval, SubscriptionTier } from '@/types/types';

interface TierOption {
  tier: SubscriptionTier;
  summary: string;
  monthlyUsd: number;
  annualUsd: number;
  features: string[];
}

const PLAN_OPTIONS: TierOption[] = [
  {
    tier: 'CAMPUS_CORE',
    summary: 'Single-campus operations, fee invoicing, wallets, and Link payments.',
    monthlyUsd: 149,
    annualUsd: 1490,
    features: [
      'Up to 800 active students',
      'Embedded Stripe & Link tuition checkout',
      'Double-entry general ledger & audit trail',
    ],
  },
  {
    tier: 'MULTI_BRANCH_GROWTH',
    summary: 'Multi-campus schools with boarding, library fines, and automated Connect payouts.',
    monthlyUsd: 349,
    annualUsd: 3490,
    features: [
      'Unlimited branches & cost centres',
      'Guardian prepaid wallets & trip billing',
      'Automated Connect payout reporting',
    ],
  },
  {
    tier: 'INSTITUTIONAL_ENTERPRISE',
    summary: 'School groups and trusts needing dedicated SLA and consolidated controls.',
    monthlyUsd: 799,
    annualUsd: 7990,
    features: [
      'Custom platform fee schedules',
      'Multi-entity consolidation & priority support',
      'Dedicated onboarding specialist',
    ],
  },
];

export function TenantSubscriptionPanel({
  tenantId,
  email,
}: {
  tenantId: string;
  email?: string;
}) {
  const queryClient = useQueryClient();
  const [interval, setInterval] = useState<BillingInterval>('month');
  const [checkoutTier, setCheckoutTier] = useState<SubscriptionTier | null>(null);

  const subQuery = useQuery({
    queryKey: ['tenant-subscription', tenantId],
    queryFn: () => fetchTenantSubscription(tenantId),
    enabled: Boolean(tenantId),
  });

  const portalMutation = useMutation({
    mutationFn: () =>
      createStripePortalSession(
        tenantId,
        typeof window !== 'undefined' ? `${window.location.origin}/organization` : undefined
      ),
    onSuccess: (res) => {
      if (res.mockMode) {
        toast.success('Stripe Customer Portal session prepared for this workspace.');
        return;
      }
      if (res.url) {
        window.location.assign(res.url);
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Unable to open Billing Portal.');
    },
  });

  const subscription = subQuery.data;

  return (
    <div className="space-y-6">
      <Card className="paper-surface">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-lg">Darasa360° SaaS Plan</CardTitle>
              <StatusBadge
                label={subscription ? subscription.status : 'TRIALING'}
                tone={
                  subscription?.status === 'ACTIVE'
                    ? 'positive'
                    : subscription?.status === 'PAST_DUE' || subscription?.status === 'UNPAID'
                      ? 'critical'
                      : 'caution'
                }
              />
            </div>
            <CardDescription className="mt-1">
              {subscription
                ? `${SUBSCRIPTION_TIER_LABEL[subscription.tier]} · Billed ${
                    subscription.billing_interval === 'year' ? 'annually' : 'monthly'
                  }${
                    subscription.current_period_end
                      ? ` · Renews ${formatDate(subscription.current_period_end)}`
                      : ''
                  }`
                : 'Select a subscription plan to activate uninterrupted institutional billing.'}
            </CardDescription>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => portalMutation.mutate()}
            disabled={portalMutation.isPending}
          >
            <ExternalLink className="h-4 w-4" />
            {portalMutation.isPending ? 'Opening portal…' : 'Manage billing'}
          </Button>
        </CardHeader>
      </Card>

      <div className="flex items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setInterval('month')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              interval === 'month'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setInterval('year')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              interval === 'year'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Annual (2 months free)
          </button>
        </div>

        <p className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
          <Info className="h-3.5 w-3.5" />
          Tax calculation activates once tax registrations are added in Stripe Tax.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {PLAN_OPTIONS.map((plan) => {
          const isCurrent =
            subscription?.tier === plan.tier &&
            subscription?.billing_interval === interval &&
            subscription?.status === 'ACTIVE';
          const price = interval === 'year' ? plan.annualUsd : plan.monthlyUsd;

          return (
            <Card
              key={plan.tier}
              className={`flex flex-col justify-between ${
                isCurrent ? 'border-primary/60 bg-primary/[0.02]' : ''
              }`}
            >
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">{SUBSCRIPTION_TIER_LABEL[plan.tier]}</CardTitle>
                  {isCurrent ? <StatusBadge label="Current" tone="positive" /> : null}
                </div>
                <CardDescription className="min-h-[2.5rem]">{plan.summary}</CardDescription>
                <p className="tabular pt-2 text-2xl font-semibold text-foreground">
                  {formatCurrency(price, 'USD')}
                  <span className="text-xs font-normal text-muted-foreground">
                    /{interval === 'year' ? 'year' : 'month'}
                  </span>
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-xs text-muted-foreground">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <Button
                  type="button"
                  variant={isCurrent ? 'outline' : 'default'}
                  className="w-full"
                  disabled={isCurrent}
                  onClick={() => setCheckoutTier(plan.tier)}
                >
                  {isCurrent ? (
                    <>
                      <Sparkles className="h-4 w-4" /> Active plan
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-4 w-4" />
                      {subscription?.stripe_subscription_id ? 'Switch to plan' : 'Subscribe with Link'}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {checkoutTier ? (
        <StripeCheckoutDialog
          open={Boolean(checkoutTier)}
          onOpenChange={(open) => (!open ? setCheckoutTier(null) : undefined)}
          tenantId={tenantId}
          purpose="TENANT_SUBSCRIPTION"
          tier={checkoutTier}
          billingInterval={interval}
          email={email}
          title={`Subscribe · ${SUBSCRIPTION_TIER_LABEL[checkoutTier]}`}
          description={`Recurring ${interval === 'year' ? 'annual' : 'monthly'} institutional plan billed via Stripe & Link.`}
          onSuccess={() => {
            void queryClient.invalidateQueries({ queryKey: ['tenant-subscription', tenantId] });
            void queryClient.invalidateQueries({ queryKey: ['stripe-payment-orders', tenantId] });
          }}
        />
      ) : null}
    </div>
  );
}
