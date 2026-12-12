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
import { AppConfigValues } from '../stores/appConfigStore';
import { AppConfigDoc } from '../types';
import { db } from './firebase';

/**
 * Global switches live in config/app. Anyone can read it (the update screen has to
 * work before sign-in, and it holds no private data); only emails in
 * EXPO_PUBLIC_ADMIN_EMAILS may write it, enforced by firestore.rules
 * (synced by `npm run rules:sync`).
 */
const configRef = () => doc(db, 'config', 'app');

export function subscribeAppConfig(
  onData: (config: AppConfigValues) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    configRef(),
    (snap) => {
      const data = snap.exists() ? (snap.data() as Partial<AppConfigDoc>) : {};
      onData({
        paused: data.paused === true,
        message: data.message?.trim() ?? '',
        minBuild:
          typeof data.minBuild === 'number' && Number.isInteger(data.minBuild) ? data.minBuild : 0,
        downloadUrl: data.downloadUrl?.trim() ?? '',
        updateMessage: data.updateMessage?.trim() ?? '',
      });
    },
    onError
  );
}

/** Merge-writes so the pause switch and the update settings never overwrite each other. */
async function writeConfig(patch: Partial<AppConfigDoc>, adminEmail: string): Promise<void> {
  await setDoc(
    configRef(),
    { ...patch, updatedAt: serverTimestamp(), updatedBy: adminEmail },
    { merge: true }
  );
}

export async function setAppPaused(params: {
  paused: boolean;
  message: string;
  adminEmail: string;
}): Promise<void> {
  await writeConfig(
    { paused: params.paused, message: params.message.trim().slice(0, 280) },
    params.adminEmail
  );
}

/** Builds below `minBuild` must download the app from `downloadUrl`. 0 removes it. */
export async function setRequiredBuild(params: {
  minBuild: number;
  downloadUrl: string;
  updateMessage: string;
  adminEmail: string;
}): Promise<void> {
  await writeConfig(
    {
      minBuild: Math.max(0, Math.floor(params.minBuild)),
      downloadUrl: params.downloadUrl.trim().slice(0, 500),
      updateMessage: params.updateMessage.trim().slice(0, 280),
    },
    params.adminEmail
  );
}

export interface AdminStats {
  users: number | null;
  feedback: number | null;
  avgRating: number | null;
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
  const [users, feedback, avgRating] = await Promise.all([
    count('users'),
    count('feedback'),
    getAggregateFromServer(collection(db, 'feedback'), { avg: average('rating') })
      .then((s) => s.data().avg ?? null)
      .catch(() => null),
  ]);
  return { users, feedback, avgRating };
}
