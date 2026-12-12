/**
 * Admin emails come from EXPO_PUBLIC_ADMIN_EMAILS in .env (comma-separated).
 * The same list is copied into firestore.rules by `npm run rules:sync`, so the
 * server enforces exactly what the app shows.
 */
export function parseAdminEmails(raw: string | null | undefined): string[] {
  const list = (raw ?? '')
    .split(/[,\s;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s'"\\]+@[^@\s'"\\]+\.[^@\s'"\\]+$/.test(e));
  return [...new Set(list)];
}

export function isAdminEmail(email: string | null | undefined, admins: readonly string[]): boolean {
  const e = email?.trim().toLowerCase();
  return !!e && admins.includes(e);
}

export const ADMIN_EMAILS = parseAdminEmails(process.env.EXPO_PUBLIC_ADMIN_EMAILS);
