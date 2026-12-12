// Copies EXPO_PUBLIC_ADMIN_EMAILS from .env into firestore.rules, so the admin
// email lives in one place. Firestore rules can't read env vars, hence the copy.
//   npm run rules:sync      update firestore.rules
//   npm run rules:deploy    update + deploy to Firebase
//   node --env-file=.env scripts/sync-admin-rules.mjs --check   exit 1 if out of date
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
    `${indent}${BEGIN} (generated from EXPO_PUBLIC_ADMIN_EMAILS in .env by \`npm run rules:sync\`; don't edit by hand)`,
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
  const path = new URL('../firestore.rules', import.meta.url);
  const emails = parseAdminEmails(process.env.EXPO_PUBLIC_ADMIN_EMAILS);
  const current = readFileSync(path, 'utf8');
  const next = syncRules(current, emails);
  if (process.argv.includes('--check')) {
    if (next !== current) {
      console.error('firestore.rules admin list is out of date. Run: npm run rules:sync');
      process.exit(1);
    }
    console.log('firestore.rules admin list is up to date.');
  } else {
    writeFileSync(path, next);
    console.log(
      emails.length
        ? `firestore.rules: admins = ${emails.join(', ')}`
        : 'firestore.rules: no admins (EXPO_PUBLIC_ADMIN_EMAILS is empty), so nobody can pause the app.'
    );
  }
}
