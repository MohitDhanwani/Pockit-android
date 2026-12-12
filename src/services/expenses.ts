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
import { PersonalExpense } from '../types';
import { db } from './firebase';
import { stripUndefinedDeep, withDeletedUndefined } from './firestoreUtils';

export function subscribePersonalExpenses(
  uid: string,
  onUpdate: (expenses: PersonalExpense[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users', uid, 'expenses'),
    orderBy('date', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: PersonalExpense[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PersonalExpense, 'id'>),
      }));
      onUpdate(list);
    },
    (error) => onError?.(error)
  );
}

export async function addPersonalExpense(
  uid: string,
  data: Omit<PersonalExpense, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const clean: Record<string, unknown> = {
    title: data.title,
    amountMinor: data.amountMinor,
    category: data.category,
    date: data.date,
    source: data.source,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (data.note) clean.note = data.note;
  if (data.merchant) clean.merchant = data.merchant;
  if (data.items) clean.items = stripUndefinedDeep(data.items);
  if (data.breakdown) clean.breakdown = stripUndefinedDeep(data.breakdown);

  const ref = await addDoc(collection(db, 'users', uid, 'expenses'), clean);
  return ref.id;
}

export async function updatePersonalExpense(
  uid: string,
  id: string,
  data: Partial<Omit<PersonalExpense, 'id' | 'createdAt'>>
): Promise<void> {
  const ref = doc(db, 'users', uid, 'expenses', id);
  await updateDoc(ref, {
    ...withDeletedUndefined(data),
    updatedAt: serverTimestamp(),
  });
}

export async function deletePersonalExpense(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'expenses', id));
}
