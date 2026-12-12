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
 * All memberIds in the group that belong to `uid`. Normally one, but a claimed
 * placeholder can co-exist with a direct `members[uid]` entry (e.g. the user was
 * added by email after signing up, and an older placeholder was later linked).
 */
export function getUserMemberIds(group: Pick<GroupDoc, 'members'>, uid: string): string[] {
  const ids: string[] = [];
  if (group.members[uid]) ids.push(uid);
  for (const [memberId, member] of Object.entries(group.members)) {
    if (memberId !== uid && member.uid === uid) ids.push(memberId);
  }
  return ids;
}

/**
 * Maps every memberId to its canonical memberId: members that share a real uid
 * collapse onto the one getUserMemberId would return for that uid.
 */
export function buildMemberAliasMap(members: Record<string, GroupMember>): Record<string, string> {
  const canonicalByUid: Record<string, string> = {};
  for (const [memberId, member] of Object.entries(members)) {
    const uid = member.uid;
    if (!uid) continue;
    // Same precedence as getUserMemberId: a direct members[uid] entry wins,
    // otherwise the first member claimed by that uid.
    if (members[uid]) canonicalByUid[uid] = uid;
    else if (canonicalByUid[uid] === undefined) canonicalByUid[uid] = memberId;
  }
  const alias: Record<string, string> = {};
  for (const [memberId, member] of Object.entries(members)) {
    alias[memberId] = member.uid ? canonicalByUid[member.uid] ?? memberId : memberId;
  }
  return alias;
}

/**
 * Computes net balance per memberId in a group.
 * Positive = is owed, Negative = owes. Sum across all members is always 0.
 * Members that resolve to the same signed-in user (claimed placeholder + direct
 * entry) are merged onto the canonical memberId; the alias keeps a 0 balance.
 */
export function computeGroupBalances(
  members: Record<string, GroupMember>,
  splitExpenses: SplitExpenseDoc[],
  settlements: SettlementDoc[]
): Record<string, number> {
  const alias = buildMemberAliasMap(members);
  const canon = (memberId: string) => alias[memberId] ?? memberId;
  const balances: Record<string, number> = {};
  for (const memberId of Object.keys(members)) {
    balances[memberId] = 0;
  }
  const add = (memberId: string, delta: number) => {
    if (!Number.isFinite(delta)) return;
    const key = canon(memberId);
    balances[key] = (balances[key] ?? 0) + delta;
  };

  for (const exp of splitExpenses) {
    add(exp.paidBy, exp.totalMinor);
    for (const split of exp.splits ?? []) {
      add(split.memberId, -split.shareMinor);
    }
  }

  for (const settlement of settlements) {
    // Payer's debt shrinks (balance rises); receiver is owed less.
    add(settlement.fromMemberId, settlement.amountMinor);
    add(settlement.toMemberId, -settlement.amountMinor);
  }

  return balances;
}

/**
 * Repeatedly matches the largest debtor with the largest creditor.
 */
export function simplifyDebts(balances: Record<string, number>): SimplifiedDebt[] {
  const debtors: { memberId: string; amount: number }[] = [];
  const creditors: { memberId: string; amount: number }[] = [];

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
