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
  await updateDoc(doc(db, 'users', uid, 'subscriptions', id), {
    ...data,
    updatedAt: serverTimestamp(),
  } as Record<string, unknown>);
}

export async function deleteSubscription(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'subscriptions', id));
}

export async function rollForwardPastDueSubscriptions(
  uid: string,
  subscriptions: SubscriptionDoc[]
): Promise<void> {
  const today = todayISO();
  for (const sub of subscriptions) {
    if (sub.status === 'active' && sub.autoRenew && sub.nextRenewalDate < today) {
      const nextDate = rollForwardRenewalDate(sub.nextRenewalDate, sub.cycle, today);
      if (nextDate !== sub.nextRenewalDate) {
        await updateSubscription(uid, sub.id, { nextRenewalDate: nextDate });
      }
    }
  }
}
