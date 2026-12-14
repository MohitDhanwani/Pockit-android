import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { GoogleAuthProvider, User, signInWithCredential, signOut } from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DEFAULT_CURRENCY } from '../constants/currencies';
import { GroupDoc, UserDoc } from '../types';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from './firebase';
import { startUserListeners, stopAllListeners } from './listeners';
import { withDeletedUndefined } from './firestoreUtils';
import { cancelAllSubscriptionReminders } from './notifications';

let googleConfigured = false;

export function configureGoogleSignIn(): void {
  if (googleConfigured) return;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) return;
  GoogleSignin.configure({
    webClientId,
    offlineAccess: false,
  });
  googleConfigured = true;
}

/**
 * First sign-in side effects, in order:
 * 1. Create users/{uid} with profile fields (if missing).
 * 2. Create/update userLookup/{emailLower}.
 * 3. Claim pending invites in groups where pendingEmails contains emailLower.
 */
// signInWithGoogle() and the onAuthStateChanged handler both call this for the
// same sign-in; share one in-flight run per uid so setup/claims don't race
// (double user-doc creation, duplicate claim updates).
const setupInFlight = new Map<string, Promise<UserDoc>>();

export function ensureUserSetupAndClaimInvites(user: User): Promise<UserDoc> {
  const existing = setupInFlight.get(user.uid);
  if (existing) return existing;
  const run = runUserSetupAndClaimInvites(user).finally(() => {
    setupInFlight.delete(user.uid);
  });
  setupInFlight.set(user.uid, run);
  return run;
}

async function runUserSetupAndClaimInvites(user: User): Promise<UserDoc> {
  const uid = user.uid;
  const emailLower = (user.email ?? '').trim().toLowerCase();
  const displayName = user.displayName?.trim() || emailLower.split('@')[0] || 'User';
  const photoURL = user.photoURL ?? null;

  const userRef = doc(db, 'users', uid);
  const snap = await getDoc(userRef);

  let userDoc: UserDoc;
  if (!snap.exists()) {
    const newDoc: Omit<UserDoc, 'createdAt'> & { createdAt: unknown } = {
      uid,
      displayName,
      email: emailLower,
      photoURL,
      currency: DEFAULT_CURRENCY,
      onboardingCompleted: false,
      profile: {
        savingsGoalPercent: 20,
        monthlyBudgetMinor: 0,
        goals: [],
        topCategories: [],
      },
      settings: {
        reminderDaysBefore: 3,
        reminderTime: '09:00',
      },
      createdAt: serverTimestamp(),
    };
    await setDoc(userRef, newDoc);
    userDoc = newDoc;
  } else {
    userDoc = snap.data() as UserDoc;
  }

  if (emailLower) {
    const lookupRef = doc(db, 'userLookup', emailLower);
    await setDoc(
      lookupRef,
      {
        uid,
        displayName,
        photoURL,
      },
      { merge: true }
    );

    // Claim pending group invites
    const groupsQ = query(
      collection(db, 'groups'),
      where('pendingEmails', 'array-contains', emailLower)
    );
    const groupSnaps = await getDocs(groupsQ);
    for (const groupSnap of groupSnaps.docs) {
      const groupData = groupSnap.data() as Omit<GroupDoc, 'id'>;
      const updates: Record<string, unknown> = {
        memberUids: arrayUnion(uid),
        pendingEmails: arrayRemove(emailLower),
      };

      for (const [memberId, member] of Object.entries(groupData.members ?? {})) {
        if (member.email?.toLowerCase() === emailLower && !member.uid) {
          updates[`members.${memberId}.uid`] = uid;
          updates[`members.${memberId}.isPlaceholder`] = false;
          if (!member.name || member.name === emailLower) {
            updates[`members.${memberId}.name`] = displayName;
          }
        }
      }

      await updateDoc(groupSnap.ref, updates);
    }
  }

  return userDoc;
}

export async function signInWithGoogle(): Promise<User> {
  configureGoogleSignIn();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  const idToken = response.data?.idToken;
  if (!idToken) {
    throw new Error('Google Sign-In did not return an ID token.');
  }
  const credential = GoogleAuthProvider.credential(idToken);
  const result = await signInWithCredential(auth, credential);
  await ensureUserSetupAndClaimInvites(result.user);
  return result.user;
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserDoc, 'currency' | 'onboardingCompleted' | 'profile' | 'settings'>>
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  await updateDoc(userRef, withDeletedUndefined(patch));
}

export async function signOutUser(): Promise<void> {
  // Reminders are device-local; without this the previous account's renewal
  // reminders kept firing after sign-out (or for the next account on this device).
  await cancelAllSubscriptionReminders();
  try {
    await GoogleSignin.signOut();
  } catch {
    // Ignore if not signed in via Google Play Services
  }
  await signOut(auth);
}

/**
 * Permanently deletes the account on the server (data, shared-group entries become
 * "Deleted user", sign-in removed), then clears this device and signs out.
 */
export async function deleteMyAccount(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in again.');
  // Stop live updates first so the screens don't react to data vanishing underneath.
  stopAllListeners();
  try {
    const call = httpsCallable(functions, 'deleteAccount', { timeout: 300_000 });
    await call();
  } catch (err) {
    startUserListeners(uid);
    throw err;
  }
  await cancelAllSubscriptionReminders();
  // The app-usage counter kept on this device (see EngagementLayer).
  await AsyncStorage.removeItem(`pockit.activeMs.${uid}`).catch(() => {});
  try {
    // Also removes Pockit from the Google account's connected apps.
    await GoogleSignin.revokeAccess();
  } catch {
    // Not signed in through Google on this device.
  }
  try {
    await GoogleSignin.signOut();
  } catch {
    // ignore
  }
  try {
    await signOut(auth);
  } catch {
    // The sign-in no longer exists on the server; the local session is cleared anyway.
  }
}

/** Records that the user is 18+ and accepted the current terms and privacy policy. */
export async function acceptLegalTerms(uid: string, version: number): Promise<void> {
  await updateDoc(doc(db, 'users', uid), {
    legal: { version, ageConfirmed: true, acceptedAt: serverTimestamp() },
  });
}
