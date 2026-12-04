import { loadStripe, type Appearance, type Stripe } from '@stripe/stripe-js';

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripePublishableKey(): string {
  return (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined)?.trim() || '';
}

export function hasLiveStripeConfig(): boolean {
  const key = getStripePublishableKey();
  return key.startsWith('pk_');
}

export function getStripePromise(): Promise<Stripe | null> | null {
  const key = getStripePublishableKey();
  if (!key) return null;
  if (!stripePromise) {
    stripePromise = loadStripe(key);
  }
  return stripePromise;
}

export function getStripeAppearance(isDark: boolean): Appearance {
  return {
    theme: isDark ? 'night' : 'stripe',
    variables: {
      fontFamily: 'Outfit, system-ui, -apple-system, sans-serif',
      colorPrimary: isDark ? '#4cd295' : '#146343',
      colorBackground: isDark ? '#141917' : '#ffffff',
      colorText: isDark ? '#ecf2ee' : '#141917',
      colorDanger: '#c24b34',
      borderRadius: '8px',
      spacingUnit: '4px',
    },
    rules: {
      '.Input': {
        border: isDark ? '1px solid #2b3530' : '1px solid #d4dfd8',
        boxShadow: 'none',
      },
      '.Input:focus': {
        borderColor: isDark ? '#4cd295' : '#146343',
        boxShadow: isDark ? '0 0 0 1px #4cd295' : '0 0 0 1px #146343',
      },
      '.Tab': {
        border: isDark ? '1px solid #2b3530' : '1px solid #d4dfd8',
      },
      '.Tab--selected': {
        borderColor: isDark ? '#4cd295' : '#146343',
      },
    },
  };
}
