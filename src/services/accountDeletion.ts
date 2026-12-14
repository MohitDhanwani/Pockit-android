import {
  DocumentSnapshot,
  arrayRemove,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { planGroupDeletion } from '../lib/accountDeletion';
import { GroupDoc } from '../types';
import { db } from './firebase';
import { deleteGroup } from './groups';

const BATCH_LIMIT = 450;

/**
 * Deletes everything that identifies the user, from the app (no server needed).
 * Groups go first: they need the newer database rules, so if those aren't deployed
 * this fails before any personal data is gone.
 */
export async function deleteUserData(uid: string, emailLower: string): Promise<void> {
  const groupSnaps = new Map<string, DocumentSnapshot>();
  for (const snap of (await getDocs(query(collection(db, 'groups'), where('memberUids', 'array-contains', uid)))).docs) {
    groupSnaps.set(snap.id, snap);
  }
  if (emailLower) {
    const invited = await getDocs(
      query(collection(db, 'groups'), where('pendingEmails', 'array-contains', emailLower))
    );
    for (const snap of invited.docs) if (!groupSnaps.has(snap.id)) groupSnaps.set(snap.id, snap);
  }

  for (const snap of groupSnaps.values()) {
    const group = snap.data() as Omit<GroupDoc, 'id'>;
    const step = planGroupDeletion(group, uid, emailLower);
    if (step.kind === 'delete') {
      await deleteGroup(snap.id);
      continue;
    }
    const updates: Record<string, unknown> = {};
    for (const [id, member] of Object.entries(step.members)) updates[`members.${id}`] = member;
    if (step.removeUid) updates.memberUids = arrayRemove(uid);
    if (step.removeEmail) updates.pendingEmails = arrayRemove(emailLower);
    if (step.newOwner) updates.createdBy = step.newOwner;
    if (Object.keys(updates).length > 0) await updateDoc(snap.ref, updates);
  }

  for (const sub of ['expenses', 'subscriptions']) {
    const docs = (await getDocs(collection(db, 'users', uid, sub))).docs;
    for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      for (const d of docs.slice(i, i + BATCH_LIMIT)) batch.delete(d.ref);
      await batch.commit();
    }
  }

  await deleteDoc(doc(db, 'feedback', uid));
  if (emailLower) await deleteDoc(doc(db, 'userLookup', emailLower));
  await deleteDoc(doc(db, 'users', uid));
}
