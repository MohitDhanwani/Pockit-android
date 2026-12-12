import { format, startOfMonth, subMonths } from 'date-fns';
import { CategoryKey, getCategoryInfo } from '../constants/categories';
import { GroupDoc, PersonalExpense, SplitExpenseDoc, UnifiedExpenseEntry } from '../types';
import { getUserMemberIds } from './balances';

export function buildUnifiedExpenses(
  personalExpenses: PersonalExpense[],
  groups: GroupDoc[],
  splitExpensesByGroup: Record<string, SplitExpenseDoc[]>,
  uid: string,
  userCurrency: string
): UnifiedExpenseEntry[] {
  const entries: UnifiedExpenseEntry[] = [];

  for (const exp of personalExpenses) {
    entries.push({
      id: exp.id,
      kind: 'personal',
      title: exp.title,
      amountMinor: exp.amountMinor,
      category: exp.category,
      date: exp.date,
      note: exp.note,
      currency: userCurrency,
      breakdown: exp.breakdown,
    });
  }

  for (const group of groups) {
    // A user can be represented by more than one memberId (direct entry plus a
    // claimed placeholder); their share is the sum across all of them.
    const myMemberIds = new Set(getUserMemberIds(group, uid));
    if (myMemberIds.size === 0) continue;
    const groupSplits = splitExpensesByGroup[group.id] ?? [];
    for (const se of groupSplits) {
      // Paying for others without being a participant is not the user's spend.
      const myShare = (se.splits ?? [])
        .filter((s) => myMemberIds.has(s.memberId))
        .reduce((sum, s) => sum + (Number.isFinite(s.shareMinor) ? s.shareMinor : 0), 0);
      if (myShare <= 0) continue;

      entries.push({
        id: se.id,
        kind: 'split',
        title: se.description,
        amountMinor: myShare,
        fullAmountMinor: se.totalMinor,
        category: se.category,
        date: se.date,
        note: se.note,
        groupId: group.id,
        groupName: group.name,
        currency: group.currency,
      });
    }
  }

  entries.sort((a, b) => b.date.localeCompare(a.date));
  return entries;
}

export function filterUnifiedExpenses(
  entries: UnifiedExpenseEntry[],
  options: {
    startDate?: string;
    endDate?: string;
    categories?: CategoryKey[];
  }
): UnifiedExpenseEntry[] {
  return entries.filter((entry) => {
    if (options.startDate && entry.date < options.startDate) return false;
    if (options.endDate && entry.date > options.endDate) return false;
    if (options.categories && options.categories.length > 0) {
      if (entry.breakdown && entry.breakdown.length > 0) {
        const matchesBreakdown = entry.breakdown.some((b) =>
          options.categories!.includes(b.category)
        );
        if (!matchesBreakdown && !options.categories.includes(entry.category)) {
          return false;
        }
      } else if (!options.categories.includes(entry.category)) {
        return false;
      }
    }
    return true;
  });
}

export function sumUnifiedExpenses(entries: UnifiedExpenseEntry[]): number {
  return entries.reduce((sum, e) => sum + e.amountMinor, 0);
}

export interface CategorySlice {
  category: CategoryKey | 'other_grouped';
  label: string;
  amountMinor: number;
  color: string;
  percentage: number;
}

export function computeCategoryPie(entries: UnifiedExpenseEntry[]): CategorySlice[] {
  const totals = new Map<CategoryKey, number>();

  for (const entry of entries) {
    // Only trust a scan breakdown that still adds up to the expense amount; after
    // the amount is edited the stored breakdown is stale and would skew the pie.
    const breakdownSum = entry.breakdown?.reduce((s, b) => s + b.amountMinor, 0) ?? 0;
    if (entry.breakdown && entry.breakdown.length > 0 && breakdownSum === entry.amountMinor) {
      for (const b of entry.breakdown) {
        totals.set(b.category, (totals.get(b.category) ?? 0) + b.amountMinor);
      }
    } else {
      totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amountMinor);
    }
  }

  const grandTotal = Array.from(totals.values()).reduce((s, v) => s + v, 0);
  if (grandTotal <= 0) return [];

  const sorted = Array.from(totals.entries())
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1]);

  const top6: CategorySlice[] = sorted.slice(0, 6).map(([category, amountMinor]) => {
    const info = getCategoryInfo(category);
    return {
      category,
      label: info.label,
      amountMinor,
      color: info.color,
      percentage: Math.round((amountMinor / grandTotal) * 100),
    };
  });

  if (sorted.length > 6) {
    const restSum = sorted.slice(6).reduce((s, [, amt]) => s + amt, 0);
    if (restSum > 0) {
      top6.push({
        category: 'other_grouped',
        label: 'Other',
        amountMinor: restSum,
        color: '#94A3B8',
        percentage: Math.round((restSum / grandTotal) * 100),
      });
    }
  }

  return top6;
}

export interface MonthlyTrendPoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. 'Dec'
  amountMinor: number;
}

export function computeSixMonthTrend(
  entries: UnifiedExpenseEntry[],
  referenceDate: Date = new Date()
): MonthlyTrendPoint[] {
  const months: MonthlyTrendPoint[] = [];
  const monthMap = new Map<string, number>();

  for (let i = 5; i >= 0; i--) {
    const d = startOfMonth(subMonths(referenceDate, i));
    const key = format(d, 'yyyy-MM');
    const label = format(d, 'MMM');
    monthMap.set(key, 0);
    months.push({ monthKey: key, label, amountMinor: 0 });
  }

  for (const entry of entries) {
    const key = entry.date.slice(0, 7);
    if (monthMap.has(key)) {
      monthMap.set(key, (monthMap.get(key) ?? 0) + entry.amountMinor);
    }
  }

  return months.map((m) => ({
    ...m,
    amountMinor: monthMap.get(m.monthKey) ?? 0,
  }));
}
