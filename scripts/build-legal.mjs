// Builds the public legal pages (privacy, terms, account deletion) into legal/dist/
// for web hosting. Your name, contact email and city come from .env so they stay
// out of git, like the admin emails in the database rules.
// Runs automatically before `firebase deploy --only hosting` (see firebase.json).
// Not an npm script on purpose: package.json scripts are part of the build
// fingerprint, and changing them would stop installed apps getting OTA updates.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = 'legal';
const OUT = join(SRC, 'dist');

const values = {
  OWNER_NAME: process.env.LEGAL_OWNER_NAME?.trim(),
  CONTACT_EMAIL: process.env.LEGAL_CONTACT_EMAIL?.trim(),
  CITY: process.env.LEGAL_CITY?.trim(),
  EFFECTIVE_DATE: process.env.LEGAL_EFFECTIVE_DATE?.trim(),
};
const missing = Object.entries(values)
  .filter(([, v]) => !v)
  .map(([k]) => `LEGAL_${k}`);
if (missing.length) {
  console.error(`Set these in .env first: ${missing.join(', ')}`);
  process.exit(1);
}

const escape = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (text) =>
  text.replace(/\{\{(\w+)\}\}/g, (m, key) => (key in values ? escape(values[key]) : m));

const layout = readFileSync(join(SRC, '_layout.html'), 'utf8');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const file of readdirSync(SRC).filter((f) => f.endsWith('.html') && !f.startsWith('_'))) {
  const body = readFileSync(join(SRC, file), 'utf8');
  const title = /<!--\s*title:\s*(.*?)\s*-->/.exec(body)?.[1] ?? 'Pockit';
  const page = fill(layout.replace('{{TITLE}}', escape(title)).replace('{{BODY}}', body));
  const left = page.match(/\{\{\w+\}\}/g);
  if (left) {
    console.error(`${file}: unfilled ${[...new Set(left)].join(', ')}`);
    process.exit(1);
  }
  writeFileSync(join(OUT, file), page);
  console.log(`built ${OUT}/${file}`);
}
