/// <reference types="node" />
// Live smoke test against the real Gemini API, using the same request the server
// function sends (functions/scanRequest.js). Run before a release:
//   npm run test:gemini-live      (needs GEMINI_API_KEY in .env; never EXPO_PUBLIC_)
// Skipped in the normal `npm test` run (no network, no API key needed there).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import {
  DEFAULT_GEMINI_MODEL,
  GeminiScanError,
  resetGeminiModelCache,
  scanReceipt,
  setScanTransport,
} from '../../services/gemini';

const LIVE = process.env.GEMINI_LIVE === '1';
const skip = LIVE ? false : 'set GEMINI_LIVE=1 (npm run test:gemini-live) to call the real API';

/** A small plain image: a valid upload that is clearly not a receipt. */
function blankPngBase64(): string {
  const { PNG } = createRequire(import.meta.url)('pngjs');
  const png = new PNG({ width: 64, height: 64 });
  png.data.fill(255);
  return PNG.sync.write(png).toString('base64');
}

async function ping(model: string) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY ?? '',
      },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with OK' }] }] }),
    }
  );
  const body = res.ok ? '' : await res.text();
  return { status: res.status, body };
}

test('API key is configured', { skip }, () => {
  assert.ok(process.env.GEMINI_API_KEY, 'GEMINI_API_KEY is not set');
});

test('configured model answers generateContent (no 404)', { skip }, async () => {
  const model = process.env.EXPO_PUBLIC_GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const { status, body } = await ping(model);
  assert.equal(
    status,
    200,
    `Model "${model}" returned ${status}. Update EXPO_PUBLIC_GEMINI_MODEL (locally and in EAS). ${body.slice(0, 300)}`
  );
});

test('full scan pipeline reaches Gemini and parses its structured reply', { skip }, async () => {
  resetGeminiModelCache();
  // Plain JS module shared with the server; imported by path so it stays untyped here.
  const serverPath = '../../../functions/scanRequest.js';
  const { callGemini } = await import(serverPath);
  setScanTransport((req) => callGemini({ ...req, apiKey: process.env.GEMINI_API_KEY }));
  try {
    await scanReceipt(blankPngBase64(), 'image/png', 'INR');
    // A blank image being read as a receipt is odd but still proves the round trip.
  } catch (err) {
    assert.ok(err instanceof GeminiScanError, `unexpected error: ${String(err)}`);
    assert.equal(
      err.code,
      'not_receipt',
      `expected Gemini to say "not a receipt", got ${err.code}: ${err.message}`
    );
  } finally {
    setScanTransport(null);
  }
});
