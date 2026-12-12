import * as Notifications from 'expo-notifications';
import { parseISO, subDays } from 'date-fns';
import { Platform } from 'react-native';
import { formatMinor } from '../lib/money';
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
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('subscriptions', {
      name: 'Subscription Reminders',
      importance: 6 as Notifications.AndroidImportance,
    });
  }
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function rescheduleSubscriptionReminders(
  subscriptions: SubscriptionDoc[],
  daysBefore: number,
  timeHHMM: string,
  currencyCode: string
): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    return;
  }

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;

  const [hourStr, minuteStr] = timeHHMM.split(':');
  const hour = Number(hourStr) || 9;
  const minute = Number(minuteStr) || 0;
  const now = new Date();

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;

    const targetDate = subDays(parseISO(sub.nextRenewalDate), Math.max(0, daysBefore));
    targetDate.setHours(hour, minute, 0, 0);

    if (targetDate.getTime() <= now.getTime()) continue;

    const amountText = formatMinor(sub.amountMinor, currencyCode);
    const actionWord = sub.autoRenew ? 'renews' : 'expires';
    const body =
      daysBefore === 0
        ? `${sub.name} (${amountText}) ${actionWord} today.`
        : `${sub.name} (${amountText}) ${actionWord} on ${sub.nextRenewalDate}.`;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: sub.autoRenew ? 'Upcoming Renewal' : 'Plan Expiring Soon',
        body,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: targetDate,
        channelId: Platform.OS === 'android' ? 'subscriptions' : undefined,
      },
    });
  }
}
