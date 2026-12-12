import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  generateReferralCode,
  isValidReferralCodeFormat,
  normalizeReferralCode,
} from '../lib/engagement';
import { FeedbackDoc, UserDoc } from '../types';
import { db } from './firebase';

/* ───────────────────────── Referral codes ───────────────────────── */

/**
 * Returns the user's invite code, creating it on first use. The code is reserved
 * at referralCodes/{code} inside a transaction so two users can never share one.
 */
export async function ensureReferralCode(uid: string, displayName: string): Promise<string> {
  const userRef = doc(db, 'users', uid);
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = generateReferralCode(displayName);
    const code = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      const existing = (userSnap.data() as UserDoc | undefined)?.referralCode;
      if (existing) return existing;
      const codeRef = doc(db, 'referralCodes', candidate);
      if ((await tx.get(codeRef)).exists()) return null; // taken, try another
      tx.set(codeRef, { uid, createdAt: serverTimestamp() });
      tx.update(userRef, { referralCode: candidate });
      return candidate;
    });
    if (code) return code;
  }
  throw new Error('Could not create your invite code. Please try again.');
}

export class ReferralError extends Error {}

export async function redeemReferralCode(params: {
  uid: string;
  email: string;
  displayName: string;
  rawCode: string;
  treat: string | null;
}): Promise<void> {
  const code = normalizeReferralCode(params.rawCode);
  if (!isValidReferralCodeFormat(code)) {
    throw new ReferralError('That code doesn’t look right. Codes are 8 letters and numbers.');
  }
  const codeSnap = await getDoc(doc(db, 'referralCodes', code));
  if (!codeSnap.exists()) {
    throw new ReferralError('We couldn’t find that code. Check it with your friend.');
  }
  const referrerUid = (codeSnap.data() as { uid: string }).uid;
  if (referrerUid === params.uid) {
    throw new ReferralError('That’s your own code! Share it with friends instead.');
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'referrals', params.uid), {
    code,
    referrerUid,
    refereeUid: params.uid,
    refereeEmail: params.email,
    refereeName: params.displayName,
    refereeTreat: params.treat ?? null,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.uid), { referredBy: code });
  try {
    await batch.commit();
  } catch (err) {
    // Rules reject a second redemption and accounts past the redeem window.
    console.warn('[referral] redeem failed:', err);
    throw new ReferralError(
      'This code can’t be applied to your account. Codes work once, within a week of joining.'
    );
  }
}

/** How many people joined with this user's code. */
export async function countMyReferrals(uid: string): Promise<number> {
  const snap = await getCountFromServer(
    query(collection(db, 'referrals'), where('referrerUid', '==', uid))
  );
  return snap.data().count;
}

export async function markReferralIntroSeen(uid: string): Promise<void> {
  await updateDoc(doc(db, 'users', uid), { referralIntroSeen: true });
}

export async function setTreatPreference(uid: string, treat: string): Promise<void> {
  await updateDoc(doc(db, 'users', uid), { treatPreference: treat });
}

/* ───────────────────────── Feedback ───────────────────────── */

export async function submitFeedback(feedback: Omit<FeedbackDoc, 'createdAt'>): Promise<void> {
  await setDoc(doc(db, 'feedback', feedback.uid), { ...feedback, createdAt: serverTimestamp() });
  await updateDoc(doc(db, 'users', feedback.uid), {
    feedbackPrompt: { status: 'submitted' },
  });
}

export async function dismissFeedback(uid: string, previousDismissals: number): Promise<void> {
  await updateDoc(doc(db, 'users', uid), {
    feedbackPrompt: {
      status: 'dismissed',
      dismissCount: previousDismissals + 1,
      lastDismissedAt: Date.now(),
    },
  });
}
