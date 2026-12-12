import {
  Unsubscribe,
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { todayISO } from '../lib/dates';
import { withDeletedUndefined } from './firestoreUtils';
import { rollForwardRenewalDate } from '../lib/subscriptions';
import { SubscriptionDoc } from '../types';
import { db } from './firebase';

export function subscribeSubscriptions(
  uid: string,
  onUpdate: (subs: SubscriptionDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users', uid, 'subscriptions'),
    orderBy('nextRenewalDate', 'asc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: SubscriptionDoc[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SubscriptionDoc, 'id'>),
      }));
      onUpdate(list);
    },
    (error) => onError?.(error)
  );
}

export async function addSubscription(
  uid: string,
  data: Omit<SubscriptionDoc, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const clean: Record<string, unknown> = {
    name: data.name,
    amountMinor: data.amountMinor,
    cycle: data.cycle,
    nextRenewalDate: data.nextRenewalDate,
    renewalAnchorDate: data.renewalAnchorDate ?? data.nextRenewalDate,
    autoRenew: data.autoRenew,
    category: data.category,
    status: data.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (data.notes) clean.notes = data.notes;
  const ref = await addDoc(collection(db, 'users', uid, 'subscriptions'), clean);
  return ref.id;
}

export async function updateSubscription(
  uid: string,
  id: string,
  data: Partial<Omit<SubscriptionDoc, 'id' | 'createdAt'>>
): Promise<void> {
  const patch: Record<string, unknown> = { ...withDeletedUndefined(data) };
  // A renewal date set explicitly (edit screen) re-anchors the series, unless the
  // caller supplies the anchor itself (internal roll-forward keeps the old anchor).
  if (data.nextRenewalDate && !('renewalAnchorDate' in data)) {
    patch.renewalAnchorDate = data.nextRenewalDate;
  }
  patch.updatedAt = serverTimestamp();
  await updateDoc(doc(db, 'users', uid, 'subscriptions', id), patch);
}

export async function deleteSubscription(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'subscriptions', id));
}

/** The anchor is only usable if it is not after the current renewal date. */
function pickRenewalAnchor(sub: SubscriptionDoc): string {
  const anchor = sub.renewalAnchorDate;
  return anchor && /^\d{4}-\d{2}-\d{2}$/.test(anchor) && anchor <= sub.nextRenewalDate
    ? anchor
    : sub.nextRenewalDate;
}

export async function rollForwardPastDueSubscriptions(
  uid: string,
  subscriptions: SubscriptionDoc[]
): Promise<void> {
  const today = todayISO();
  // Issue all writes together: awaiting each one serially stalls while offline
  // (updateDoc only resolves on server ack), so later subs would never be rolled.
  const writes: Promise<void>[] = [];
  for (const sub of subscriptions) {
    if (sub.status === 'active' && sub.autoRenew && sub.nextRenewalDate < today) {
      const anchor = pickRenewalAnchor(sub);
      const nextDate = rollForwardRenewalDate(anchor, sub.cycle, today);
      if (nextDate !== sub.nextRenewalDate) {
        writes.push(
          updateSubscription(uid, sub.id, {
            nextRenewalDate: nextDate,
            renewalAnchorDate: anchor,
          })
        );
      }
    }
  }
  await Promise.all(writes);
}
