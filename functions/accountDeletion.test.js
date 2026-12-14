import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DELETED_NAME, anonymiseUpdates, deleteUserData } from './accountDeletion.js';

/** Minimal in-memory stand-in for the Firestore calls deleteUserData makes. */
function fakeDb(groups, lookups = {}) {
  const log = { recursive: [], deleted: [], updates: {} };
  const groupSnap = (id) => ({
    ref: { path: `groups/${id}`, update: async (u) => (log.updates[id] = u) },
    data: () => groups[id],
    get: (f) => groups[id][f],
  });
  const db = {
    collection: () => ({
      where: (field, _op, value) => ({
        get: async () => ({
          docs: Object.keys(groups)
            .filter((id) => (groups[id][field] ?? []).includes(value))
            .map(groupSnap),
        }),
      }),
    }),
    doc: (path) => ({
      path,
      delete: async () => log.deleted.push(path),
      get: async () => {
        const data = lookups[path];
        return { exists: !!data, get: (f) => data?.[f] };
      },
    }),
    recursiveDelete: async (ref) => log.recursive.push(ref.path),
  };
  return { db, log };
}

test('my member entry becomes an anonymous placeholder', () => {
  const u = anonymiseUpdates(
    {
      members: {
        me: { name: 'Mohit', uid: 'u1', email: 'm@x.com', isPlaceholder: false },
        other: { name: 'Asha', uid: 'u2', isPlaceholder: false },
      },
      pendingEmails: [],
    },
    'u1',
    'm@x.com'
  );
  assert.deepEqual(u['members.me'], { name: DELETED_NAME, isPlaceholder: true });
  assert.equal(u['members.other'], undefined);
  assert.equal(u.pendingEmails, undefined);
});

test('a shared group keeps its expenses, loses me, and gets a new owner', async () => {
  const { db, log } = fakeDb({
    g1: {
      createdBy: 'u1',
      memberUids: ['u1', 'u2'],
      members: { me: { name: 'Mohit', uid: 'u1' }, a: { name: 'Asha', uid: 'u2' } },
      pendingEmails: [],
    },
  });
  await deleteUserData(db, 'u1', 'm@x.com');
  assert.equal(log.updates.g1.createdBy, 'u2');
  assert.ok(log.updates.g1.memberUids, 'removed from memberUids');
  assert.ok(!log.recursive.includes('groups/g1'), 'shared group is kept');
  assert.ok(log.recursive.includes('users/u1'));
  assert.ok(log.deleted.includes('feedback/u1'));
});

test('a group only I can see is deleted whole', async () => {
  const { db, log } = fakeDb({
    solo: { createdBy: 'u1', memberUids: ['u1'], members: { me: { uid: 'u1' } }, pendingEmails: [] },
  });
  await deleteUserData(db, 'u1', '');
  assert.ok(log.recursive.includes('groups/solo'));
});

test('a pending invite to my email is forgotten', async () => {
  const { db, log } = fakeDb(
    {
      g2: {
        createdBy: 'u9',
        memberUids: ['u9'],
        members: { x: { name: 'Mohit', email: 'm@x.com', isPlaceholder: true } },
        pendingEmails: ['m@x.com'],
      },
    },
    { 'userLookup/m@x.com': { uid: 'u1' } }
  );
  await deleteUserData(db, 'u1', 'm@x.com');
  assert.deepEqual(log.updates.g2['members.x'], { name: DELETED_NAME, isPlaceholder: true });
  assert.ok(log.updates.g2.pendingEmails);
  assert.ok(log.deleted.includes('userLookup/m@x.com'));
});
