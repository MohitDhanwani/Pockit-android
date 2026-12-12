/**
 * Makes a scanned bill add up. Gemini reads each number off the bill on its own,
 * so the pieces often disagree with the printed total: a "Round off -0.90" line is
 * dropped, or a tax line is also counted as a service charge. All amounts here are
 * integer minor units (paise / cents).
 */

/**
 * Line amount for an item. Models sometimes put the unit rate in the amount column
 * for multi-quantity rows ("Naan 4 × 45 = 45"); when the amount equals the rate and
 * qty > 1, the real line total is rate × qty.
 */
export function fixLineTotal(
  qty: number,
  unitPriceMinor: number | null,
  lineTotalMinor: number
): number {
  if (qty > 1 && unitPriceMinor != null && unitPriceMinor > 0) {
    const expected = Math.round(unitPriceMinor * qty);
    if (Math.abs(lineTotalMinor - unitPriceMinor) <= 1 && Math.abs(expected - lineTotalMinor) > 1) {
      return expected;
    }
  }
  return lineTotalMinor;
}

export type ReconcileStatus =
  /** Items + tax + charges − discount already equals the total. */
  | 'exact'
  /** Off by a round-off amount (< 1 unit of currency); folded into charges/discount. */
  | 'rounding'
  /**
   * Larger gap: something was misread (a missed item, a tax counted twice, or the
   * total itself). Not guessed at, since bending one number to fit another can make
   * a wrong reading look right; the scan is retried and then the user checks.
   */
  | 'mismatch';

export interface ReconcileInput {
  itemsSumMinor: number;
  taxMinor: number;
  chargesMinor: number;
  discountMinor: number;
  /** Signed round-off line from the bill (−0.90 → −90). */
  roundOffMinor: number;
  /** Printed grand total; 0 when unreadable. */
  totalMinor: number;
  /** Minor units in one unit of the currency (100 for INR/USD, 1 for JPY). */
  minorPerUnit: number;
}

export interface ReconcileResult {
  taxMinor: number;
  otherChargesMinor: number;
  discountMinor: number;
  totalMinor: number;
  status: ReconcileStatus;
}

export function reconcileReceipt(input: ReconcileInput): ReconcileResult {
  const S = Math.max(0, input.itemsSumMinor);
  const T = Math.max(0, input.taxMinor);
  let C = Math.max(0, input.chargesMinor);
  let D = Math.max(0, input.discountMinor);

  // Fold the signed round-off into the non-negative charge / discount fields.
  if (input.roundOffMinor > 0) C += input.roundOffMinor;
  else D += -input.roundOffMinor;

  const computed = S + T + C - D;
  const G = input.totalMinor;

  if (G <= 0) {
    return { taxMinor: T, otherChargesMinor: C, discountMinor: D, totalMinor: Math.max(0, computed), status: 'exact' };
  }

  const gap = G - computed;
  if (gap === 0) {
    return { taxMinor: T, otherChargesMinor: C, discountMinor: D, totalMinor: G, status: 'exact' };
  }

  // Unlisted round-off: always less than one unit of currency.
  if (Math.abs(gap) < input.minorPerUnit) {
    if (gap > 0) C += gap;
    else D += -gap;
    return { taxMinor: T, otherChargesMinor: C, discountMinor: D, totalMinor: G, status: 'rounding' };
  }

  return { taxMinor: T, otherChargesMinor: C, discountMinor: D, totalMinor: G, status: 'mismatch' };
}
