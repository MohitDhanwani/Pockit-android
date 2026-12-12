/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { monthCountNote, pickScanDate } from '../dates';

const TODAY = '2026-12-12';

test('a bill from this month keeps its printed date', () => {
  assert.deepEqual(pickScanDate('2026-12-05', TODAY), {
    date: '2026-12-05',
    billDate: '2026-12-05',
    usedToday: false,
  });
});

test('a bill from an earlier month is saved as today, so Spent goes up', () => {
  const r = pickScanDate('2026-11-28', TODAY);
  assert.equal(r.date, TODAY);
  assert.equal(r.usedToday, true);
  assert.equal(r.billDate, '2026-11-28', 'printed date stays available');
  assert.equal(pickScanDate('2025-12-05', TODAY).date, TODAY, 'same month, last year');
});

test('future or unreadable dates fall back to today', () => {
  assert.equal(pickScanDate('2026-12-20', TODAY).date, TODAY);
  assert.equal(pickScanDate('2027-01-02', TODAY).date, TODAY);
  assert.equal(pickScanDate(null, TODAY).date, TODAY);
  assert.equal(pickScanDate('12/05/2026', TODAY).date, TODAY);
});

test('dates outside this month say where they count', () => {
  assert.equal(monthCountNote('2026-12-01', TODAY), null);
  assert.equal(monthCountNote(TODAY, TODAY), null);
  assert.match(monthCountNote('2026-11-28', TODAY)!, /Nov 2026/);
  assert.match(monthCountNote('2026-12-25', TODAY)!, /Future/);
});
