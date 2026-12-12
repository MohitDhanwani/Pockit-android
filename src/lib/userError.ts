/**
 * Message to show users for a caught error. Our own validation errors pass through;
 * raw messages from the backend, sign-in or the scanner (which name the services
 * and tech behind the app, e.g. "FirebaseError: Missing or insufficient
 * permissions") are replaced with a plain message. The original is logged.
 */
const TECH_WORDS =
  /firebase|firestore|gemini|google|googleapis|expo|grpc|api[ _-]?key|permission|insufficient|quota|deadline|unavailable|internal|http|status|\bcode\b|\(auth\/|\(firestore\/|auth\/|undefined|null|TypeError|network request/i;

const OFFLINE_CODES = new Set(['unavailable', 'deadline-exceeded', 'auth/network-request-failed']);

export function userMessage(err: unknown, fallback: string): string {
  const code = typeof (err as { code?: unknown })?.code === 'string' ? (err as { code: string }).code : '';
  if (OFFLINE_CODES.has(code) || /network request failed|offline/i.test(String((err as Error)?.message))) {
    return 'You seem to be offline. Check your connection and try again.';
  }
  if (!(err instanceof Error)) return fallback;
  const msg = err.message?.trim();
  if (!msg || TECH_WORDS.test(msg) || /^[A-Z_]+$/.test(msg)) {
    console.warn('[error]', err);
    return fallback;
  }
  return msg;
}
