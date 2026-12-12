import { addMonths, addWeeks, addYears, differenceInCalendarDays, isValid, parseISO } from 'date-fns';
import { SubscriptionCycle, SubscriptionDoc } from '../types';
import { toISODate, todayISO } from './dates';

export function monthlyEquivalentMinor(amountMinor: number, cycle: SubscriptionCycle): number {
  switch (cycle) {
    case 'weekly':
      return Math.round((amountMinor * 52) / 12);
    case 'monthly':
      return amountMinor;
    case 'quarterly':
      return Math.round(amountMinor / 3);
    case 'yearly':
      return Math.round(amountMinor / 12);
  }
}

export function yearlyEquivalentMinor(amountMinor: number, cycle: SubscriptionCycle): number {
  switch (cycle) {
    case 'weekly':
      return amountMinor * 52;
    case 'monthly':
      return amountMinor * 12;
    case 'quarterly':
      return amountMinor * 4;
    case 'yearly':
      return amountMinor;
  }
}

function addCycles(date: Date, cycle: SubscriptionCycle, count: number): Date {
  switch (cycle) {
    case 'weekly':
      return addWeeks(date, count);
    case 'monthly':
      return addMonths(date, count);
    case 'quarterly':
      return addMonths(date, 3 * count);
    case 'yearly':
      return addYears(date, count);
  }
}

// Longest possible length of one cycle, so gap / MAX_DAYS never overshoots.
const MAX_DAYS_PER_CYCLE: Record<SubscriptionCycle, number> = {
  weekly: 7,
  monthly: 31,
  quarterly: 92,
  yearly: 366,
};

export function advanceDateByCycle(isoDate: string, cycle: SubscriptionCycle): string {
  return toISODate(addCycles(parseISO(isoDate), cycle, 1));
}

/**
 * Advances a past-due renewal date to the first occurrence on/after referenceISO.
 * Every candidate is computed from the original anchor (anchor + k cycles), not by
 * repeatedly adding one cycle, so month-end and leap-day anchors don't drift
 * (Jan 31 -> Feb 28 -> Mar 31, not Mar 28; Feb 29 2024 -> Feb 29 2028 in leap years).
 * Starts from an estimate so long-overdue weekly plans don't hit an iteration cap.
 */
export function rollForwardRenewalDate(
  isoDate: string,
  cycle: SubscriptionCycle,
  referenceISO: string = todayISO()
): string {
  if (isoDate >= referenceISO) return isoDate;
  const anchor = parseISO(isoDate);
  if (!isValid(anchor)) return isoDate;
  const gapDays = differenceInCalendarDays(parseISO(referenceISO), anchor);
  // Lower bound on the number of cycles needed, then step up to the first date >= reference.
  let k = Math.max(1, Math.floor(gapDays / MAX_DAYS_PER_CYCLE[cycle]));
  let current = toISODate(addCycles(anchor, cycle, k));
  let guard = 0;
  while (current < referenceISO && guard < 1000) {
    k += 1;
    current = toISODate(addCycles(anchor, cycle, k));
    guard += 1;
  }
  return current;
}

/** Fixed-term plan (autoRenew off) whose end date has passed. */
export function isSubscriptionExpired(
  sub: Pick<SubscriptionDoc, 'autoRenew' | 'nextRenewalDate'>,
  referenceISO: string = todayISO()
): boolean {
  return !sub.autoRenew && sub.nextRenewalDate < referenceISO;
}

export function computeSubscriptionTotals(
  subscriptions: SubscriptionDoc[],
  referenceISO: string = todayISO()
): {
  activeCount: number;
  monthlyTotalMinor: number;
  yearlyTotalMinor: number;
} {
  let activeCount = 0;
  let monthlyTotalMinor = 0;
  let yearlyTotalMinor = 0;

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;
    // An expired fixed-term plan no longer costs anything.
    if (isSubscriptionExpired(sub, referenceISO)) continue;
    activeCount += 1;
    monthlyTotalMinor += monthlyEquivalentMinor(sub.amountMinor, sub.cycle);
    yearlyTotalMinor += yearlyEquivalentMinor(sub.amountMinor, sub.cycle);
  }

  return { activeCount, monthlyTotalMinor, yearlyTotalMinor };
}
