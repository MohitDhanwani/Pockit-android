import { addMonths, addWeeks, addYears, parseISO } from 'date-fns';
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

export function advanceDateByCycle(isoDate: string, cycle: SubscriptionCycle): string {
  const date = parseISO(isoDate);
  switch (cycle) {
    case 'weekly':
      return toISODate(addWeeks(date, 1));
    case 'monthly':
      return toISODate(addMonths(date, 1));
    case 'quarterly':
      return toISODate(addMonths(date, 3));
    case 'yearly':
      return toISODate(addYears(date, 1));
  }
}

export function rollForwardRenewalDate(
  isoDate: string,
  cycle: SubscriptionCycle,
  referenceISO: string = todayISO()
): string {
  let current = isoDate;
  let guard = 0;
  while (current < referenceISO && guard < 240) {
    current = advanceDateByCycle(current, cycle);
    guard += 1;
  }
  return current;
}

export function computeSubscriptionTotals(subscriptions: SubscriptionDoc[]): {
  activeCount: number;
  monthlyTotalMinor: number;
  yearlyTotalMinor: number;
} {
  let activeCount = 0;
  let monthlyTotalMinor = 0;
  let yearlyTotalMinor = 0;

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;
    activeCount += 1;
    monthlyTotalMinor += monthlyEquivalentMinor(sub.amountMinor, sub.cycle);
    yearlyTotalMinor += yearlyEquivalentMinor(sub.amountMinor, sub.cycle);
  }

  return { activeCount, monthlyTotalMinor, yearlyTotalMinor };
}
