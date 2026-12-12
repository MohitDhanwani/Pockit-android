import { GroupDoc, GroupMember, SettlementDoc, SplitExpenseDoc } from '../types';

export interface SimplifiedDebt {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
}

/**
 * Resolves the memberId for a signed-in user within a group.
 * Handles both direct uid keys and claimed placeholders where memberId !== uid.
 */
export function getUserMemberId(group: GroupDoc, uid: string): string | null {
  if (group.members[uid]) return uid;
  for (const [memberId, member] of Object.entries(group.members)) {
    if (member.uid === uid) return memberId;
  }
  return null;
}

/**
 * Computes net balance per memberId in a group.
 * Positive = is owed, Negative = owes. Sum across all members is always 0.
 */
export function computeGroupBalances(
  members: Record<string, GroupMember>,
  splitExpenses: SplitExpenseDoc[],
  settlements: SettlementDoc[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const memberId of Object.keys(members)) {
    balances[memberId] = 0;
  }

  for (const exp of splitExpenses) {
    balances[exp.paidBy] = (balances[exp.paidBy] ?? 0) + exp.totalMinor;
    for (const split of exp.splits) {
      balances[split.memberId] = (balances[split.memberId] ?? 0) - split.shareMinor;
    }
  }

  for (const settlement of settlements) {
    balances[settlement.fromMemberId] =
      (balances[settlement.fromMemberId] ?? 0) + settlement.amountMinor;
    balances[settlement.toMemberId] =
      (balances[settlement.toMemberId] ?? 0) - settlement.amountMinor;
  }

  return balances;
}

/**
 * Repeatedly matches the largest debtor with the largest creditor.
 */
export function simplifyDebts(balances: Record<string, number>): SimplifiedDebt[] {
  const debtors: Array<{ memberId: string; amount: number }> = [];
  const creditors: Array<{ memberId: string; amount: number }> = [];

  for (const [memberId, balance] of Object.entries(balances)) {
    if (balance < 0) {
      debtors.push({ memberId, amount: -balance });
    } else if (balance > 0) {
      creditors.push({ memberId, amount: balance });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const result: SimplifiedDebt[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transfer = Math.min(debtor.amount, creditor.amount);

    if (transfer > 0) {
      result.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amountMinor: transfer,
      });
    }

    debtor.amount -= transfer;
    creditor.amount -= transfer;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return result;
}
