/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { isUpdateRequired, parseBuildNumber } from '../appUpdate';
import { resolveAppAccess } from '../engagement';

test('build numbers parse from expo-application strings', () => {
  assert.equal(parseBuildNumber('114'), 114);
  assert.equal(parseBuildNumber(' 7 '), 7);
  assert.equal(parseBuildNumber(null), null);
  assert.equal(parseBuildNumber(''), null);
  assert.equal(parseBuildNumber('1.0.3'), null);
});

test('older builds must update; same or newer builds pass', () => {
  assert.equal(isUpdateRequired({ currentBuild: 4, minBuild: 5, isDevBuild: false }), true);
  assert.equal(isUpdateRequired({ currentBuild: 5, minBuild: 5, isDevBuild: false }), false);
  assert.equal(isUpdateRequired({ currentBuild: 6, minBuild: 5, isDevBuild: false }), false);
});

test('nobody is locked out by a missing or zero minimum, or an unknown build', () => {
  assert.equal(isUpdateRequired({ currentBuild: 4, minBuild: 0, isDevBuild: false }), false);
  assert.equal(isUpdateRequired({ currentBuild: 4, minBuild: undefined, isDevBuild: false }), false);
  assert.equal(isUpdateRequired({ currentBuild: null, minBuild: 9, isDevBuild: false }), false);
  assert.equal(isUpdateRequired({ currentBuild: 1, minBuild: 9, isDevBuild: true }), false);
});

const base = { signedIn: true, paused: false, adminChecked: true, isAdmin: false };

test('an outdated build is blocked, signed in or not', () => {
  assert.equal(resolveAppAccess({ ...base, updateRequired: true }), 'update_required');
  assert.equal(
    resolveAppAccess({ ...base, signedIn: false, adminChecked: false, updateRequired: true }),
    'update_required'
  );
});

test('the update screen wins over the pause screen', () => {
  assert.equal(resolveAppAccess({ ...base, paused: true, updateRequired: true }), 'update_required');
});

test('a signed-in admin is never blocked by the update requirement', () => {
  assert.equal(resolveAppAccess({ ...base, isAdmin: true, updateRequired: true }), 'open');
  assert.equal(
    resolveAppAccess({ ...base, isAdmin: true, paused: true, updateRequired: true }),
    'admin_override'
  );
});

test('up-to-date builds behave exactly as before', () => {
  assert.equal(resolveAppAccess({ ...base, updateRequired: false }), 'open');
  assert.equal(resolveAppAccess({ ...base, paused: true }), 'paused');
});
