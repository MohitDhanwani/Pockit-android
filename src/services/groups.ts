import {
  Unsubscribe,
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { assertSplitsMatchTotal } from '../lib/splits';
import {
  GroupDoc,
  GroupMember,
  GroupType,
  SettlementDoc,
  SplitExpenseDoc,
  UserLookupDoc,
} from '../types';
import { auth, db } from './firebase';
import { stripUndefinedDeep, withDeletedUndefined } from './firestoreUtils';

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
  const seenEmails = new Set<string>();

  for (const input of params.membersInput) {
    const emailLower = input.email?.trim().toLowerCase();
    if (emailLower) {
      if (emailLower === params.creatorEmail.trim().toLowerCase()) continue;
      // The same email entered twice would otherwise create two placeholders that
      // both get claimed by one user.
      if (seenEmails.has(emailLower)) continue;
      seenEmails.add(emailLower);
      const existing = await lookupUserByEmail(emailLower);
      if (existing && existing.uid === params.createdBy) continue;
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

async function getGroupMembers(groupId: string): Promise<Record<string, GroupMember>> {
  const snap = await getDoc(doc(db, 'groups', groupId));
  if (!snap.exists()) throw new Error('Group not found.');
  return ((snap.data() as Partial<GroupDoc>).members ?? {}) as Record<string, GroupMember>;
}

export async function addMemberToGroup(
  groupId: string,
  input: NewMemberInput
): Promise<void> {
  const emailLower = input.email?.trim().toLowerCase();
  const groupRef = doc(db, 'groups', groupId);

  if (emailLower) {
    const [existing, members] = await Promise.all([
      lookupUserByEmail(emailLower),
      getGroupMembers(groupId),
    ]);
    // Re-adding someone already in the group would create a second member entry
    // (duplicate placeholder, or a direct entry next to a claimed placeholder) and
    // split that person's balance across two rows.
    const already = Object.values(members).some(
      (m) =>
        m.email?.toLowerCase() === emailLower || (existing != null && m.uid === existing.uid)
    );
    if (already) {
      throw new Error('This person is already in the group.');
    }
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
  const snap = await getDoc(groupRef);
  if (!snap.exists()) throw new Error('Group not found.');
  const group = snap.data() as Omit<GroupDoc, 'id'>;
  const members = group.members ?? {};
  const current = members[memberId];
  if (!current) throw new Error('Member not found.');

  const emailLower = updates.email?.trim().toLowerCase();
  const patch: Record<string, unknown> = {
    [`members.${memberId}.name`]: updates.name.trim(),
  };

  // Only unclaimed placeholders can have their email changed / be linked to a user.
  const oldEmail = current.email?.toLowerCase();
  if (!current.uid && emailLower !== oldEmail) {
    const existing = emailLower ? await lookupUserByEmail(emailLower) : null;
    if (existing && Object.entries(members).some(([id, m]) => id === existing.uid || m.uid === existing.uid)) {
      throw new Error('That person is already a member of this group.');
    }
    if (
      emailLower &&
      Object.entries(members).some(([id, m]) => id !== memberId && m.email?.toLowerCase() === emailLower)
    ) {
      throw new Error('Another member already uses that email.');
    }

    let pending = (group.pendingEmails ?? []).slice();
    // Drop the placeholder's previous invite email unless another unclaimed member
    // still uses it; a stale entry keeps granting that address read access.
    if (
      oldEmail &&
      !Object.entries(members).some(
        ([id, m]) => id !== memberId && !m.uid && m.email?.toLowerCase() === oldEmail
      )
    ) {
      pending = pending.filter((e) => e !== oldEmail);
    }

    if (!emailLower) {
      // Email cleared: remove it from the member instead of silently keeping it.
      patch[`members.${memberId}.email`] = deleteField();
    } else {
      patch[`members.${memberId}.email`] = emailLower;
      if (existing) {
        // Linked straight to a real user: they're a member now, not a pending invite.
        patch[`members.${memberId}.uid`] = existing.uid;
        patch[`members.${memberId}.isPlaceholder`] = false;
        patch.memberUids = arrayUnion(existing.uid);
        pending = pending.filter((e) => e !== emailLower);
      } else if (!pending.includes(emailLower)) {
        pending.push(emailLower);
      }
    }
    patch.pendingEmails = pending;
  }

  await updateDoc(groupRef, patch);
}

export async function addSplitExpense(
  groupId: string,
  data: Omit<SplitExpenseDoc, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  assertSplitsMatchTotal(data.totalMinor, data.splits);
  const clean: Record<string, unknown> = {
    description: data.description,
    totalMinor: data.totalMinor,
    category: data.category,
    date: data.date,
    paidBy: data.paidBy,
    splitType: data.splitType,
    splits: stripUndefinedDeep(data.splits),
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
  if (data.totalMinor !== undefined && data.splits !== undefined) {
    assertSplitsMatchTotal(data.totalMinor, data.splits);
  }
  await updateDoc(doc(db, 'groups', groupId, 'splitExpenses', expenseId), {
    ...withDeletedUndefined(data),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteSplitExpense(groupId: string, expenseId: string): Promise<void> {
  await deleteDoc(doc(db, 'groups', groupId, 'splitExpenses', expenseId));
}

export async function addSettlement(
  groupId: string,
  data: Omit<SettlementDoc, 'id' | 'createdAt'>
): Promise<string> {
  if (!Number.isSafeInteger(data.amountMinor) || data.amountMinor <= 0) {
    throw new Error('Settlement amount must be greater than zero.');
  }
  if (data.fromMemberId === data.toMemberId) {
    throw new Error('Payer and receiver must be different people.');
  }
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

const BATCH_LIMIT = 450; // Firestore caps a batch at 500 writes.

export async function deleteGroup(groupId: string): Promise<void> {
  const groupRef = doc(db, 'groups', groupId);
  const groupSnap = await getDoc(groupRef);
  if (!groupSnap.exists()) return;
  // Rules only let the creator delete the group doc, but any member may delete the
  // sub-collection docs. Check first so a non-creator can't wipe all expenses and
  // settlements and then fail on the final delete.
  const createdBy = (groupSnap.data() as Partial<GroupDoc>).createdBy;
  if (!auth.currentUser || createdBy !== auth.currentUser.uid) {
    throw new Error('Only the group creator can delete this group.');
  }

  const [expSnaps, setSnaps] = await Promise.all([
    getDocs(collection(db, 'groups', groupId, 'splitExpenses')),
    getDocs(collection(db, 'groups', groupId, 'settlements')),
  ]);
  const refs = [...expSnaps.docs, ...setSnaps.docs].map((d) => d.ref);
  // Sub-collection docs first (rules check membership via the parent doc), chunked
  // to stay under the per-batch write limit; the group doc goes last.
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + BATCH_LIMIT)) batch.delete(ref);
    await batch.commit();
  }
  await deleteDoc(groupRef);
}
