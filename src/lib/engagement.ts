/**
 * Pure rules for the app-wide pause switch, referral codes and the feedback prompt.
 * Kept free of Firebase / React Native so they can be unit tested.
 */

/* ───────────────────────── Pause switch ───────────────────────── */

export type AppAccess = 'open' | 'paused' | 'admin_override';

export interface AppAccessInput {
  signedIn: boolean;
  /** Pause flag from config/app; false until the config has loaded. */
  paused: boolean;
  /** Whether the admin check for the signed-in email has finished. */
  adminChecked: boolean;
  isAdmin: boolean;
}

/**
 * - Signed-out users always reach the login screen, so an admin can sign back in
 *   while the app is paused.
 * - The maintenance screen is only shown once we *know* the user is not an admin;
 *   while that check is pending the app stays open, so the admin never sees the
 *   pause screen flash or gets locked out.
 */
export function resolveAppAccess(input: AppAccessInput): AppAccess {
  if (!input.signedIn || !input.paused) return 'open';
  if (input.isAdmin) return 'admin_override';
  if (!input.adminChecked) return 'open';
  return 'paused';
}

/* ───────────────────────── Referral codes ───────────────────────── */

/** No 0/O/1/I/L so codes survive being read aloud or typed from a screenshot. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const REFERRAL_CODE_LENGTH = 8;

/**
 * Friendly code: up to 4 letters of the user's name + random tail, e.g. "MOHI7K3P".
 * `random` is injectable for tests.
 */
export function generateReferralCode(name: string, random: () => number = Math.random): string {
  const letters = name
    .normalize('NFKD')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .split('')
    .filter((c) => CODE_ALPHABET.includes(c))
    .join('')
    .slice(0, 4);
  let code = letters;
  while (code.length < REFERRAL_CODE_LENGTH) {
    code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  }
  return code;
}

/** Uppercases and strips spaces, dashes and other punctuation pasted with the code. */
export function normalizeReferralCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidReferralCodeFormat(code: string): boolean {
  return (
    code.length === REFERRAL_CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c))
  );
}

/** Codes can only be redeemed by accounts younger than this. */
export const REFERRAL_REDEEM_WINDOW_DAYS = 7;

export function canRedeemReferral(params: {
  accountCreatedAtMs: number | null;
  nowMs: number;
  alreadyRedeemed: boolean;
}): boolean {
  if (params.alreadyRedeemed) return false;
  // createdAt not synced yet (serverTimestamp pending) means a brand-new account.
  if (params.accountCreatedAtMs == null) return true;
  return params.nowMs - params.accountCreatedAtMs <= REFERRAL_REDEEM_WINDOW_DAYS * 86_400_000;
}

export const DEFAULT_SHARE_URL = 'https://play.google.com/store/apps/details?id=com.pockit.app';

export function buildShareMessage(params: { name: string; code: string; url: string }): string {
  const first = params.name.trim().split(/\s+/)[0] || 'Your friend';
  return [
    `${first} invited you to Pockit 💸 the simplest way to track spending, split bills with friends and never miss a subscription renewal.`,
    '',
    `Download: ${params.url}`,
    `Enter my code ${params.code} after signing up and we BOTH get a surprise treat 🍕🍔☕`,
  ].join('\n');
}

/* ───────────────────────── Feedback prompt ───────────────────────── */

/** Show the feedback sheet after ~1.5 minutes of active use. */
export const FEEDBACK_AFTER_ACTIVE_MS = 90_000;
/** After "Maybe later", ask again once, a few days on. */
export const FEEDBACK_SNOOZE_MS = 3 * 86_400_000;
export const FEEDBACK_MAX_DISMISSALS = 2;

export interface FeedbackPromptState {
  status?: 'submitted' | 'dismissed';
  dismissCount?: number;
  /** epoch ms of the last dismissal */
  lastDismissedAt?: number;
}

export function shouldPromptFeedback(params: {
  activeMs: number;
  nowMs: number;
  state: FeedbackPromptState | undefined;
}): boolean {
  const { activeMs, nowMs, state } = params;
  if (activeMs < FEEDBACK_AFTER_ACTIVE_MS) return false;
  if (!state?.status) return true;
  if (state.status === 'submitted') return false;
  if ((state.dismissCount ?? 1) >= FEEDBACK_MAX_DISMISSALS) return false;
  return nowMs - (state.lastDismissedAt ?? 0) >= FEEDBACK_SNOOZE_MS;
}
