import {
  Unsubscribe,
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  GroupDoc,
  GroupMember,
  GroupType,
  SettlementDoc,
  SplitExpenseDoc,
  UserLookupDoc,
} from '../types';
import { db } from './firebase';

function makePlaceholderId(): string {
  return `ph_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

export async function lookupUserByEmail(email: string): Promise<UserLookupDoc | null> {
  const emailLower = email.trim().toLowerCase();
  if (!emailLower) return null;
  const snap = await getDoc(doc(db, 'userLookup', emailLower));
  if (!snap.exists()) return null;
  return snap.data() as UserLookupDoc;
}

export function subscribeGroups(
  uid: string,
  onUpdate: (groups: GroupDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'groups'),
    where('memberUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: GroupDoc[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GroupDoc, 'id'>),
      }));
      onUpdate(list);
    },
    (error) => onError?.(error)
  );
}

export function subscribeGroupDetails(
  groupId: string,
  onExpenses: (expenses: SplitExpenseDoc[]) => void,
  onSettlements: (settlements: SettlementDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const expQ = query(
    collection(db, 'groups', groupId, 'splitExpenses'),
    orderBy('date', 'desc')
  );
  const setQ = query(
    collection(db, 'groups', groupId, 'settlements'),
    orderBy('date', 'desc')
  );

  const unsubExp = onSnapshot(
    expQ,
    (snap) => {
      onExpenses(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SplitExpenseDoc, 'id'>),
        }))
      );
    },
    (err) => onError?.(err)
  );

  const unsubSet = onSnapshot(
    setQ,
    (snap) => {
      onSettlements(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SettlementDoc, 'id'>),
        }))
      );
    },
    (err) => onError?.(err)
  );

  return () => {
    unsubExp();
    unsubSet();
  };
}

export interface NewMemberInput {
  name: string;
  email?: string;
}

export async function createGroup(params: {
  name: string;
  type: GroupType;
  currency: string;
  createdBy: string;
  creatorName: string;
  creatorEmail: string;
  membersInput: NewMemberInput[];
}): Promise<string> {
  const members: Record<string, GroupMember> = {
    [params.createdBy]: {
      name: params.creatorName,
      uid: params.createdBy,
      email: params.creatorEmail.toLowerCase(),
      isPlaceholder: false,
    },
  };
  const memberUids = new Set<string>([params.createdBy]);
  const pendingEmails = new Set<string>();

  for (const input of params.membersInput) {
    const emailLower = input.email?.trim().toLowerCase();
    if (emailLower) {
      if (emailLower === params.creatorEmail.toLowerCase()) continue;
      const existing = await lookupUserByEmail(emailLower);
      if (existing) {
        members[existing.uid] = {
          name: existing.displayName || input.name.trim() || emailLower,
          uid: existing.uid,
          email: emailLower,
          isPlaceholder: false,
        };
        memberUids.add(existing.uid);
      } else {
        const phId = makePlaceholderId();
        members[phId] = {
          name: input.name.trim() || emailLower.split('@')[0],
          email: emailLower,
          isPlaceholder: true,
        };
        pendingEmails.add(emailLower);
      }
    } else if (input.name.trim()) {
      const phId = makePlaceholderId();
      members[phId] = {
        name: input.name.trim(),
        isPlaceholder: true,
      };
    }
  }

  const ref = await addDoc(collection(db, 'groups'), {
    name: params.name.trim(),
    type: params.type,
    currency: params.currency,
    createdBy: params.createdBy,
    members,
    memberUids: Array.from(memberUids),
    pendingEmails: Array.from(pendingEmails),
    createdAt: serverTimestamp(),
  });

  return ref.id;
}

export async function addMemberToGroup(
  groupId: string,
  input: NewMemberInput
): Promise<void> {
  const emailLower = input.email?.trim().toLowerCase();
  const groupRef = doc(db, 'groups', groupId);

  if (emailLower) {
    const existing = await lookupUserByEmail(emailLower);
    if (existing) {
      await updateDoc(groupRef, {
        [`members.${existing.uid}`]: {
          name: existing.displayName || input.name.trim() || emailLower,
          uid: existing.uid,
          email: emailLower,
          isPlaceholder: false,
        },
        memberUids: arrayUnion(existing.uid),
      });
    } else {
      const phId = makePlaceholderId();
      await updateDoc(groupRef, {
        [`members.${phId}`]: {
          name: input.name.trim() || emailLower.split('@')[0],
          email: emailLower,
          isPlaceholder: true,
        },
        pendingEmails: arrayUnion(emailLower),
      });
    }
  } else if (input.name.trim()) {
    const phId = makePlaceholderId();
    await updateDoc(groupRef, {
      [`members.${phId}`]: {
        name: input.name.trim(),
        isPlaceholder: true,
      },
    });
  }
}

export async function updatePlaceholderMember(
  groupId: string,
  memberId: string,
  updates: { name: string; email?: string }
): Promise<void> {
  const groupRef = doc(db, 'groups', groupId);
  const emailLower = updates.email?.trim().toLowerCase();
  const patch: Record<string, unknown> = {
    [`members.${memberId}.name`]: updates.name.trim(),
  };

  if (emailLower) {
    const existing = await lookupUserByEmail(emailLower);
    if (existing) {
      patch[`members.${memberId}.uid`] = existing.uid;
      patch[`members.${memberId}.email`] = emailLower;
      patch[`members.${memberId}.isPlaceholder`] = false;
      patch.memberUids = arrayUnion(existing.uid);
    } else {
      patch[`members.${memberId}.email`] = emailLower;
      patch.pendingEmails = arrayUnion(emailLower);
    }
  }

  await updateDoc(groupRef, patch);
}

export async function addSplitExpense(
  groupId: string,
  data: Omit<SplitExpenseDoc, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const clean: Record<string, unknown> = {
    description: data.description,
    totalMinor: data.totalMinor,
    category: data.category,
    date: data.date,
    paidBy: data.paidBy,
    splitType: data.splitType,
    splits: data.splits,
    createdBy: data.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (data.note) clean.note = data.note;
  if (data.merchant) clean.merchant = data.merchant;
  const ref = await addDoc(collection(db, 'groups', groupId, 'splitExpenses'), clean);
  return ref.id;
}

export async function updateSplitExpense(
  groupId: string,
  expenseId: string,
  data: Partial<Omit<SplitExpenseDoc, 'id' | 'createdAt'>>
): Promise<void> {
  await updateDoc(doc(db, 'groups', groupId, 'splitExpenses', expenseId), {
    ...data,
    updatedAt: serverTimestamp(),
  } as Record<string, unknown>);
}

export async function deleteSplitExpense(groupId: string, expenseId: string): Promise<void> {
  await deleteDoc(doc(db, 'groups', groupId, 'splitExpenses', expenseId));
}

export async function addSettlement(
  groupId: string,
  data: Omit<SettlementDoc, 'id' | 'createdAt'>
): Promise<string> {
  const clean: Record<string, unknown> = {
    fromMemberId: data.fromMemberId,
    toMemberId: data.toMemberId,
    amountMinor: data.amountMinor,
    date: data.date,
    createdBy: data.createdBy,
    createdAt: serverTimestamp(),
  };
  if (data.note) clean.note = data.note;
  const ref = await addDoc(collection(db, 'groups', groupId, 'settlements'), clean);
  return ref.id;
}

export async function deleteSettlement(groupId: string, settlementId: string): Promise<void> {
  await deleteDoc(doc(db, 'groups', groupId, 'settlements', settlementId));
}

export async function deleteGroup(groupId: string): Promise<void> {
  const expSnaps = await getDocs(collection(db, 'groups', groupId, 'splitExpenses'));
  for (const d of expSnaps.docs) {
    await deleteDoc(d.ref);
  }
  const setSnaps = await getDocs(collection(db, 'groups', groupId, 'settlements'));
  for (const d of setSnaps.docs) {
    await deleteDoc(d.ref);
  }
  await deleteDoc(doc(db, 'groups', groupId));
}
