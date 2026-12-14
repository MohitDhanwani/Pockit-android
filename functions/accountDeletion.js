import { FieldValue } from 'firebase-admin/firestore';

export const DELETED_NAME = 'Deleted user';

/**
 * Removes everything that identifies the user. In groups other people still use, the
 * member entry stays (so their balances stay correct) but becomes an anonymous
 * "Deleted user" placeholder with no uid or email.
 */
export async function deleteUserData(db, uid, email) {
  const memberOf = await db.collection('groups').where('memberUids', 'array-contains', uid).get();
  for (const snap of memberOf.docs) await leaveGroup(db, snap, uid, email);

  if (email) {
    const invited = await db.collection('groups').where('pendingEmails', 'array-contains', email).get();
    for (const snap of invited.docs) {
      if ((snap.get('memberUids') ?? []).includes(uid)) continue; // handled above
      await snap.ref.update(anonymiseUpdates(snap.data(), uid, email));
    }
  }

  // users/{uid} with its expenses and subscriptions.
  await db.recursiveDelete(db.doc(`users/${uid}`));
  await db.doc(`feedback/${uid}`).delete();
  await db.doc(`scanUsage/${uid}`).delete();
  if (email) {
    const lookup = db.doc(`userLookup/${email}`);
    const snap = await lookup.get();
    if (snap.exists && snap.get('uid') === uid) await lookup.delete();
  }
}

async function leaveGroup(db, snap, uid, email) {
  const data = snap.data();
  const others = (data.memberUids ?? []).filter((u) => u !== uid);
  if (others.length === 0) {
    // Nobody else can see this group: remove it with its expenses and settlements.
    await db.recursiveDelete(snap.ref);
    return;
  }
  const updates = anonymiseUpdates(data, uid, email);
  updates.memberUids = FieldValue.arrayRemove(uid);
  // Someone must still be able to delete the group.
  if (data.createdBy === uid) updates.createdBy = others[0];
  await snap.ref.update(updates);
}

/** Exported for tests. */
export function anonymiseUpdates(data, uid, email) {
  const updates = {};
  for (const [id, member] of Object.entries(data.members ?? {})) {
    const isMe = member.uid === uid || (!!email && member.email?.toLowerCase() === email);
    if (isMe) updates[`members.${id}`] = { name: DELETED_NAME, isPlaceholder: true };
  }
  if (email && (data.pendingEmails ?? []).includes(email)) {
    updates.pendingEmails = FieldValue.arrayRemove(email);
  }
  return updates;
}
