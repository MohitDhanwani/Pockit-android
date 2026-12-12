/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FEEDBACK_AFTER_ACTIVE_MS,
  FEEDBACK_SNOOZE_MS,
  REFERRAL_CODE_LENGTH,
  buildShareMessage,
  canRedeemReferral,
  generateReferralCode,
  isValidReferralCodeFormat,
  normalizeReferralCode,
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

// ---------- referral codes ----------

test('referral code uses name prefix and a fixed length from the safe alphabet', () => {
  let i = 0;
  const seq = [0.1, 0.5, 0.9, 0.3];
  const code = generateReferralCode('Mohit Dhanwani', () => seq[i++ % seq.length]);
  assert.equal(code.length, REFERRAL_CODE_LENGTH);
  assert.ok(code.startsWith('MHT') || code.startsWith('MOH'), code);
  assert.ok(isValidReferralCodeFormat(code), code);
  assert.ok(!/[01OIL]/.test(code.slice(4)), 'random tail avoids look-alike characters');
});

test('referral code works for names with no usable letters', () => {
  const code = generateReferralCode('😀 123');
  assert.equal(code.length, REFERRAL_CODE_LENGTH);
  assert.ok(isValidReferralCodeFormat(code));
});

test('typed codes are normalised before lookup', () => {
  assert.equal(normalizeReferralCode(' mhtk-7k3p '), 'MHTK7K3P');
  assert.equal(isValidReferralCodeFormat(normalizeReferralCode('mhtk 7k3p')), true);
  assert.equal(isValidReferralCodeFormat('SHORT'), false);
});

test('only new accounts can redeem, and only once', () => {
  const now = Date.UTC(2026, 11, 12);
  const day = 86_400_000;
  assert.equal(canRedeemReferral({ accountCreatedAtMs: now - 2 * day, nowMs: now, alreadyRedeemed: false }), true);
  assert.equal(canRedeemReferral({ accountCreatedAtMs: now - 30 * day, nowMs: now, alreadyRedeemed: false }), false);
  assert.equal(canRedeemReferral({ accountCreatedAtMs: now, nowMs: now, alreadyRedeemed: true }), false);
  assert.equal(canRedeemReferral({ accountCreatedAtMs: null, nowMs: now, alreadyRedeemed: false }), true);
});

test('share message carries the code and download link', () => {
  const msg = buildShareMessage({ name: 'Mohit D', code: 'MOHI7K3P', url: 'https://x.test/app' });
  assert.match(msg, /Mohit invited you/);
  assert.match(msg, /MOHI7K3P/);
  assert.match(msg, /https:\/\/x\.test\/app/);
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
