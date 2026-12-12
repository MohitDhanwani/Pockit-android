import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { FeedbackDoc } from '../types';
import { db } from './firebase';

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
