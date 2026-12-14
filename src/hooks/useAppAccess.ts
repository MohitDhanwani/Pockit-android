import * as Application from 'expo-application';
import { ADMIN_EMAIL_HASHES, isAdminEmail } from '../lib/admin';
import { isUpdateRequired, parseBuildNumber } from '../lib/appUpdate';
import { AppAccess, resolveAppAccess } from '../lib/engagement';
import { useAppConfigStore } from '../stores/appConfigStore';
import { useAuthStore } from '../stores/authStore';

/** This install's build number (Android versionCode); null in web/dev contexts. */
export const CURRENT_BUILD = parseBuildNumber(Application.nativeBuildVersion);

/** Whether the current user may use the app right now (pause switch, forced update). */
export function useAppAccess(): AppAccess {
  const user = useAuthStore((s) => s.user);
  const paused = useAppConfigStore((s) => s.paused);
  const minBuild = useAppConfigStore((s) => s.minBuild);
  const adminChecked = useAppConfigStore((s) => s.adminChecked);
  const isAdminFlag = useAppConfigStore((s) => s.isAdmin);
  // Admins come from .env (hashed), so this is known synchronously from the auth email.
  const isAdmin = isAdminFlag || isAdminEmail(user?.email, ADMIN_EMAIL_HASHES);

  return resolveAppAccess({
    signedIn: !!user,
    paused,
    adminChecked: adminChecked || isAdmin,
    isAdmin,
    updateRequired: isUpdateRequired({ currentBuild: CURRENT_BUILD, minBuild, isDevBuild: __DEV__ }),
  });
}
