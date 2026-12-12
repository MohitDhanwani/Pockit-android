import {
  Unsubscribe,
  average,
  collection,
  doc,
  getAggregateFromServer,
  getCountFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { AppConfigDoc } from '../types';
import { db } from './firebase';

/**
 * Global switches live in config/app. Only emails in EXPO_PUBLIC_ADMIN_EMAILS may
 * write it: firestore.rules carries the same list (synced by `npm run rules:sync`),
 * so the switch can't be flipped from a modified client.
 */
const configRef = () => doc(db, 'config', 'app');

export function subscribeAppConfig(
  onData: (config: { paused: boolean; message: string }) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    configRef(),
    (snap) => {
      const data = snap.exists() ? (snap.data() as Partial<AppConfigDoc>) : {};
      onData({ paused: data.paused === true, message: data.message?.trim() ?? '' });
    },
    onError
  );
}

export async function setAppPaused(params: {
  paused: boolean;
  message: string;
  adminEmail: string;
}): Promise<void> {
  const payload: AppConfigDoc = {
    paused: params.paused,
    message: params.message.trim().slice(0, 280),
    updatedAt: serverTimestamp(),
    updatedBy: params.adminEmail,
  };
  await setDoc(configRef(), payload);
}

export interface AdminStats {
  users: number | null;
  feedback: number | null;
  avgRating: number | null;
  referrals: number | null;
}

/** Each figure is fetched independently so one failing query doesn't hide the rest. */
export async function getAdminStats(): Promise<AdminStats> {
  const count = async (name: string) => {
    try {
      return (await getCountFromServer(collection(db, name))).data().count;
    } catch (err) {
      console.warn(`[admin] count ${name} failed:`, err);
      return null;
    }
  };
  const [users, feedback, referrals, avgRating] = await Promise.all([
    count('users'),
    count('feedback'),
    count('referrals'),
    getAggregateFromServer(collection(db, 'feedback'), { avg: average('rating') })
      .then((s) => s.data().avg ?? null)
      .catch(() => null),
  ]);
  return { users, feedback, avgRating, referrals };
}
