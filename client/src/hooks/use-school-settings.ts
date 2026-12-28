import { useOptionalWorkspace } from '@/contexts/WorkspaceContext';

export interface SchoolWalletSettings {
  currency: string;
  locale: string;
  timezone: string;
  lowBalanceThresholdCents: number;
  manualAdjustmentThresholdCents: number;
}

export const DEFAULT_LOW_BALANCE_THRESHOLD_CENTS = 500_000; // KES 5,000.00
export const DEFAULT_MANUAL_ADJUSTMENT_THRESHOLD_CENTS = 1_000_000; // KES 10,000.00
export const DEFAULT_TIMEZONE = 'Africa/Nairobi';

export function useSchoolSettings(): SchoolWalletSettings {
  const workspace = useOptionalWorkspace();
  const tenantSettings = (workspace?.tenant?.settings ?? {}) as Record<string, unknown>;
  const branchCurrency = workspace?.scopedBranches?.[0]?.currency;

  const currency =
    typeof tenantSettings.currency === 'string' && tenantSettings.currency.trim()
      ? tenantSettings.currency.trim()
      : typeof branchCurrency === 'string' && branchCurrency.trim()
        ? branchCurrency.trim()
        : 'KES';

  const locale =
    typeof tenantSettings.locale === 'string' && tenantSettings.locale.trim()
      ? tenantSettings.locale.trim()
      : 'en-KE';

  const timezone =
    typeof tenantSettings.timezone === 'string' && tenantSettings.timezone.trim()
      ? tenantSettings.timezone.trim()
      : DEFAULT_TIMEZONE;

  const lowBalanceThresholdCents =
    typeof tenantSettings.lowBalanceThresholdCents === 'number' &&
    Number.isFinite(tenantSettings.lowBalanceThresholdCents)
      ? tenantSettings.lowBalanceThresholdCents
      : DEFAULT_LOW_BALANCE_THRESHOLD_CENTS;

  const manualAdjustmentThresholdCents =
    typeof tenantSettings.manualAdjustmentThresholdCents === 'number' &&
    Number.isFinite(tenantSettings.manualAdjustmentThresholdCents)
      ? tenantSettings.manualAdjustmentThresholdCents
      : DEFAULT_MANUAL_ADJUSTMENT_THRESHOLD_CENTS;

  return {
    currency,
    locale,
    timezone,
    lowBalanceThresholdCents,
    manualAdjustmentThresholdCents,
  };
}
