export type Currency = 'USD' | 'GBP' | 'CAD' | 'AUD' | 'INR';

export const CURRENCIES: Currency[] = ['USD', 'GBP', 'CAD', 'AUD', 'INR'];

export const CURRENCY_LABELS: Record<Currency, string> = {
  USD: 'USD ($)',
  GBP: 'GBP (£)',
  CAD: 'CAD (CA$)',
  AUD: 'AUD (A$)',
  INR: 'INR (₹)',
};

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  USD: '$',
  GBP: '£',
  CAD: 'CA$',
  AUD: 'A$',
  INR: '₹',
};

// Each currency formats with the number-grouping convention of its own market (comma-grouped
// thousands for USD/GBP/CAD/AUD, lakh/crore grouping for INR) rather than one locale for all.
const CURRENCY_LOCALES: Record<Currency, string> = {
  USD: 'en-US',
  GBP: 'en-GB',
  CAD: 'en-CA',
  AUD: 'en-AU',
  INR: 'en-IN',
};

export function formatMoney(value: number | null | undefined, currency: Currency): string {
  if (value == null) return '—';
  return `${CURRENCY_SYMBOLS[currency]}${value.toLocaleString(CURRENCY_LOCALES[currency])}`;
}
