import { sha256Hex } from './sha256';

/**
 * Admin emails live only in .env (ADMIN_EMAILS, comma-separated). `npm run rules:sync`
 * copies them into the database rules, which is what actually grants admin rights.
 * The app only needs to know whether to show the admin panel, so it ships salted
 * SHA-256 hashes (EXPO_PUBLIC_ADMIN_EMAIL_HASHES) and never the emails themselves.
 */
export function parseAdminEmails(raw: string | null | undefined): string[] {
  const list = (raw ?? '')
    .split(/[,\s;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s'"\\]+@[^@\s'"\\]+\.[^@\s'"\\]+$/.test(e));
  return [...new Set(list)];
}

/** Keep in sync with hashAdminEmail in scripts/sync-admin-rules.mjs (a test checks both). */
const SALT = 'pockit-admin:';

export function hashAdminEmail(email: string): string {
  return sha256Hex(SALT + email.trim().toLowerCase());
}

export function parseAdminHashes(raw: string | null | undefined): string[] {
  return [
    ...new Set(
      (raw ?? '')
        .split(/[,\s;]+/)
        .map((h) => h.trim().toLowerCase())
        .filter((h) => /^[0-9a-f]{64}$/.test(h))
    ),
  ];
}

export function isAdminEmail(email: string | null | undefined, adminHashes: readonly string[]): boolean {
  const e = email?.trim().toLowerCase();
  return !!e && adminHashes.length > 0 && adminHashes.includes(hashAdminEmail(e));
}

export const ADMIN_EMAIL_HASHES = parseAdminHashes(process.env.EXPO_PUBLIC_ADMIN_EMAIL_HASHES);
