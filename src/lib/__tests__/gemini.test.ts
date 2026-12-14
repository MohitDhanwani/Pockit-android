/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import {
  DEFAULT_GEMINI_MODEL,
  GeminiScanError,
  ScanRequest,
  buildModelChain,
  callErrorToStatus,
  resetGeminiModelCache,
  scanReceipt,
  setScanTransport,
} from '../../services/gemini';

// ---------- server mock ----------

type Reply = { status: number; body?: unknown };
let calls: ScanRequest[] = [];

/** Each model id maps to the reply the server should give (default: 404). */
function mockGemini(replies: Record<string, Reply | Reply[]>) {
  const queues = new Map(
    Object.entries(replies).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]])
  );
  setScanTransport(async (req) => {
    calls.push(req);
    const q = queues.get(req.model);
    const reply = (q && (q.length > 1 ? q.shift() : q[0])) ?? { status: 404, body: {} };
    return { status: reply.status, body: reply.body ?? {} };
  });
}

const modelsCalled = () => calls.map((c) => c.model);

function okReceipt(receipt: Record<string, unknown>): Reply {
  return {
    status: 200,
    body: {
      candidates: [
        {
          content: {
            parts: [
              { text: 'thinking…', thought: true },
              { text: JSON.stringify(receipt), thoughtSignature: 'abc' },
            ],
          },
        },
      ],
    },
  };
}

const RECEIPT = {
  isReceipt: true,
  merchant: 'Cafe Coffee Day',
  date: '2026-12-01',
  currency: 'INR',
  items: [
    { name: 'Cappuccino', quantity: 2, unitPrice: 150, totalPrice: 300, category: 'food' },
    { name: 'Brownie', totalPrice: 120.5, category: 'food' },
  ],
  tax: 21.03,
  total: 441.53,
};

beforeEach(() => {
  calls = [];
  resetGeminiModelCache();
  delete process.env.EXPO_PUBLIC_GEMINI_MODEL;
});

afterEach(() => {
  setScanTransport(null);
});

// ---------- model selection ----------

test('default model is a current one, not the retired gemini-2.5-flash', () => {
  assert.notEqual(DEFAULT_GEMINI_MODEL, 'gemini-2.5-flash');
  assert.deepEqual(buildModelChain(undefined)[0], DEFAULT_GEMINI_MODEL);
});

test('model chain puts the configured model first and de-duplicates', () => {
  const chain = buildModelChain(' gemini-3.5-flash-lite ');
  assert.equal(chain[0], 'gemini-3.5-flash-lite');
  assert.equal(new Set(chain).size, chain.length);
  assert.ok(chain.includes(DEFAULT_GEMINI_MODEL));
});

// ---------- the 404 bug ----------

test('a retired model (404) falls back to the next model and the scan succeeds', async () => {
  process.env.EXPO_PUBLIC_GEMINI_MODEL = 'gemini-2.5-flash';
  mockGemini({ [DEFAULT_GEMINI_MODEL]: okReceipt(RECEIPT) });

  const draft = await scanReceipt('BASE64', 'image/jpeg', 'INR');

  assert.deepEqual(modelsCalled(), ['gemini-2.5-flash', DEFAULT_GEMINI_MODEL]);
  assert.equal(draft.merchant, 'Cafe Coffee Day');
  assert.equal(draft.totalMinor, 44153);
});

test('after a fallback, the next scan goes straight to the working model', async () => {
  process.env.EXPO_PUBLIC_GEMINI_MODEL = 'gemini-2.5-flash';
  mockGemini({ [DEFAULT_GEMINI_MODEL]: okReceipt(RECEIPT) });
  await scanReceipt('BASE64', 'image/jpeg', 'INR');
  calls = [];

  await scanReceipt('BASE64', 'image/jpeg', 'INR');
  assert.deepEqual(modelsCalled(), [DEFAULT_GEMINI_MODEL]);
});

test('404 on every model gives a clear config_error instead of a raw 404', async () => {
  mockGemini({});
  await assert.rejects(scanReceipt('BASE64', 'image/jpeg', 'INR'), (err: unknown) => {
    assert.ok(err instanceof GeminiScanError);
    assert.equal(err.code, 'config_error');
    assert.match(err.detail ?? '', /None of the models are available/);
    assert.doesNotMatch(err.message, /gemini|model|api key|404/i, 'users never see tech details');
    return true;
  });
  assert.ok(modelsCalled().length >= 3, 'tried every fallback model');
});

// ---------- other failures are not masked by the fallback ----------

test('a rejected request (403) fails immediately without trying other models', async () => {
  mockGemini({ [DEFAULT_GEMINI_MODEL]: { status: 403, body: { error: { code: 403 } } } });
  await assert.rejects(scanReceipt('BASE64', 'image/jpeg', 'INR'), (err: unknown) => {
    assert.ok(err instanceof GeminiScanError);
    assert.equal(err.code, 'config_error');
    assert.match(err.detail ?? '', /rejected/);
    assert.doesNotMatch(err.message, /gemini|api key|403/i);
    return true;
  });
  assert.equal(calls.length, 1);
});

test('the app never holds the scanning key', () => {
  const src = readFileSync(join(process.cwd(), 'src/services/gemini.ts'), 'utf8');
  assert.doesNotMatch(src, /EXPO_PUBLIC_GEMINI_API_KEY|generativelanguage\.googleapis/);
});

test('failed server calls map to statuses the retry rules understand', () => {
  assert.equal(callErrorToStatus('functions/unauthenticated'), 401);
  assert.equal(callErrorToStatus('functions/not-found'), 403, 'undeployed function is not a retired model');
  assert.equal(callErrorToStatus('functions/resource-exhausted'), 429);
  assert.equal(callErrorToStatus('functions/unavailable'), 503);
  assert.equal(callErrorToStatus(undefined), 500);
});

test('the daily scan limit gets its own message', async () => {
  mockGemini({ [DEFAULT_GEMINI_MODEL]: { status: 429, body: { error: { reason: 'DAILY_LIMIT' } } } });
  await assert.rejects(scanReceipt('BASE64', 'image/jpeg', 'INR'), (err: unknown) => {
    assert.ok(err instanceof GeminiScanError);
    assert.equal(err.code, 'rate_limit');
    assert.match(err.message, /today/);
    return true;
  });
});

test('a server call that never answers times out', async () => {
  setScanTransport(() => new Promise(() => {}));
  await assert.rejects(
    scanReceipt('BASE64', 'image/jpeg', 'INR', undefined, { timeoutMs: 20 }),
    { code: 'timeout' }
  );
});

test('rate limit (429) is surfaced, not treated as a missing model', async () => {
  mockGemini({ [DEFAULT_GEMINI_MODEL]: { status: 429 } });
  await assert.rejects(scanReceipt('BASE64', 'image/jpeg', 'INR'), { code: 'rate_limit' });
  assert.equal(calls.length, 1);
});

test('a non-receipt image returns not_receipt', async () => {
  mockGemini({ [DEFAULT_GEMINI_MODEL]: okReceipt({ isReceipt: false, items: [] }) });
  await assert.rejects(scanReceipt('BASE64', 'image/jpeg', 'INR'), { code: 'not_receipt' });
});

// ---------- request shape ----------

test('the request carries the image, model and categories, not a prompt or key', async () => {
  mockGemini({ [DEFAULT_GEMINI_MODEL]: okReceipt(RECEIPT) });
  await scanReceipt('BASE64DATA', 'image/jpeg', 'INR');

  const [call] = calls;
  assert.deepEqual(Object.keys(call).sort(), ['categories', 'imageBase64', 'mimeType', 'model']);
  assert.equal(call.model, DEFAULT_GEMINI_MODEL);
  assert.equal(call.imageBase64, 'BASE64DATA');
  assert.ok(call.categories.length > 3, 'sends the category keys');
});

test('parsed draft converts amounts to minor units and keeps line items', async () => {
  mockGemini({ [DEFAULT_GEMINI_MODEL]: okReceipt(RECEIPT) });
  const draft = await scanReceipt('BASE64', 'image/jpeg', 'INR');
  assert.equal(draft.date, '2026-12-01');
  assert.equal(draft.currency, 'INR');
  assert.equal(draft.items.length, 2);
  assert.equal(draft.items[0].priceMinor, 30000);
  assert.equal(draft.items[0].qty, 2);
  assert.equal(draft.items[1].priceMinor, 12050);
  assert.equal(draft.taxMinor, 2103);
});

// ---------- totals add up ----------

const GST_BILL = {
  isReceipt: true,
  merchant: 'Spice Garden',
  date: '2026-12-05',
  currency: 'INR',
  items: [
    { name: 'Paneer Tikka', quantity: 2, unitPrice: 280, totalPrice: 560, category: 'food' },
    { name: 'Butter Naan', quantity: 4, unitPrice: 45, totalPrice: 180, category: 'food' },
    { name: 'Dal Makhani', quantity: 1, unitPrice: 240, totalPrice: 240, category: 'food' },
    { name: 'Veg Biryani', quantity: 1, unitPrice: 260, totalPrice: 260, category: 'food' },
    { name: 'Masala Chaas', quantity: 3, unitPrice: 60, totalPrice: 180, category: 'food' },
    { name: 'Gulab Jamun', quantity: 2, unitPrice: 70, totalPrice: 140, category: 'food' },
  ],
  subtotal: 1560,
  tax: 81.9,
  otherCharges: 78,
  discount: -100,
  roundOff: -0.9,
  total: 1619,
};

const addsUp = (d: Awaited<ReturnType<typeof scanReceipt>>) =>
  d.items.reduce((s, i) => s + i.priceMinor, 0) + d.taxMinor + d.otherChargesMinor - d.discountMinor;

test('scanned GST bill with round-off adds up exactly to the printed total', async () => {
  mockGemini({ [DEFAULT_GEMINI_MODEL]: okReceipt(GST_BILL) });
  const d = await scanReceipt('BASE64', 'image/jpeg', 'INR');
  assert.equal(d.totalMinor, 161900);
  assert.equal(addsUp(d), d.totalMinor);
  assert.equal(d.reconcile, 'exact');
  assert.equal(calls.length, 1, 'no second read needed');
});

test('a reading that does not add up is re-read, and the consistent reading wins', async () => {
  const bad = { ...GST_BILL, otherCharges: 118.95 }; // tax half counted as a charge
  mockGemini({ [DEFAULT_GEMINI_MODEL]: [okReceipt(bad), okReceipt(GST_BILL)] });
  const d = await scanReceipt('BASE64', 'image/jpeg', 'INR');
  assert.equal(calls.length, 2);
  assert.equal(d.reconcile, 'exact');
  assert.equal(addsUp(d), 161900);
});

test('if both readings disagree, the draft is flagged for the user', async () => {
  const bad = { ...GST_BILL, total: 1608 };
  mockGemini({ [DEFAULT_GEMINI_MODEL]: okReceipt(bad) });
  const d = await scanReceipt('BASE64', 'image/jpeg', 'INR');
  assert.equal(calls.length, 2);
  assert.equal(d.reconcile, 'mismatch');
  assert.equal(d.totalMinor, 160800);
});

test('a dropped round-off is absorbed without a second read', async () => {
  mockGemini({ [DEFAULT_GEMINI_MODEL]: okReceipt({ ...GST_BILL, roundOff: null }) });
  const d = await scanReceipt('BASE64', 'image/jpeg', 'INR');
  assert.equal(calls.length, 1);
  assert.equal(d.reconcile, 'rounding');
  assert.equal(addsUp(d), 161900);
});
