/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { fixLineTotal, reconcileReceipt } from '../receipt';

// Sample GST bill: items 1560, service 78, CGST+SGST 81.90, discount 100,
// round off −0.90, grand total 1619 (all in paise).
const BILL = {
  itemsSumMinor: 156000,
  taxMinor: 8190,
  chargesMinor: 7800,
  discountMinor: 10000,
  roundOffMinor: -90,
  totalMinor: 161900,
  minorPerUnit: 100,
};

test('a printed negative round-off makes the bill add up exactly', () => {
  const r = reconcileReceipt(BILL);
  assert.equal(r.status, 'exact');
  assert.equal(r.totalMinor, 161900);
  assert.equal(8190 + 156000 + r.otherChargesMinor - r.discountMinor, r.totalMinor);
});

test('a round-off the model dropped (< ₹1) is folded in automatically', () => {
  const r = reconcileReceipt({ ...BILL, roundOffMinor: 0 });
  assert.equal(r.status, 'rounding');
  assert.equal(r.discountMinor, 10090);
  assert.equal(156000 + 8190 + r.otherChargesMinor - r.discountMinor, 161900);
});

test('a positive round-off goes to charges', () => {
  const r = reconcileReceipt({ ...BILL, discountMinor: 10180, roundOffMinor: 0 });
  assert.equal(r.status, 'rounding');
  assert.equal(r.otherChargesMinor, 7890);
});

test('a tax counted twice is flagged, not bent to fit', () => {
  // Seen live: service charge read as 118.95 (78 + one GST half).
  const r = reconcileReceipt({ ...BILL, chargesMinor: 11895 });
  assert.equal(r.status, 'mismatch');
  assert.equal(r.totalMinor, 161900, 'printed total is kept for the user to compare');
});

test('a misread or invisible total is flagged, not used to distort charges', () => {
  const r = reconcileReceipt({ ...BILL, totalMinor: 160800 });
  assert.equal(r.status, 'mismatch');
  assert.equal(r.otherChargesMinor, 7800);
});

test('no printed total: the computed total is used', () => {
  const r = reconcileReceipt({ ...BILL, totalMinor: 0 });
  assert.equal(r.status, 'exact');
  assert.equal(r.totalMinor, 161900);
});

test('zero-decimal currencies only absorb sub-unit gaps (none possible)', () => {
  const r = reconcileReceipt({
    itemsSumMinor: 1000,
    taxMinor: 0,
    chargesMinor: 0,
    discountMinor: 0,
    roundOffMinor: 0,
    totalMinor: 1001,
    minorPerUnit: 1,
  });
  assert.equal(r.status, 'mismatch');
});

test('rate typed into the amount column for qty > 1 is corrected to qty × rate', () => {
  assert.equal(fixLineTotal(4, 4500, 4500), 18000);
  assert.equal(fixLineTotal(4, 4500, 18000), 18000);
  assert.equal(fixLineTotal(1, 24000, 24000), 24000);
  assert.equal(fixLineTotal(2, null, 56000), 56000);
});
