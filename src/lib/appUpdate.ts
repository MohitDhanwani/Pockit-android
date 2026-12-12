/**
 * Forced updates for builds with new native code (those can't arrive over the air).
 * Builds are compared by Android versionCode / iOS build number, which EAS
 * auto-increments on every build.
 */

/** expo-application gives the build number as a string ("114"); null when unknown. */
export function parseBuildNumber(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const n = Number(String(raw).trim());
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * True when this build is older than the minimum the admin requires. Unknown build
 * numbers (web, Expo Go, dev builds) are never blocked, so nobody can be locked out
 * by a missing value.
 */
export function isUpdateRequired(params: {
  currentBuild: number | null;
  minBuild: number | null | undefined;
  isDevBuild: boolean;
}): boolean {
  const { currentBuild, minBuild, isDevBuild } = params;
  if (isDevBuild || currentBuild == null || !minBuild || minBuild <= 0) return false;
  return currentBuild < minBuild;
}
