import { isValid, parseISO, subDays } from 'date-fns';

/**
 * Parses "HH:mm" into hour/minute. Midnight ("00:30") is valid: the old
 * `Number(h) || 9` turned hour 0 into 9 AM. Invalid input falls back to 09:00.
 */
export function parseReminderTime(timeHHMM: string | null | undefined): {
  hour: number;
  minute: number;
} {
  const match = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(timeHHMM ?? '');
  if (!match) return { hour: 9, minute: 0 };
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return { hour: 9, minute: 0 };
  return { hour, minute };
}

/**
 * When to fire the reminder for a renewal on `renewalISO`: `daysBefore` days earlier
 * at the reminder time (local). If that moment has already passed but the renewal is
 * still ahead (e.g. a sub added 1 day before renewal with a 3-day lead), fall back to
 * the latest lead time that is still in the future instead of skipping the reminder.
 * Returns null when no future reminder is possible.
 */
export function computeReminderTrigger(
  renewalISO: string,
  daysBefore: number,
  timeHHMM: string,
  now: Date = new Date()
): { date: Date; daysBefore: number } | null {
  const renewal = parseISO(renewalISO);
  if (!isValid(renewal)) return null;
  const { hour, minute } = parseReminderTime(timeHHMM);
  const lead = Math.max(0, Math.floor(Number.isFinite(daysBefore) ? daysBefore : 0));
  for (let d = lead; d >= 0; d--) {
    const target = subDays(renewal, d);
    target.setHours(hour, minute, 0, 0);
    if (target.getTime() > now.getTime()) {
      return { date: target, daysBefore: d };
    }
  }
  return null;
}
