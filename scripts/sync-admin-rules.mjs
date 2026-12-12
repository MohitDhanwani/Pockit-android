// Builds the deployable Firestore rules: copies EXPO_PUBLIC_ADMIN_EMAILS from .env
// into firestore.rules and writes the result to firestore.generated.rules
// (gitignored), which firebase.json deploys. firestore.rules itself stays a clean
// template, so your admin email never lands in git.
//   npm run rules:sync      write firestore.generated.rules
//   npm run rules:deploy    sync + deploy to Firebase
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BEGIN = '// ADMIN_EMAILS:BEGIN';
const END = '// ADMIN_EMAILS:END';

/** Keep in sync with parseAdminEmails in src/lib/admin.ts (a test checks both). */
export function parseAdminEmails(raw) {
  const list = (raw ?? '')
    .split(/[,\s;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s'"\\]+@[^@\s'"\\]+\.[^@\s'"\\]+$/.test(e));
  return [...new Set(list)];
}

export function renderAdminBlock(emails, indent = '    ') {
  const list = emails.map((e) => `'${e}'`).join(', ');
  return [
    `${indent}${BEGIN} (filled from EXPO_PUBLIC_ADMIN_EMAILS in .env by \`npm run rules:sync\`; keep empty here)`,
    `${indent}function adminEmails() { return [${list}]; }`,
    `${indent}${END}`,
  ].join('\n');
}

export function syncRules(rules, emails) {
  const start = rules.indexOf(BEGIN);
  const end = rules.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`firestore.rules is missing the ${BEGIN} / ${END} markers`);
  }
  const lineStart = rules.lastIndexOf('\n', start) + 1;
  const indent = rules.slice(lineStart, start);
  return rules.slice(0, lineStart) + renderAdminBlock(emails, indent) + rules.slice(end + END.length);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const template = new URL('../firestore.rules', import.meta.url);
  const output = new URL('../firestore.generated.rules', import.meta.url);
  const emails = parseAdminEmails(process.env.EXPO_PUBLIC_ADMIN_EMAILS);
  writeFileSync(output, syncRules(readFileSync(template, 'utf8'), emails));
  console.log(
    emails.length
      ? `firestore.generated.rules: admins = ${emails.join(', ')}`
      : 'firestore.generated.rules: no admins (EXPO_PUBLIC_ADMIN_EMAILS is empty), so nobody can pause the app.'
  );
}
