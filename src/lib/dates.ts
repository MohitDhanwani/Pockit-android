import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
} from 'date-fns';

export type PeriodKey = 'this_month' | 'last_month' | 'last_3_months' | 'this_year' | 'custom';

export interface DateRange {
  start: string;
  end: string;
  prevStart: string;
  prevEnd: string;
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function toISODate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function formatDisplayDate(iso: string): string {
  try {
    const d = parseISO(iso);
    const today = todayISO();
    const yesterday = toISODate(subDays(new Date(), 1));
    if (iso === today) return 'Today';
    if (iso === yesterday) return 'Yesterday';
    return format(d, 'd MMM yyyy');
  } catch {
    return iso;
  }
}

export function formatShortDate(iso: string): string {
  try {
    return format(parseISO(iso), 'd MMM');
  } catch {
    return iso;
  }
}

export function daysUntilISO(targetISO: string, fromISO: string = todayISO()): number {
  return differenceInCalendarDays(parseISO(targetISO), parseISO(fromISO));
}

export function getPeriodRange(
  period: PeriodKey,
  customStart?: string,
  customEnd?: string,
  referenceDate: Date = new Date()
): DateRange {
  let start: Date;
  let end: Date;

  switch (period) {
    case 'this_month': {
      start = startOfMonth(referenceDate);
      end = endOfMonth(referenceDate);
      const prevRef = subMonths(referenceDate, 1);
      return {
        start: toISODate(start),
        end: toISODate(end),
        prevStart: toISODate(startOfMonth(prevRef)),
        prevEnd: toISODate(endOfMonth(prevRef)),
      };
    }
    case 'last_month': {
      const prevRef = subMonths(referenceDate, 1);
      start = startOfMonth(prevRef);
      end = endOfMonth(prevRef);
      const twoMonthsAgo = subMonths(referenceDate, 2);
      return {
        start: toISODate(start),
        end: toISODate(end),
        prevStart: toISODate(startOfMonth(twoMonthsAgo)),
        prevEnd: toISODate(endOfMonth(twoMonthsAgo)),
      };
    }
    case 'last_3_months': {
      start = startOfMonth(subMonths(referenceDate, 2));
      end = endOfMonth(referenceDate);
      const prevStart = startOfMonth(subMonths(referenceDate, 5));
      const prevEnd = endOfMonth(subMonths(referenceDate, 3));
      return {
        start: toISODate(start),
        end: toISODate(end),
        prevStart: toISODate(prevStart),
        prevEnd: toISODate(prevEnd),
      };
    }
    case 'this_year': {
      start = startOfYear(referenceDate);
      end = endOfYear(referenceDate);
      const prevYearRef = subMonths(referenceDate, 12);
      return {
        start: toISODate(start),
        end: toISODate(end),
        prevStart: toISODate(startOfYear(prevYearRef)),
        prevEnd: toISODate(endOfYear(prevYearRef)),
      };
    }
    case 'custom': {
      let s = customStart ? parseISO(customStart) : startOfMonth(referenceDate);
      let e = customEnd ? parseISO(customEnd) : referenceDate;
      // A reversed range (end picked before start) would match nothing; swap it.
      if (e.getTime() < s.getTime()) [s, e] = [e, s];
      const spanDays = Math.max(1, differenceInCalendarDays(e, s) + 1);
      const prevEnd = subDays(s, 1);
      const prevStart = subDays(prevEnd, spanDays - 1);
      return {
        start: toISODate(s),
        end: toISODate(e),
        prevStart: toISODate(prevStart),
        prevEnd: toISODate(prevEnd),
      };
    }
  }
}

export function addDaysISO(iso: string, days: number): string {
  return toISODate(addDays(parseISO(iso), days));
}
