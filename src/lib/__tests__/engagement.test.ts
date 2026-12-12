/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FEEDBACK_AFTER_ACTIVE_MS,
  FEEDBACK_SNOOZE_MS,
  resolveAppAccess,
  shouldPromptFeedback,
} from '../engagement';

// ---------- pause switch ----------

test('app is open when not paused', () => {
  assert.equal(
    resolveAppAccess({ signedIn: true, paused: false, adminChecked: true, isAdmin: false }),
    'open'
  );
});

test('paused app blocks signed-in non-admins', () => {
  assert.equal(
    resolveAppAccess({ signedIn: true, paused: true, adminChecked: true, isAdmin: false }),
    'paused'
  );
});

test('admin keeps full access while paused (never sees the pause screen)', () => {
  assert.equal(
    resolveAppAccess({ signedIn: true, paused: true, adminChecked: true, isAdmin: true }),
    'admin_override'
  );
});

test('pause screen is not shown before the admin check finishes (no flash for admin)', () => {
  assert.equal(
    resolveAppAccess({ signedIn: true, paused: true, adminChecked: false, isAdmin: false }),
    'open'
  );
});

test('signed-out users always reach login while paused, so the admin can sign in', () => {
  assert.equal(
    resolveAppAccess({ signedIn: false, paused: true, adminChecked: true, isAdmin: false }),
    'open'
  );
});

// ---------- feedback prompt ----------

test('feedback prompt waits for enough active use', () => {
  const now = Date.now();
  assert.equal(shouldPromptFeedback({ activeMs: 30_000, nowMs: now, state: undefined }), false);
  assert.equal(
    shouldPromptFeedback({ activeMs: FEEDBACK_AFTER_ACTIVE_MS, nowMs: now, state: undefined }),
    true
  );
});

test('feedback is never re-asked after submitting', () => {
  assert.equal(
    shouldPromptFeedback({ activeMs: 1e9, nowMs: Date.now(), state: { status: 'submitted' } }),
    false
  );
});

test('"maybe later" snoozes, then asks once more, then stops', () => {
  const t0 = Date.UTC(2026, 11, 1);
  const once = { status: 'dismissed' as const, dismissCount: 1, lastDismissedAt: t0 };
  assert.equal(shouldPromptFeedback({ activeMs: 1e9, nowMs: t0 + 1000, state: once }), false);
  assert.equal(
    shouldPromptFeedback({ activeMs: 1e9, nowMs: t0 + FEEDBACK_SNOOZE_MS, state: once }),
    true
  );
  const twice = { ...once, dismissCount: 2 };
  assert.equal(
    shouldPromptFeedback({ activeMs: 1e9, nowMs: t0 + 10 * FEEDBACK_SNOOZE_MS, state: twice }),
    false
  );
});
