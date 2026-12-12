import { CategoryKey } from '../constants/categories';
import { getCurrencyInfo } from '../constants/currencies';
import { CategoryBreakdown, ExpenseItem } from '../types';

/**
 * Parses a user-entered (or model-returned) decimal amount into integer minor units.
 * Exact decimal-string arithmetic (no float multiplication), so "1.005" -> 101 cents.
 * Accepts thousands separators ("1,234.50") and surrounding whitespace; extra decimals
 * are rounded half-up to the currency's precision (JPY has 0 decimals).
 * Returns 0 for anything that is not a plain non-negative decimal number
 * (negative, NaN, "1e3", "0x10", "Infinity", empty, or beyond safe integer range).
 */
export function parseToMinor(input: string | number, currencyCode: string): number {
  const { decimals } = getCurrencyInfo(currencyCode);
  let raw: string;
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return 0;
    // Shortest round-trip representation; tiny values (e.g. 1e-7) are expanded
    // out of exponent notation, huge ones (>= 1e21) are rejected below.
    raw = String(input);
    if (/e-/i.test(raw)) raw = input.toFixed(20);
  } else if (typeof input === 'string') {
    raw = input.replace(/[,\s]/g, '');
  } else {
    return 0;
  }
  if (raw.startsWith('+')) raw = raw.slice(1);
  const match = /^(\d*)(?:\.(\d*))?$/.exec(raw);
  if (!match) return 0;
  const intPart = match[1] ?? '';
  const fracPart = match[2] ?? '';
  if (!intPart && !fracPart) return 0;

  const kept = fracPart.slice(0, decimals).padEnd(decimals, '0');
  const roundUp = fracPart.length > decimals && fracPart.charCodeAt(decimals) >= 53; // '5'
  const minor = Number((intPart || '0') + kept) + (roundUp ? 1 : 0);
  if (!Number.isSafeInteger(minor)) return 0;
  return minor;
}

export function minorToDecimalString(minor: number, currencyCode: string): string {
  const { decimals } = getCurrencyInfo(currencyCode);
  const factor = Math.pow(10, decimals);
  const value = minor / factor;
  return decimals === 0 ? String(Math.round(value)) : value.toFixed(decimals);
}

export function formatMinor(
  minor: number,
  currencyCode: string,
  options?: { compact?: boolean; showSign?: boolean }
): string {
  const { symbol, decimals, locale } = getCurrencyInfo(currencyCode);
  const factor = Math.pow(10, decimals);
  const absValue = Math.abs(minor) / factor;

  let formatted: string;
  try {
    formatted = new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals === 0 ? 0 : minor % factor === 0 && options?.compact ? 0 : decimals,
      maximumFractionDigits: decimals,
    }).format(absValue);
  } catch {
    formatted = absValue.toFixed(decimals);
  }

  const sign = minor < 0 ? '-' : options?.showSign && minor > 0 ? '+' : '';
  return `${sign}${symbol}${formatted}`;
}

/**
 * Groups scanned items by category and allocates tax, charges, discount, and rounding
 * proportionally to item totals so the resulting breakdown sums exactly to totalMinor.
 */
export function computeScanBreakdown(
  items: ExpenseItem[],
  totalMinor: number,
  fallbackCategory: CategoryKey = 'other'
): CategoryBreakdown[] {
  if (totalMinor <= 0) return [];
  if (!items.length) {
    return [{ category: fallbackCategory, amountMinor: totalMinor }];
  }

  const byCategory = new Map<CategoryKey, number>();
  let itemsSum = 0;

  for (const item of items) {
    const val = Math.max(0, Math.round(item.priceMinor));
    if (val === 0) continue;
    itemsSum += val;
    byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + val);
  }

  if (itemsSum <= 0 || byCategory.size === 0) {
    return [{ category: fallbackCategory, amountMinor: totalMinor }];
  }

  const entries = Array.from(byCategory.entries()).map(([category, rawSum]) => ({
    category,
    rawSum,
    allocated: Math.floor((rawSum / itemsSum) * totalMinor),
    remainderFrac: ((rawSum / itemsSum) * totalMinor) % 1,
  }));

  let allocatedTotal = entries.reduce((sum, e) => sum + e.allocated, 0);
  let diff = totalMinor - allocatedTotal;

  // Distribute remaining minor units to largest fractional remainders
  const sortedForDiff = [...entries].sort((a, b) => b.remainderFrac - a.remainderFrac);
  let idx = 0;
  while (diff > 0 && sortedForDiff.length > 0) {
    sortedForDiff[idx % sortedForDiff.length].allocated += 1;
    diff -= 1;
    idx += 1;
  }

  return entries
    .filter((e) => e.allocated > 0)
    .map((e) => ({ category: e.category, amountMinor: e.allocated }));
}
