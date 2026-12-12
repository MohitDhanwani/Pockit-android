/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGroupBalances, getUserMemberIds, simplifyDebts } from '../balances';
import { buildUnifiedExpenses, computeCategoryPie } from '../dashboard';
import { getPeriodRange } from '../dates';
import { parseToMinor } from '../money';
import { computeReminderTrigger, parseReminderTime } from '../reminders';
import {
  assertSplitsMatchTotal,
  computeEqualSplits,
  validateAndComputeExactSplits,
  validateAndComputePercentSplits,
} from '../splits';
import { computeSubscriptionTotals, isSubscriptionExpired, rollForwardRenewalDate } from '../subscriptions';
import type { GroupDoc, SplitExpenseDoc, UnifiedExpenseEntry } from '../../types';

// ---------- money ----------

test('parseToMinor rounds decimal strings exactly (no float error)', () => {
  assert.equal(parseToMinor('1.005', 'USD'), 101); // float math gave 100
  assert.equal(parseToMinor('0.285', 'USD'), 29); // float math gave 28
  assert.equal(parseToMinor('10.005', 'INR'), 1001);
  assert.equal(parseToMinor(1.005, 'USD'), 101);
  assert.equal(parseToMinor('19.99', 'USD'), 1999);
  assert.equal(parseToMinor('12.344', 'USD'), 1234);
});

test('parseToMinor accepts separators/whitespace and handles zero-decimal currencies', () => {
  assert.equal(parseToMinor('1,234.50', 'INR'), 123450);
  assert.equal(parseToMinor(' 1 234.5 ', 'INR'), 123450);
  assert.equal(parseToMinor('.5', 'USD'), 50);
  assert.equal(parseToMinor('5.', 'USD'), 500);
  assert.equal(parseToMinor('1234.5', 'JPY'), 1235);
  assert.equal(parseToMinor('1234.4', 'JPY'), 1234);
  assert.equal(parseToMinor(1500, 'JPY'), 1500);
});

test('parseToMinor rejects negative, NaN, hex, exponent and unsafe input', () => {
  for (const bad of ['-5', 'abc', '0x10', '1e3', 'Infinity', '', '.', '1.2.3', '12abc']) {
    assert.equal(parseToMinor(bad, 'USD'), 0, `expected 0 for ${JSON.stringify(bad)}`);
  }
  assert.equal(parseToMinor(-5, 'USD'), 0);
  assert.equal(parseToMinor(Number.NaN, 'USD'), 0);
  assert.equal(parseToMinor(1e21, 'USD'), 0);
  assert.equal(parseToMinor('99999999999999999999', 'USD'), 0);
  assert.equal(parseToMinor(1e-7, 'USD'), 0);
});

// ---------- splits ----------

test('percent split rejects NaN and negative percentages', () => {
  assert.throws(() =>
    validateAndComputePercentSplits(1000, [
      { memberId: 'a', percent: Number.NaN },
      { memberId: 'b', percent: 100 },
    ])
  );
  assert.throws(() =>
    validateAndComputePercentSplits(1000, [
      { memberId: 'a', percent: 150 },
      { memberId: 'b', percent: -50 },
    ])
  );
});

test('exact split rejects negative shares even if they sum to total', () => {
  assert.throws(() =>
    validateAndComputeExactSplits(1000, [
      { memberId: 'a', shareMinor: 1500 },
      { memberId: 'b', shareMinor: -500 },
    ])
  );
});

test('splits reject duplicate members and non-positive totals', () => {
  assert.throws(() =>
    validateAndComputeExactSplits(1000, [
      { memberId: 'a', shareMinor: 500 },
      { memberId: 'a', shareMinor: 500 },
    ])
  );
  assert.throws(() => validateAndComputeExactSplits(0, [{ memberId: 'a', shareMinor: 0 }]));
  assert.throws(() => validateAndComputePercentSplits(-100, [{ memberId: 'a', percent: 100 }]));
  // Equal split de-duplicates instead of giving one member two shares.
  const eq = computeEqualSplits(100, ['a', 'b', 'a']);
  assert.deepEqual(
    eq.map((s) => [s.memberId, s.shareMinor]),
    [
      ['a', 50],
      ['b', 50],
    ]
  );
});

test('assertSplitsMatchTotal guards persisted split expenses', () => {
  assert.doesNotThrow(() =>
    assertSplitsMatchTotal(100, [
      { memberId: 'a', shareMinor: 60 },
      { memberId: 'b', shareMinor: 40 },
    ])
  );
  assert.throws(() => assertSplitsMatchTotal(100, [{ memberId: 'a', shareMinor: 90 }]));
  assert.throws(() => assertSplitsMatchTotal(100, [{ memberId: 'a', shareMinor: 100.5 }]));
  assert.throws(() => assertSplitsMatchTotal(100, []));
});

// ---------- balances / claimed placeholders ----------

function aliasGroup(): GroupDoc {
  // u2 was added directly AND an older placeholder ph_b was later linked to u2.
  return {
    id: 'g1',
    name: 'Trip',
    type: 'group',
    currency: 'INR',
    createdBy: 'u1',
    members: {
      u1: { name: 'Alice', uid: 'u1', isPlaceholder: false },
      ph_b: { name: 'Bob (old)', uid: 'u2', email: 'bob@x.com', isPlaceholder: false },
      u2: { name: 'Bob', uid: 'u2', email: 'bob@x.com', isPlaceholder: false },
    },
    memberUids: ['u1', 'u2'],
    pendingEmails: [],
  };
}

function exp(id: string, paidBy: string, total: number, ids: string[]): SplitExpenseDoc {
  return {
    id,
    description: id,
    totalMinor: total,
    category: 'food_dining',
    date: '2026-12-10',
    paidBy,
    splitType: 'equal',
    splits: computeEqualSplits(total, ids),
    createdBy: 'u1',
  };
}

test('balances merge a claimed placeholder with the same user\'s direct entry', () => {
  const group = aliasGroup();
  const expenses = [exp('e1', 'u1', 1000, ['u1', 'ph_b']), exp('e2', 'u2', 600, ['u1', 'u2'])];
  const balances = computeGroupBalances(group.members, expenses, []);
  // Bob owes 500 (as ph_b) and is owed 300 (as u2) => net -200 on one row.
  assert.equal(balances.u2, -200);
  assert.equal(balances.ph_b, 0);
  assert.equal(balances.u1, 200);
  assert.equal(
    Object.values(balances).reduce((a, b) => a + b, 0),
    0
  );
  const debts = simplifyDebts(balances);
  assert.deepEqual(debts, [{ fromMemberId: 'u2', toMemberId: 'u1', amountMinor: 200 }]);
  assert.deepEqual(getUserMemberIds(group, 'u2'), ['u2', 'ph_b']);
});

test('settlement direction: from pays to, clearing the debt', () => {
  const group = aliasGroup();
  const expenses = [exp('e1', 'u1', 1000, ['u1', 'ph_b'])];
  const balances = computeGroupBalances(group.members, expenses, [
    {
      id: 's1',
      fromMemberId: 'ph_b',
      toMemberId: 'u1',
      amountMinor: 500,
      date: '2026-12-11',
      createdBy: 'u2',
    },
  ]);
  assert.equal(balances.u1, 0);
  assert.equal(balances.u2, 0);
  assert.deepEqual(simplifyDebts(balances), []);
});

test('dashboard sums the user\'s share across all of their member ids', () => {
  const group = aliasGroup();
  const unified = buildUnifiedExpenses(
    [],
    [group],
    { g1: [exp('e1', 'u1', 900, ['u1', 'ph_b', 'u2'])] },
    'u2',
    'INR'
  );
  assert.equal(unified.length, 1);
  assert.equal(unified[0].amountMinor, 600);
});

test('dashboard ignores splits the user paid for but is not a participant in', () => {
  const group = aliasGroup();
  const unified = buildUnifiedExpenses(
    [],
    [group],
    { g1: [exp('e1', 'u2', 900, ['u1'])] },
    'u2',
    'INR'
  );
  assert.equal(unified.length, 0);
});

test('category pie ignores a stale breakdown that no longer matches the amount', () => {
  const entry: UnifiedExpenseEntry = {
    id: 'p1',
    kind: 'personal',
    title: 'Edited scan',
    amountMinor: 5000,
    category: 'shopping',
    date: '2026-12-01',
    currency: 'INR',
    breakdown: [
      { category: 'groceries', amountMinor: 6000 },
      { category: 'food_dining', amountMinor: 4000 },
    ],
  };
  const pie = computeCategoryPie([entry]);
  assert.equal(pie.length, 1);
  assert.equal(pie[0].category, 'shopping');
  assert.equal(pie[0].amountMinor, 5000);

  const fresh = { ...entry, amountMinor: 10000 };
  const pie2 = computeCategoryPie([fresh]);
  assert.equal(pie2.reduce((s, p) => s + p.amountMinor, 0), 10000);
  assert.equal(pie2.length, 2);
});

// ---------- subscriptions ----------

test('monthly roll-forward from a month-end anchor does not drift to the 28th', () => {
  assert.equal(rollForwardRenewalDate('2026-01-31', 'monthly', '2026-03-15'), '2026-03-31');
  assert.equal(rollForwardRenewalDate('2026-01-31', 'monthly', '2026-02-10'), '2026-02-28');
  assert.equal(rollForwardRenewalDate('2026-01-31', 'monthly', '2026-04-30'), '2026-04-30');
  assert.equal(rollForwardRenewalDate('2026-01-31', 'monthly', '2026-05-01'), '2026-05-31');
  assert.equal(rollForwardRenewalDate('2025-11-30', 'quarterly', '2026-03-01'), '2026-05-30');
});

test('yearly roll-forward keeps Feb 29 in leap years', () => {
  assert.equal(rollForwardRenewalDate('2024-02-29', 'yearly', '2025-01-01'), '2025-02-28');
  assert.equal(rollForwardRenewalDate('2024-02-29', 'yearly', '2028-01-01'), '2028-02-29');
});

test('weekly roll-forward works for very old dates (no 240-iteration cap)', () => {
  // 2020-01-01 is a Wednesday; ~7 years of weekly cycles is > 240 steps.
  const next = rollForwardRenewalDate('2020-01-01', 'weekly', '2026-12-12');
  assert.equal(next, '2026-12-16');
  // On-the-day renewals are not advanced.
  assert.equal(rollForwardRenewalDate('2026-12-12', 'weekly', '2026-12-12'), '2026-12-12');
  assert.equal(rollForwardRenewalDate('2026-12-05', 'weekly', '2026-12-12'), '2026-12-12');
});

// ---------- reminders ----------

test('parseReminderTime keeps midnight and rejects garbage', () => {
  assert.deepEqual(parseReminderTime('00:30'), { hour: 0, minute: 30 });
  assert.deepEqual(parseReminderTime('23:59'), { hour: 23, minute: 59 });
  assert.deepEqual(parseReminderTime('24:00'), { hour: 9, minute: 0 });
  assert.deepEqual(parseReminderTime('nope'), { hour: 9, minute: 0 });
});

test('computeReminderTrigger falls back to a later lead time instead of skipping', () => {
  const now = new Date(2026, 11, 12, 10, 0, 0); // 12 Dec 2026 10:00 local
  // Renewal on 14 Dec with a 3-day lead: 11 Dec has passed, 12 Dec 09:00 has passed,
  // so the reminder goes out 13 Dec 09:00 (1 day before).
  const t = computeReminderTrigger('2026-12-14', 3, '09:00', now);
  assert.ok(t);
  assert.equal(t.daysBefore, 1);
  assert.equal(t.date.getDate(), 13);
  assert.equal(t.date.getHours(), 9);

  const midnight = computeReminderTrigger('2026-12-20', 2, '00:15', now);
  assert.ok(midnight);
  assert.equal(midnight.date.getHours(), 0);
  assert.equal(midnight.date.getMinutes(), 15);
  assert.equal(midnight.daysBefore, 2);

  assert.equal(computeReminderTrigger('2026-12-12', 0, '09:00', now), null);
  assert.equal(computeReminderTrigger('not-a-date', 1, '09:00', now), null);
});

// ---------- dates ----------

test('custom period with end before start is swapped, not empty', () => {
  const r = getPeriodRange('custom', '2026-12-10', '2026-12-01');
  assert.equal(r.start, '2026-12-01');
  assert.equal(r.end, '2026-12-10');
  assert.equal(r.prevEnd, '2026-11-30');
  assert.equal(r.prevStart, '2026-11-21');
});

test('subscription totals skip expired fixed-term plans', () => {
  const base = {
    amountMinor: 1000,
    cycle: 'monthly' as const,
    category: 'subscriptions' as const,
    status: 'active' as const,
  };
  const totals = computeSubscriptionTotals(
    [
      { ...base, id: 'a', name: 'Auto', autoRenew: true, nextRenewalDate: '2026-12-01' },
      { ...base, id: 'b', name: 'Expired', autoRenew: false, nextRenewalDate: '2026-12-01' },
      { ...base, id: 'c', name: 'Ends soon', autoRenew: false, nextRenewalDate: '2026-12-20' },
    ],
    '2026-12-12'
  );
  assert.equal(totals.activeCount, 2);
  assert.equal(totals.monthlyTotalMinor, 2000);
  assert.equal(isSubscriptionExpired({ autoRenew: false, nextRenewalDate: '2026-12-11' }, '2026-12-12'), true);
  assert.equal(isSubscriptionExpired({ autoRenew: false, nextRenewalDate: '2026-12-12' }, '2026-12-12'), false);
});
