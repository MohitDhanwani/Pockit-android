import { SplitShare } from '../types';

/**
 * Equal split: base = floor(total / n). Remainder (in minor units) is handed out
 * one unit at a time to participants sorted by memberId, so shares always sum to total.
 */
function assertValidTotal(totalMinor: number): void {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Total amount must be greater than zero.');
  }
}

function assertUniqueMembers(memberIds: string[]): void {
  if (new Set(memberIds).size !== memberIds.length) {
    throw new Error('Each participant can only appear once.');
  }
}

export function computeEqualSplits(totalMinor: number, memberIds: string[]): SplitShare[] {
  if (memberIds.length === 0) {
    throw new Error('Select at least one participant.');
  }
  assertValidTotal(totalMinor);

  // De-duplicate so one member cannot receive two shares.
  const sorted = Array.from(new Set(memberIds)).sort((a, b) => a.localeCompare(b));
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
  entries: { memberId: string; shareMinor: number }[]
): SplitShare[] {
  if (entries.length === 0) {
    throw new Error('Select at least one participant.');
  }
  assertValidTotal(totalMinor);
  assertUniqueMembers(entries.map((e) => e.memberId));
  if (entries.some((e) => !Number.isFinite(e.shareMinor) || e.shareMinor < 0)) {
    throw new Error('Amounts cannot be negative.');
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
  entries: { memberId: string; percent: number }[]
): SplitShare[] {
  if (entries.length === 0) {
    throw new Error('Select at least one participant.');
  }
  assertValidTotal(totalMinor);
  assertUniqueMembers(entries.map((e) => e.memberId));
  // NaN would otherwise slip through the sum check below (NaN > 0.01 is false).
  if (entries.some((e) => !Number.isFinite(e.percent) || e.percent < 0)) {
    throw new Error('Percentages must be between 0 and 100.');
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

/**
 * Guard used before persisting a split expense: shares must be non-negative integers,
 * one per member, and add up exactly to the total. Otherwise group balances stop
 * summing to zero and debt simplification leaves phantom residue.
 */
export function assertSplitsMatchTotal(totalMinor: number, splits: SplitShare[]): void {
  assertValidTotal(totalMinor);
  if (!Array.isArray(splits) || splits.length === 0) {
    throw new Error('Select at least one participant.');
  }
  assertUniqueMembers(splits.map((s) => s.memberId));
  let sum = 0;
  for (const s of splits) {
    if (!Number.isSafeInteger(s.shareMinor) || s.shareMinor < 0) {
      throw new Error('Split amounts must be whole, non-negative minor units.');
    }
    sum += s.shareMinor;
  }
  if (sum !== totalMinor) {
    throw new Error('Split amounts must add up to the total.');
  }
}
