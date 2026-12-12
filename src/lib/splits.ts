import { SplitShare } from '../types';

/**
 * Equal split: base = floor(total / n). Remainder (in minor units) is handed out
 * one unit at a time to participants sorted by memberId, so shares always sum to total.
 */
export function computeEqualSplits(totalMinor: number, memberIds: string[]): SplitShare[] {
  if (memberIds.length === 0) {
    throw new Error('Select at least one participant.');
  }
  if (totalMinor <= 0) {
    throw new Error('Total amount must be greater than zero.');
  }

  const sorted = [...memberIds].sort((a, b) => a.localeCompare(b));
  const n = sorted.length;
  const base = Math.floor(totalMinor / n);
  const remainder = totalMinor - base * n;

  return sorted.map((memberId, index) => ({
    memberId,
    shareMinor: base + (index < remainder ? 1 : 0),
  }));
}

export function validateAndComputeExactSplits(
  totalMinor: number,
  entries: Array<{ memberId: string; shareMinor: number }>
): SplitShare[] {
  if (entries.length === 0) {
    throw new Error('Select at least one participant.');
  }
  const sum = entries.reduce((acc, e) => acc + Math.round(e.shareMinor), 0);
  if (sum !== totalMinor) {
    throw new Error('Exact amounts must add up to the total.');
  }
  return entries.map((e) => ({
    memberId: e.memberId,
    shareMinor: Math.round(e.shareMinor),
  }));
}

/**
 * Percent split: sum must equal 100. Share = round(total * percent / 100);
 * any rounding difference goes to the largest share.
 */
export function validateAndComputePercentSplits(
  totalMinor: number,
  entries: Array<{ memberId: string; percent: number }>
): SplitShare[] {
  if (entries.length === 0) {
    throw new Error('Select at least one participant.');
  }
  const percentSum = entries.reduce((acc, e) => acc + e.percent, 0);
  if (Math.abs(percentSum - 100) > 0.01) {
    throw new Error('Percentages must add up to 100%.');
  }

  const shares: SplitShare[] = entries.map((e) => ({
    memberId: e.memberId,
    percent: e.percent,
    shareMinor: Math.round((totalMinor * e.percent) / 100),
  }));

  const currentSum = shares.reduce((acc, s) => acc + s.shareMinor, 0);
  const diff = totalMinor - currentSum;

  if (diff !== 0 && shares.length > 0) {
    let largestIdx = 0;
    for (let i = 1; i < shares.length; i++) {
      if (shares[i].shareMinor > shares[largestIdx].shareMinor) {
        largestIdx = i;
      }
    }
    shares[largestIdx].shareMinor += diff;
  }

  return shares;
}
