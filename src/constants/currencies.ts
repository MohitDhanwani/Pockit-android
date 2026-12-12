export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  locale: string;
}

export const CURRENCIES: readonly CurrencyInfo[] = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2, locale: 'en-IN' },
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2, locale: 'en-US' },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2, locale: 'en-IE' },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2, locale: 'en-GB' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0, locale: 'ja-JP' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2, locale: 'en-AU' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2, locale: 'en-CA' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2, locale: 'en-SG' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', decimals: 2, locale: 'en-AE' },
] as const;

export const DEFAULT_CURRENCY = 'INR';

export function getCurrencyInfo(code?: string | null): CurrencyInfo {
  if (!code) return CURRENCIES[0];
  return CURRENCIES.find((c) => c.code === code.toUpperCase()) ?? CURRENCIES[0];
}
