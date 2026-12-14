/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DELETED_MEMBER_NAME, planGroupDeletion } from '../accountDeletion';

const base = { pendingEmails: [] as string[] };

test('a shared group I created keeps its expenses, loses me and gets a new owner', () => {
  const step = planGroupDeletion(
    {
      ...base,
      createdBy: 'u1',
      memberUids: ['u1', 'u2'],
      members: {
        me: { name: 'Mohit', uid: 'u1', email: 'm@x.com', isPlaceholder: false },
        a: { name: 'Asha', uid: 'u2', isPlaceholder: false },
      },
    },
    'u1',
    'm@x.com'
  );
  assert.equal(step.kind, 'leave');
  if (step.kind !== 'leave') return;
  assert.deepEqual(step.members, { me: { name: DELETED_MEMBER_NAME, isPlaceholder: true } });
  assert.equal(step.removeUid, true);
  assert.equal(step.newOwner, 'u2');
});

test('a group only I am in, that I created, is deleted', () => {
  const step = planGroupDeletion(
    { ...base, createdBy: 'u1', memberUids: ['u1'], members: { me: { name: 'M', uid: 'u1', isPlaceholder: false } } },
    'u1',
    ''
  );
  assert.equal(step.kind, 'delete');
});

test('someone else’s group keeps its owner', () => {
  const step = planGroupDeletion(
    { ...base, createdBy: 'u2', memberUids: ['u1', 'u2'], members: { me: { name: 'M', uid: 'u1', isPlaceholder: false } } },
    'u1',
    ''
  );
  assert.ok(step.kind === 'leave' && step.newOwner === undefined && step.removeUid);
});

test('a pending invite to my email is forgotten without joining', () => {
  const step = planGroupDeletion(
    {
      createdBy: 'u9',
      memberUids: ['u9'],
      members: { x: { name: 'Mohit', email: 'M@x.com', isPlaceholder: true } },
      pendingEmails: ['m@x.com'],
    },
    'u1',
    'm@x.com'
  );
  assert.equal(step.kind, 'leave');
  if (step.kind !== 'leave') return;
  assert.equal(step.removeUid, false);
  assert.equal(step.removeEmail, true);
  assert.deepEqual(step.members.x, { name: DELETED_MEMBER_NAME, isPlaceholder: true });
});
