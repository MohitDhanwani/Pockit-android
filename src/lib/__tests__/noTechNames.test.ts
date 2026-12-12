/// <reference types="node" />
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { userMessage } from '../userError';

const ROOT = process.cwd();
const TECH = /\b(gemini|firestore|firebase)\b/i;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : files(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });
}

/** String literals and JSX text, with comments, imports and identifiers ignored. */
function visibleText(src: string): string[] {
  const code = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/^import .*$/gm, '');
  const strings = [...code.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3]);
  const jsx = [...code.matchAll(/>([^<>{}]+)</g)].map((m) => m[1]);
  return [...strings, ...jsx].filter((t) => !/^[./@\w-]+$/.test(t) || TECH.test(t));
}

test('no screen shows Gemini, Firestore or Firebase to users', () => {
  const offenders: string[] = [];
  for (const f of [...files(join(ROOT, 'app')), ...files(join(ROOT, 'src', 'components'))]) {
    for (const t of visibleText(readFileSync(f, 'utf8'))) {
      if (TECH.test(t) && !/^[\w./@-]+$/.test(t)) offenders.push(`${f.replace(ROOT, '')}: ${t.trim()}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('raw backend errors are replaced with plain messages', () => {
  const fb = Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
  assert.equal(userMessage(fb, 'Failed to save expense.'), 'Failed to save expense.');
  assert.equal(
    userMessage(new Error('FirebaseError: [code=internal]'), 'Please try again.'),
    'Please try again.'
  );
  assert.match(
    userMessage(Object.assign(new Error('x'), { code: 'unavailable' }), 'Fallback'),
    /offline/
  );
});

test('our own validation messages still reach the user', () => {
  assert.equal(
    userMessage(new Error('Exact amounts must add up to the total.'), 'Fallback'),
    'Exact amounts must add up to the total.'
  );
  assert.equal(userMessage('weird', 'Fallback'), 'Fallback');
});
