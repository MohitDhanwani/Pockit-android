import { GroupDoc, GroupMember } from '../types';

export const DELETED_MEMBER_NAME = 'Deleted user';

const DELETED_MEMBER: GroupMember = { name: DELETED_MEMBER_NAME, isPlaceholder: true };

export type GroupDeletionStep =
  /** Nobody else is in the group: delete it with its expenses and settlements. */
  | { kind: 'delete' }
  /**
   * Others still use it: keep the expenses, turn my member entries into anonymous
   * placeholders, drop my uid/email, and hand ownership on if it was mine.
   * `members` holds only the entries to overwrite.
   */
  | {
      kind: 'leave';
      members: Record<string, GroupMember>;
      removeUid: boolean;
      removeEmail: boolean;
      newOwner?: string;
    };

/** What deleting my account does to one group I'm in or was invited to. */
export function planGroupDeletion(
  group: Pick<GroupDoc, 'createdBy' | 'members' | 'memberUids' | 'pendingEmails'>,
  uid: string,
  email: string
): GroupDeletionStep {
  const memberUids = group.memberUids ?? [];
  const isMember = memberUids.includes(uid);
  const others = memberUids.filter((u) => u !== uid);

  // Only the creator may delete a group (database rules), so a lone non-creator leaves it instead.
  if (isMember && others.length === 0 && group.createdBy === uid) return { kind: 'delete' };

  const members: Record<string, GroupMember> = {};
  for (const [id, m] of Object.entries(group.members ?? {})) {
    const mine = m.uid === uid || (!!email && m.email?.toLowerCase() === email);
    if (mine) members[id] = DELETED_MEMBER;
  }
  return {
    kind: 'leave',
    members,
    removeUid: isMember,
    removeEmail: !!email && (group.pendingEmails ?? []).includes(email),
    newOwner: isMember && group.createdBy === uid && others.length > 0 ? others[0] : undefined,
  };
}
