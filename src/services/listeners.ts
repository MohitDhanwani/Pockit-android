import { Unsubscribe, doc, onSnapshot } from 'firebase/firestore';
import { useExpenseStore } from '../stores/expenseStore';
import { useGroupStore } from '../stores/groupStore';
import { useProfileStore } from '../stores/profileStore';
import { useSubscriptionStore } from '../stores/subscriptionStore';
import { UserDoc } from '../types';
import { subscribePersonalExpenses } from './expenses';
import { db } from './firebase';
import { subscribeGroupDetails, subscribeGroups } from './groups';
import { rescheduleSubscriptionReminders } from './notifications';
import { rollForwardPastDueSubscriptions, subscribeSubscriptions } from './subscriptions';

let activeUid: string | null = null;
let unsubProfile: Unsubscribe | null = null;
let unsubExpenses: Unsubscribe | null = null;
let unsubSubscriptions: Unsubscribe | null = null;
let unsubGroups: Unsubscribe | null = null;
const groupDetailUnsubs = new Map<string, Unsubscribe>();
let rolledForwardOnce = false;

export function stopAllListeners(): void {
  activeUid = null;
  rolledForwardOnce = false;
  unsubProfile?.();
  unsubProfile = null;
  unsubExpenses?.();
  unsubExpenses = null;
  unsubSubscriptions?.();
  unsubSubscriptions = null;
  unsubGroups?.();
  unsubGroups = null;
  for (const unsub of groupDetailUnsubs.values()) {
    unsub();
  }
  groupDetailUnsubs.clear();
}

export function startUserListeners(uid: string): void {
  if (activeUid === uid) return;
  stopAllListeners();
  activeUid = uid;

  const profileStore = useProfileStore.getState();
  const expenseStore = useExpenseStore.getState();
  const subStore = useSubscriptionStore.getState();
  const groupStore = useGroupStore.getState();

  profileStore.setLoading(true);
  expenseStore.setLoading(true);
  subStore.setLoading(true);
  groupStore.setLoading(true);

  unsubProfile = onSnapshot(doc(db, 'users', uid), (snap) => {
    if (snap.exists()) {
      profileStore.setProfile(snap.data() as UserDoc);
    } else {
      profileStore.setProfile(null);
    }
  });

  unsubExpenses = subscribePersonalExpenses(uid, (expenses) => {
    expenseStore.setExpenses(expenses);
  });

  unsubSubscriptions = subscribeSubscriptions(uid, (subs) => {
    subStore.setSubscriptions(subs);
    if (!rolledForwardOnce) {
      rolledForwardOnce = true;
      void rollForwardPastDueSubscriptions(uid, subs);
    }
    const profile = useProfileStore.getState().profile;
    if (profile) {
      void rescheduleSubscriptionReminders(
        subs,
        profile.settings.reminderDaysBefore,
        profile.settings.reminderTime,
        profile.currency
      );
    }
  });

  unsubGroups = subscribeGroups(uid, (groups) => {
    groupStore.setGroups(groups);
    const currentIds = new Set(groups.map((g) => g.id));

    for (const [gid, unsub] of groupDetailUnsubs.entries()) {
      if (!currentIds.has(gid)) {
        unsub();
        groupDetailUnsubs.delete(gid);
      }
    }

    for (const g of groups) {
      if (!groupDetailUnsubs.has(g.id)) {
        const unsub = subscribeGroupDetails(
          g.id,
          (exps) => useGroupStore.getState().setGroupExpenses(g.id, exps),
          (sets) => useGroupStore.getState().setGroupSettlements(g.id, sets)
        );
        groupDetailUnsubs.set(g.id, unsub);
      }
    }
  });
}
