import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { formatMinor } from '../lib/money';
import { computeReminderTrigger } from '../lib/reminders';
import { SubscriptionDoc } from '../types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function requestNotificationPermissions(): Promise<boolean> {
  await ensureAndroidChannel();
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

const CHANNEL_ID = 'subscriptions';

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Subscription Reminders',
    importance: 6 as Notifications.AndroidImportance, // AndroidImportance.HIGH
  });
}

// Reschedules are serialized: every subscription snapshot, profile change and the
// settings screen can trigger one, and two interleaved "cancel all -> schedule each"
// runs would both schedule, leaving duplicate reminders. Each call also bumps a
// generation so a run that is superseded (or invalidated by sign-out) stops early.
let queue: Promise<void> = Promise.resolve();
let generation = 0;

/** Invalidates pending reschedules and removes all scheduled reminders (sign-out). */
export function cancelAllSubscriptionReminders(): Promise<void> {
  generation += 1;
  const run = queue.then(async () => {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {
      // ignore
    }
  });
  queue = run;
  return run;
}

export function rescheduleSubscriptionReminders(
  subscriptions: SubscriptionDoc[],
  daysBefore: number,
  timeHHMM: string,
  currencyCode: string
): Promise<void> {
  const myGeneration = ++generation;
  const run = queue.then(() =>
    doReschedule(subscriptions, daysBefore, timeHHMM, currencyCode, myGeneration)
  );
  // Keep the chain alive even if this run fails.
  queue = run.catch(() => undefined);
  return run;
}

async function doReschedule(
  subscriptions: SubscriptionDoc[],
  daysBefore: number,
  timeHHMM: string,
  currencyCode: string,
  myGeneration: number
): Promise<void> {
  // A newer request is queued behind us; it will do the full job.
  if (myGeneration !== generation) return;

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    return;
  }

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;
  // The channel must exist before scheduling on Android 8+, otherwise reminders
  // for users who granted permission outside onboarding are silently dropped.
  await ensureAndroidChannel();

  const now = new Date();

  for (const sub of subscriptions) {
    if (myGeneration !== generation) return;
    if (sub.status !== 'active') continue;

    const trigger = computeReminderTrigger(sub.nextRenewalDate, daysBefore, timeHHMM, now);
    if (!trigger) continue;

    const amountText = formatMinor(sub.amountMinor, currencyCode);
    const actionWord = sub.autoRenew ? 'renews' : 'expires';
    const body =
      trigger.daysBefore === 0
        ? `${sub.name} (${amountText}) ${actionWord} today.`
        : `${sub.name} (${amountText}) ${actionWord} on ${sub.nextRenewalDate}.`;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: sub.autoRenew ? 'Upcoming Renewal' : 'Plan Expiring Soon',
        body,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: trigger.date,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
      },
    });
  }
}
