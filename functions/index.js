import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { logger, setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { deleteUserData } from './accountDeletion.js';
import { callGemini, isAllowedModel } from './scanRequest.js';

initializeApp();
// Mumbai: closest to the app's users.
setGlobalOptions({ region: 'asia-south1', maxInstances: 10 });

/** Set once with: firebase functions:secrets:set GEMINI_API_KEY */
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/** Model calls per user per day (one scan is 1–3 calls). Stops a leaked login draining the bill. */
const DAILY_SCAN_CALLS = 60;
const MAX_IMAGE_BASE64_CHARS = 8 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic']);

function requireUser(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Please sign in again.');
  return request.auth;
}

async function takeScanSlot(uid) {
  const db = getFirestore();
  const ref = db.doc(`scanUsage/${uid}`);
  const day = new Date().toISOString().slice(0, 10);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const count = snap.exists && snap.get('day') === day ? (snap.get('count') ?? 0) : 0;
    if (count >= DAILY_SCAN_CALLS) return false;
    tx.set(ref, { day, count: count + 1, updatedAt: FieldValue.serverTimestamp() });
    return true;
  });
}

/** Reads a bill photo. Returns { status, body } mirroring the model's HTTP reply. */
export const scanBill = onCall(
  { secrets: [GEMINI_API_KEY], timeoutSeconds: 60, memory: '512MiB' },
  async (request) => {
    const { uid } = requireUser(request);
    const { model, imageBase64, mimeType, categories } = request.data ?? {};

    if (!isAllowedModel(model)) return { status: 404, body: {} };
    if (
      typeof imageBase64 !== 'string' ||
      !imageBase64 ||
      imageBase64.length > MAX_IMAGE_BASE64_CHARS ||
      !ALLOWED_MIME.has(mimeType)
    ) {
      throw new HttpsError('invalid-argument', 'Unsupported image.');
    }
    const cats = Array.isArray(categories)
      ? categories.filter((c) => typeof c === 'string' && /^[a-z_]{1,30}$/.test(c)).slice(0, 40)
      : [];

    if (!(await takeScanSlot(uid))) {
      return { status: 429, body: { error: { reason: 'DAILY_LIMIT' } } };
    }

    const result = await callGemini({
      apiKey: GEMINI_API_KEY.value(),
      model,
      imageBase64,
      mimeType,
      categories: cats,
    });
    if (result.status !== 200) {
      logger.warn('scan failed', { status: result.status, model, detail: result.detail });
    }
    return { status: result.status, body: result.body };
  }
);

/** Permanently deletes the caller's account and data (Settings → Delete account). */
export const deleteAccount = onCall({ timeoutSeconds: 300, memory: '512MiB' }, async (request) => {
  const { uid, token } = requireUser(request);
  const email = (token.email ?? '').trim().toLowerCase();
  await deleteUserData(getFirestore(), uid, email);
  try {
    await getAuth().deleteUser(uid);
  } catch (err) {
    if (err?.code !== 'auth/user-not-found') throw err;
  }
  logger.info('account deleted', { uid });
  return { ok: true };
});
