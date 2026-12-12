/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGroupBalances, getUserMemberId, simplifyDebts } from '../balances';
import { buildUnifiedExpenses, sumUnifiedExpenses } from '../dashboard';
import { computeScanBreakdown, parseToMinor } from '../money';
import {
  computeEqualSplits,
  validateAndComputeExactSplits,
  validateAndComputePercentSplits,
} from '../splits';
import { computeSubscriptionTotals, rollForwardRenewalDate } from '../subscriptions';
import type { GroupDoc, SettlementDoc, SplitExpenseDoc, SubscriptionDoc } from '../../types';

test('equal split of 100 among 3 gives 34, 33, 33 and sums exact', () => {
  const splits = computeEqualSplits(100, ['c', 'a', 'b']);
  assert.deepEqual(
    splits.map((s) => s.shareMinor),
    [34, 33, 33]
  );
  assert.equal(
    splits.reduce((acc, s) => acc + s.shareMinor, 0),
    100
  );
});

test('exact and percent split validation blocks bad totals', () => {
  assert.throws(() =>
    validateAndComputeExactSplits(1000, [
      { memberId: 'a', shareMinor: 400 },
      { memberId: 'b', shareMinor: 500 },
    ])
  );
  assert.throws(() =>
    validateAndComputePercentSplits(1000, [
      { memberId: 'a', percent: 40 },
      { memberId: 'b', percent: 50 },
    ])
  );
  const pct = validateAndComputePercentSplits(100, [
    { memberId: 'a', percent: 33.3 },
    { memberId: 'b', percent: 33.3 },
    { memberId: 'c', percent: 33.4 },
  ]);
  assert.equal(
    pct.reduce((acc, s) => acc + s.shareMinor, 0),
    100
  );
});

test('balances sum to zero and settling clears debts', () => {
  const members = {
    u1: { name: 'Alice', uid: 'u1', isPlaceholder: false },
    u2: { name: 'Bob', uid: 'u2', isPlaceholder: false },
    ph_1: { name: 'Charlie', isPlaceholder: true },
  };
  const expenses: SplitExpenseDoc[] = [
    {
      id: 'e1',
      description: 'Dinner',
      totalMinor: 9000,
      category: 'food_dining',
      date: '2026-12-10',
      paidBy: 'u1',
      splitType: 'equal',
      splits: computeEqualSplits(9000, ['u1', 'u2', 'ph_1']),
      createdBy: 'u1',
    },
  ];
  const balances = computeGroupBalances(members, expenses, []);
  const sum = Object.values(balances).reduce((a, b) => a + b, 0);
  assert.equal(sum, 0);
  assert.equal(balances.u1, 6000);
  assert.equal(balances.u2, -3000);
  assert.equal(balances.ph_1, -3000);

  const debts = simplifyDebts(balances);
  assert.equal(debts.length, 2);

  const settlements: SettlementDoc[] = [
    {
      id: 's1',
      fromMemberId: 'u2',
      toMemberId: 'u1',
      amountMinor: 3000,
      date: '2026-12-11',
      createdBy: 'u2',
    },
    {
      id: 's2',
      fromMemberId: 'ph_1',
      toMemberId: 'u1',
      amountMinor: 3000,
      date: '2026-12-11',
      createdBy: 'u1',
    },
  ];
  const after = computeGroupBalances(members, expenses, settlements);
  assert.equal(simplifyDebts(after).length, 0);
});

test('getUserMemberId resolves claimed placeholder', () => {
  const group: GroupDoc = {
    id: 'g1',
    name: 'Trip',
    type: 'group',
    currency: 'INR',
    createdBy: 'u1',
    members: {
      u1: { name: 'Alice', uid: 'u1', isPlaceholder: false },
      ph_abc: { name: 'Bob', uid: 'u2', email: 'bob@example.com', isPlaceholder: false },
    },
    memberUids: ['u1', 'u2'],
    pendingEmails: [],
  };
  assert.equal(getUserMemberId(group, 'u2'), 'ph_abc');
});

test('scan breakdown allocates tax/discount proportionally to sum to totalMinor', () => {
  const breakdown = computeScanBreakdown(
    [
      { name: 'Pizza', qty: 1, priceMinor: 50000, category: 'food_dining' },
      { name: 'Milk', qty: 1, priceMinor: 10000, category: 'groceries' },
    ],
    65000,
    'other'
  );
  assert.equal(
    breakdown.reduce((s, b) => s + b.amountMinor, 0),
    65000
  );
});

test('subscription totals exclude paused/cancelled and roll-forward advances past-due', () => {
  const subs: SubscriptionDoc[] = [
    {
      id: '1',
      name: 'Netflix',
      amountMinor: 64900,
      cycle: 'monthly',
      nextRenewalDate: '2026-12-20',
      autoRenew: true,
      category: 'subscriptions',
      status: 'active',
    },
    {
      id: '2',
      name: 'Prime',
      amountMinor: 149900,
      cycle: 'yearly',
      nextRenewalDate: '2026-12-25',
      autoRenew: true,
      category: 'subscriptions',
      status: 'paused',
    },
  ];
  const totals = computeSubscriptionTotals(subs);
  assert.equal(totals.activeCount, 1);
  assert.equal(totals.monthlyTotalMinor, 64900);
  assert.equal(totals.yearlyTotalMinor, 64900 * 12);

  assert.equal(rollForwardRenewalDate('2026-10-15', 'monthly', '2026-12-12'), '2026-12-15');
});

test('dashboard counts user share of split expense, not full bill', () => {
  const group: GroupDoc = {
    id: 'g1',
    name: 'Goa Trip',
    type: 'group',
    currency: 'INR',
    createdBy: 'u1',
    members: {
      u1: { name: 'A', uid: 'u1', isPlaceholder: false },
      u2: { name: 'B', uid: 'u2', isPlaceholder: false },
      u3: { name: 'C', uid: 'u3', isPlaceholder: false },
      u4: { name: 'D', uid: 'u4', isPlaceholder: false },
    },
    memberUids: ['u1', 'u2', 'u3', 'u4'],
    pendingEmails: [],
  };
  const splits = computeEqualSplits(parseToMinor('1000', 'INR'), ['u1', 'u2', 'u3', 'u4']);
  const unified = buildUnifiedExpenses(
    [],
    [group],
    {
      g1: [
        {
          id: 'se1',
          description: 'Hotel',
          totalMinor: 100000,
          category: 'travel',
          date: '2026-12-12',
          paidBy: 'u2',
          splitType: 'equal',
          splits,
          createdBy: 'u2',
        },
      ],
    },
    'u1',
    'INR'
  );
  assert.equal(sumUnifiedExpenses(unified), 25000);
  assert.equal(unified[0].fullAmountMinor, 100000);
});
