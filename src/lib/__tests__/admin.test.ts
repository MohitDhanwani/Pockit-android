/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createHash } from 'node:crypto';
import {
  hashAdminEmail as hashForRules,
  parseAdminEmails as parseForRules,
  renderAdminBlock,
  syncRules,
} from '../../../scripts/sync-admin-rules.mjs';
import { hashAdminEmail, isAdminEmail, parseAdminEmails, parseAdminHashes } from '../admin';
import { sha256Hex } from '../sha256';

const SAMPLES = [
  '',
  'Owner@Example.com',
  ' a@x.com, b@y.io ;c@z.co  a@x.com',
  "bad, evil'@x.com, no-at.com, ok@site.in",
];

test('admin emails are parsed lower-case, de-duplicated, invalid ones dropped', () => {
  assert.deepEqual(parseAdminEmails(' A@x.com, b@y.io ;c@z.co  a@x.com'), [
    'a@x.com',
    'b@y.io',
    'c@z.co',
  ]);
  assert.deepEqual(parseAdminEmails("bad, evil'@x.com, ok@site.in"), ['ok@site.in']);
  assert.deepEqual(parseAdminEmails(undefined), []);
});

test('app and rules script parse the env value identically', () => {
  for (const raw of SAMPLES) assert.deepEqual(parseForRules(raw), parseAdminEmails(raw), raw);
});

test('pure-JS SHA-256 matches Node crypto', () => {
  for (const t of ['', 'abc', 'owner@example.com', 'pockit-admin:ünïcødé@exämple.in', 'x'.repeat(130)]) {
    assert.equal(sha256Hex(t), createHash('sha256').update(t).digest('hex'), t);
  }
});

test('app and rules script hash admin emails identically', () => {
  for (const e of ['owner@example.com', ' Owner@Example.com ']) assert.equal(hashAdminEmail(e), hashForRules(e));
});

test('the app keeps only well-formed hashes', () => {
  const h = hashAdminEmail('owner@example.com');
  assert.deepEqual(parseAdminHashes(` ${h.toUpperCase()}, nope, ${h}`), [h]);
  assert.deepEqual(parseAdminHashes(undefined), []);
});

test('admin check is case-insensitive and rejects missing emails', () => {
  const admins = parseAdminHashes(hashAdminEmail('owner@example.com'));
  assert.equal(isAdminEmail('Owner@Example.com ', admins), true);
  assert.equal(isAdminEmail('someone@example.com', admins), false);
  assert.equal(isAdminEmail(null, admins), false);
  assert.equal(isAdminEmail('owner@example.com', []), false);
});

test('rules sync writes the env list into the marked block and is idempotent', () => {
  const rules = readFileSync(new URL('../../../firestore.rules', import.meta.url), 'utf8');
  const once = syncRules(rules, ['owner@example.com', 'ops@example.com']);
  assert.match(once, /function adminEmails\(\) \{ return \['owner@example\.com', 'ops@example\.com'\]; \}/);
  assert.equal(syncRules(once, ['owner@example.com', 'ops@example.com']), once);
  assert.match(once, /function isAdmin\(\) \{ return verifiedEmail\(\) && myEmail\(\) in adminEmails\(\); \}/);
  assert.equal((once.match(/ADMIN_EMAILS:BEGIN/g) ?? []).length, 1);
});

test('empty admin list renders a valid empty rules list', () => {
  assert.match(renderAdminBlock([]), /return \[\];/);
});
