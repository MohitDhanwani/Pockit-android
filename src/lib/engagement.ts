/**
 * Pure rules for the app-wide pause switch and the feedback prompt.
 * Kept free of Firebase / React Native so they can be unit tested.
 */

/* ───────────────────────── Pause switch ───────────────────────── */

export type AppAccess = 'open' | 'paused' | 'admin_override' | 'update_required';

export interface AppAccessInput {
  signedIn: boolean;
  /** Pause flag from config/app; false until the config has loaded. */
  paused: boolean;
  /** Whether the admin check for the signed-in email has finished. */
  adminChecked: boolean;
  isAdmin: boolean;
  /** This build is older than config/app.minBuild (see lib/appUpdate.ts). */
  updateRequired?: boolean;
}

/**
 * - An outdated build is blocked everywhere, login screen included, so nobody keeps
 *   using it; a signed-in admin is never blocked (they can always fix the setting).
 * - Signed-out users otherwise always reach the login screen, so an admin can sign
 *   back in while the app is paused.
 * - The pause screen is only shown once we *know* the user is not an admin; while
 *   that check is pending the app stays open, so the admin never sees it flash.
 */
export function resolveAppAccess(input: AppAccessInput): AppAccess {
  const admin = input.signedIn && input.isAdmin;
  if (input.updateRequired && !admin) return 'update_required';
  if (!input.signedIn || !input.paused) return 'open';
  if (input.isAdmin) return 'admin_override';
  if (!input.adminChecked) return 'open';
  return 'paused';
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
