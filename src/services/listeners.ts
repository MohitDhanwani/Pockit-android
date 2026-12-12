import { Unsubscribe, doc, onSnapshot } from 'firebase/firestore';
import { useAppConfigStore } from '../stores/appConfigStore';
import { useExpenseStore } from '../stores/expenseStore';
import { useGroupStore } from '../stores/groupStore';
import { useProfileStore } from '../stores/profileStore';
import { useSubscriptionStore } from '../stores/subscriptionStore';
import { todayISO } from '../lib/dates';
import { UserDoc } from '../types';
import { subscribePersonalExpenses } from './expenses';
import { ADMIN_EMAILS, isAdminEmail } from '../lib/admin';
import { subscribeAppConfig } from './appConfig';
import { auth, db } from './firebase';
import { subscribeGroupDetails, subscribeGroups } from './groups';
import { rescheduleSubscriptionReminders } from './notifications';
import { rollForwardPastDueSubscriptions, subscribeSubscriptions } from './subscriptions';

let activeUid: string | null = null;
let unsubProfile: Unsubscribe | null = null;
let unsubExpenses: Unsubscribe | null = null;
let unsubSubscriptions: Unsubscribe | null = null;
let unsubGroups: Unsubscribe | null = null;
let unsubAppConfig: Unsubscribe | null = null;
const groupDetailUnsubs = new Map<string, Unsubscribe>();
const rollForwardInFlight = new Set<string>();
let subscriptionsLoaded = false;
let lastReminderSettingsKey: string | null = null;

function logListenerError(source: string) {
  return (err: Error) => {
    console.warn(`[listeners] ${source} snapshot error:`, err);
  };
}

/**
 * Reminders depend on both the subscription list and the profile's reminder
 * settings/currency. Previously they were only rescheduled on subscription
 * snapshots, and skipped when the profile hadn't loaded yet, so on a cold start
 * where subscriptions arrived first no reminders were scheduled for the session.
 */
function syncReminders(): void {
  const profile = useProfileStore.getState().profile;
  if (!profile || !subscriptionsLoaded) return;
  void rescheduleSubscriptionReminders(
    useSubscriptionStore.getState().subscriptions,
    profile.settings?.reminderDaysBefore ?? 3,
    profile.settings?.reminderTime ?? '09:00',
    profile.currency
  ).catch(logListenerError('reminders'));
}

export function stopAllListeners(): void {
  activeUid = null;
  rollForwardInFlight.clear();
  subscriptionsLoaded = false;
  lastReminderSettingsKey = null;
  unsubProfile?.();
  unsubProfile = null;
  unsubExpenses?.();
  unsubExpenses = null;
  unsubSubscriptions?.();
  unsubSubscriptions = null;
  unsubGroups?.();
  unsubGroups = null;
  unsubAppConfig?.();
  unsubAppConfig = null;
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

  // App-wide pause switch. On error the app stays usable ("not paused").
  unsubAppConfig = subscribeAppConfig(
    (config) => useAppConfigStore.getState().setConfig(config),
    (err) => {
      logListenerError('app config')(err);
      useAppConfigStore.getState().setConfig({ paused: false, message: '' });
    }
  );
  // Admins are configured in .env (EXPO_PUBLIC_ADMIN_EMAILS); known instantly.
  useAppConfigStore.getState().setAdmin(isAdminEmail(auth.currentUser?.email, ADMIN_EMAILS));

  // Every listener gets an error handler: without one a permission/network error
  // left the store in `loading: true` forever (endless spinner).
  unsubProfile = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      const profile = snap.exists() ? (snap.data() as UserDoc) : null;
      profileStore.setProfile(profile);
      const key = profile
        ? `${profile.settings?.reminderDaysBefore}|${profile.settings?.reminderTime}|${profile.currency}`
        : null;
      if (key !== null && key !== lastReminderSettingsKey) {
        lastReminderSettingsKey = key;
        syncReminders();
      }
    },
    (err) => {
      logListenerError('profile')(err);
      useProfileStore.getState().setLoading(false);
    }
  );

  unsubExpenses = subscribePersonalExpenses(
    uid,
    (expenses) => {
      expenseStore.setExpenses(expenses);
    },
    (err) => {
      logListenerError('expenses')(err);
      useExpenseStore.getState().setLoading(false);
    }
  );

  unsubSubscriptions = subscribeSubscriptions(
    uid,
    (subs) => {
      subStore.setSubscriptions(subs);
      subscriptionsLoaded = true;
      // Roll forward on every snapshot (a renewal can lapse while the app stays open,
      // or a sub can be re-activated past due). No write loop: only active auto-renew
      // subs dated before today qualify, and the write moves them to >= today. The
      // in-flight set stops a second snapshot re-issuing the same write.
      const today = todayISO();
      const due = subs.filter(
        (s) =>
          s.status === 'active' &&
          s.autoRenew &&
          s.nextRenewalDate < today &&
          !rollForwardInFlight.has(s.id)
      );
      if (due.length > 0) {
        due.forEach((s) => rollForwardInFlight.add(s.id));
        void rollForwardPastDueSubscriptions(uid, due)
          .catch(logListenerError('roll-forward'))
          .finally(() => due.forEach((s) => rollForwardInFlight.delete(s.id)));
      }
      syncReminders();
    },
    (err) => {
      logListenerError('subscriptions')(err);
      useSubscriptionStore.getState().setLoading(false);
    }
  );

  unsubGroups = subscribeGroups(
    uid,
    (groups) => {
      groupStore.setGroups(groups);
      const currentIds = new Set(groups.map((g) => g.id));

      for (const [gid, unsub] of groupDetailUnsubs.entries()) {
        if (!currentIds.has(gid)) {
          unsub();
          groupDetailUnsubs.delete(gid);
          // Left/removed/deleted group: drop its cached expenses and settlements.
          useGroupStore.getState().removeGroupData(gid);
        }
      }

      for (const g of groups) {
        if (!groupDetailUnsubs.has(g.id)) {
          const unsub = subscribeGroupDetails(
            g.id,
            (exps) => useGroupStore.getState().setGroupExpenses(g.id, exps),
            (sets) => useGroupStore.getState().setGroupSettlements(g.id, sets),
            (err) => {
              logListenerError(`group ${g.id}`)(err);
              // Mark the group as loaded (empty) so screens don't spin forever.
              const store = useGroupStore.getState();
              if (!store.splitExpensesByGroup[g.id]) store.setGroupExpenses(g.id, []);
              if (!store.settlementsByGroup[g.id]) store.setGroupSettlements(g.id, []);
            }
          );
          groupDetailUnsubs.set(g.id, unsub);
        }
      }
    },
    (err) => {
      logListenerError('groups')(err);
      useGroupStore.getState().setLoading(false);
    }
  );
}
