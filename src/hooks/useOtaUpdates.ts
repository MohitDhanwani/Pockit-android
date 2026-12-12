import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/** An update found this soon after opening/resuming is applied right away. */
const APPLY_WINDOW_MS = 5_000;
/** Don't re-check more often than this when the app is resumed. */
const MIN_CHECK_INTERVAL_MS = 60_000;

/**
 * Installs over-the-air updates (`eas update`) without bothering the user:
 * - checks on launch and whenever the app comes back to the foreground;
 * - downloads in the background;
 * - switches to the new version only at a calm moment: within a few seconds of
 *   opening/resuming (before the user has started anything), otherwise the next
 *   time the app is resumed.
 * No-op in development and wherever expo-updates is disabled.
 */
export function useOtaUpdates() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;

    let windowStart = Date.now();
    let lastCheck = 0;
    let busy = false;
    let ready = false;

    const apply = () => {
      void Updates.reloadAsync().catch((err) => console.warn('[updates] reload failed:', err));
    };

    const check = async () => {
      if (busy || ready) return;
      busy = true;
      lastCheck = Date.now();
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!result.isAvailable) return;
        const fetched = await Updates.fetchUpdateAsync();
        if (!fetched.isNew) return;
        ready = true;
        if (Date.now() - windowStart < APPLY_WINDOW_MS && AppState.currentState === 'active') {
          apply();
        }
      } catch (err) {
        // Offline or server hiccup: try again on the next resume.
        console.warn('[updates] check failed:', err);
      } finally {
        busy = false;
      }
    };

    void check();

    let previous = AppState.currentState;
    const sub = AppState.addEventListener('change', (next) => {
      const resumed = previous !== 'active' && next === 'active';
      previous = next;
      if (!resumed) return;
      if (ready) {
        apply();
        return;
      }
      windowStart = Date.now();
      if (Date.now() - lastCheck > MIN_CHECK_INTERVAL_MS) void check();
    });
    return () => sub.remove();
  }, []);
}
