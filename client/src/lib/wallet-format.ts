export function formatMoneyCents(cents: number, currency: string, locale: string): string {
  const safeCents = Math.max(0, Math.round(Number.isFinite(cents) ? cents : 0));
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeCents / 100);
}
