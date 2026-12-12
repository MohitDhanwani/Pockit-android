import { CategoryKey } from '../constants/categories';
import { getCurrencyInfo } from '../constants/currencies';
import { CategoryBreakdown, ExpenseItem } from '../types';

export function parseToMinor(input: string | number, currencyCode: string): number {
  const { decimals } = getCurrencyInfo(currencyCode);
  const raw = typeof input === 'number' ? String(input) : input.replace(/,/g, '').trim();
  if (!raw) return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(parsed * factor);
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
