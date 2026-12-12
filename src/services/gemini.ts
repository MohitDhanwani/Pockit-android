import { z } from 'zod';
import { CATEGORY_KEYS, normalizeCategoryKey } from '../constants/categories';
import { todayISO } from '../lib/dates';
import { parseToMinor } from '../lib/money';
import { fixLineTotal, reconcileReceipt } from '../lib/receipt';
import { ScannedBillDraft } from '../types';

const GeminiReceiptSchema = z.object({
  isReceipt: z.boolean(),
  merchant: z.string().nullish(),
  // Optional fields use nullish(): RESPONSE_SCHEMA does not mark them required, so
  // Gemini may omit them entirely; nullable() alone rejected `undefined` and turned
  // every such (valid) receipt into a parse_error.
  date: z.string().nullish(),
  currency: z.string().nullish(),
  items: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.number().nullable().optional(),
        unitPrice: z.number().nullable().optional(),
        totalPrice: z.number(),
        category: z.string().nullish(),
      })
    )
    .nullish()
    .transform((v) => v ?? []),
  subtotal: z.number().nullish(),
  tax: z.number().nullish(),
  otherCharges: z.number().nullish(),
  discount: z.number().nullish(),
  roundOff: z.number().nullish(),
  total: z.number().nullish(),
});

export type GeminiScanErrorCode =
  | 'config_error'
  | 'network'
  | 'rate_limit'
  | 'not_receipt'
  | 'parse_error'
  | 'timeout'
  | 'aborted';

export class GeminiScanError extends Error {
  code: GeminiScanErrorCode;
  /** HTTP status when the failure came from the scan service. */
  status?: number;
  /** Developer detail (logged, never shown). `message` is safe to show users. */
  detail?: string;
  constructor(
    code: GeminiScanErrorCode,
    message: string,
    extra: { status?: number; detail?: string } = {}
  ) {
    super(message);
    this.code = code;
    this.status = extra.status;
    this.detail = extra.detail;
    this.name = 'ScanError';
    if (extra.detail) console.warn('[scan]', extra.detail);
  }
}

const REQUEST_TIMEOUT_MS = 45_000;
const MAX_ATTEMPTS = 2;

/**
 * Models tried in order after the configured one. Google retires model ids for new
 * API keys without notice (gemini-2.5-flash started returning 404 "no longer
 * available to new users"), so a 404 moves on to the next model instead of failing
 * the scan, and the app keeps working without a redeploy.
 */
// flash-lite is Google's recommended replacement and answers in ~0.5s; the full
// flash model was measured at 2–34s per call, too close to the scan timeout.
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_FALLBACK_MODELS = [
  DEFAULT_GEMINI_MODEL,
  'gemini-3.5-flash',
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
] as const;

/** Last model that answered successfully; tried first on the next scan. */
let workingModel: string | null = null;

/** Exposed for tests. */
export function resetGeminiModelCache() {
  workingModel = null;
}

/** Ordered, de-duplicated list of models to try for this scan. */
export function buildModelChain(configured: string | null | undefined): string[] {
  const chain = [workingModel, configured?.trim() || null, ...GEMINI_FALLBACK_MODELS];
  return chain.filter((m, i): m is string => !!m && chain.indexOf(m) === i);
}

export interface ScanReceiptOptions {
  /** Cancels the in-flight request (e.g. user leaves the scan screen). */
  signal?: AbortSignal;
  /** Per-attempt timeout; defaults to 45s. */
  timeoutMs?: number;
}

/** ISO 4217 code from model output; "₹", "Rs", "" etc. fall back to the user's currency. */
function normalizeCurrencyCode(raw: string | null | undefined, fallback: string): string {
  const code = (raw ?? '').trim().toUpperCase();
  if (code === 'RS' || code === 'RS.' || code === '₹') return 'INR';
  return /^[A-Z]{3}$/.test(code) ? code : fallback.toUpperCase();
}

/** Real calendar date only (rejects 2026-13-45), else null. */
function normalizeISODate(raw: string | null | undefined): string | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
    ? raw
    : null;
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isReceipt: { type: 'BOOLEAN' },
    merchant: { type: 'STRING', nullable: true },
    date: { type: 'STRING', nullable: true },
    currency: { type: 'STRING', nullable: true },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          quantity: { type: 'NUMBER', nullable: true },
          unitPrice: { type: 'NUMBER', nullable: true },
          totalPrice: { type: 'NUMBER' },
          category: { type: 'STRING' },
        },
        required: ['name', 'totalPrice', 'category'],
      },
    },
    subtotal: { type: 'NUMBER', nullable: true },
    tax: { type: 'NUMBER', nullable: true },
    otherCharges: { type: 'NUMBER', nullable: true },
    discount: { type: 'NUMBER', nullable: true },
    roundOff: { type: 'NUMBER', nullable: true },
    total: { type: 'NUMBER', nullable: true },
  },
  required: ['isReceipt', 'merchant', 'date', 'currency', 'items', 'total'],
};

async function callGeminiOnce(
  apiKey: string,
  model: string,
  base64: string,
  mimeType: string,
  categories: readonly string[],
  options: ScanReceiptOptions = {}
): Promise<z.infer<typeof GeminiReceiptSchema>> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const prompt = [
    'Read this receipt or bill carefully.',
    'Extract only what is clearly visible; use null for anything unreadable instead of guessing.',
    'Return all amounts as plain decimal numbers (no currency symbols or commas).',
    'Return dates as YYYY-MM-DD.',
    `Classify each item into exactly one category key from this list: ${categories.join(', ')}.`,
    'Set isReceipt to false if the image is not a receipt, invoice, or bill.',
    'Handle Indian bills (GST, CGST/SGST, service charge, Rs and ₹) and handwritten bills as best as possible.',
    'Indian bills write dates as DD/MM/YYYY (05/12/2026 is 5 December 2026).',
    'Field rules, so the numbers add up exactly to the printed total:',
    'items[].totalPrice is the line amount from the amount column (quantity × rate), not the rate; unitPrice is the rate.',
    'tax is the SUM of every tax line (CGST + SGST + IGST + VAT + cess).',
    'otherCharges is the sum of non-tax charges only (service charge, delivery, packaging, tip). Never include any tax in it.',
    'discount is the total discount as a positive number.',
    'roundOff is the round-off line exactly as printed, keeping its sign (e.g. -0.90 or 0.40), else null.',
    'total is the final amount payable (grand total / net amount).',
    'Never count the same printed amount in more than one field.',
    'Before answering, check that the sum of item totals + tax + otherCharges − discount + roundOff equals total; if it does not, re-read the numbers from the image (especially the total) and correct them.',
  ].join(' ');

  if (options.signal?.aborted) {
    throw new GeminiScanError('aborted', 'Scan cancelled.');
  }
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onExternalAbort);

  let response: Response;
  let json: unknown;
  try {
    response = await fetch(endpoint, {
      signal: controller.signal,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.1,
        },
      }),
    });

    if (response.ok) {
      try {
        json = await response.json();
      } catch {
        if (controller.signal.aborted) throw new Error('aborted');
        throw new GeminiScanError('parse_error', 'Couldn’t read this bill. Try a clearer photo or enter it manually.', { detail: 'Response body was not JSON' });
      }
    }
  } catch (err) {
    if (err instanceof GeminiScanError) throw err;
    if (timedOut) {
      throw new GeminiScanError(
        'timeout',
        'Bill scan timed out. Please try again or enter manually.'
      );
    }
    if (controller.signal.aborted) {
      throw new GeminiScanError('aborted', 'Scan cancelled.');
    }
    throw new GeminiScanError(
      'network',
      'Couldn’t connect. Check your internet connection and try again.'
    );
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  if (response.status === 429) {
    throw new GeminiScanError(
      'rate_limit',
      'Scanning is busy right now. Try again in a moment or enter the bill manually.',
      { status: 429, detail: 'Quota or rate limit reached (429)' }
    );
  }

  if (response.status === 404) {
    // Model id unknown or retired for this key; scanReceipt() tries the next model.
    throw new GeminiScanError(
      'config_error',
      'Bill scanning isn’t available right now. Please enter the bill manually.',
      { status: 404, detail: `Model "${model}" is not available (404)` }
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new GeminiScanError(
      'config_error',
      'Bill scanning isn’t available right now. Please enter the bill manually.',
      { status: response.status, detail: `Request rejected (${response.status}): check the API key` }
    );
  }

  if (!response.ok) {
    throw new GeminiScanError(
      'network',
      'Scan failed. Please try again or enter the bill manually.',
      { status: response.status, detail: `HTTP ${response.status}` }
    );
  }

  // Join every text part: responses can be split across parts (and thinking models
  // may emit a non-answer part first), so parts[0] alone is not reliable.
  const parts: { text?: unknown; thought?: unknown }[] =
    (json as { candidates?: { content?: { parts?: unknown } }[] })?.candidates?.[0]
      ?.content?.parts as { text?: unknown; thought?: unknown }[] ?? [];
  const rawText = Array.isArray(parts)
    ? parts
        .filter((p) => typeof p?.text === 'string' && !p.thought)
        .map((p) => p.text as string)
        .join('')
        .trim()
    : '';
  if (!rawText) {
    throw new GeminiScanError('parse_error', 'Couldn’t read this bill. Try a clearer photo or enter it manually.', { detail: 'Empty response' });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new GeminiScanError('parse_error', 'Couldn’t read this bill. Try a clearer photo or enter it manually.', { detail: 'Invalid JSON returned' });
  }

  const validated = GeminiReceiptSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new GeminiScanError('parse_error', 'Couldn’t read this bill. Try a clearer photo or enter it manually.', { detail: 'Output did not match receipt schema' });
  }

  return validated.data;
}

function isModelUnavailable(err: unknown): boolean {
  return err instanceof GeminiScanError && err.code === 'config_error' && err.status === 404;
}

function isRetryable(err: unknown): boolean {
  // Bad JSON / schema mismatch, transient network errors and 5xx (e.g. 503
  // "model overloaded") are worth one more try; quota, config, other 4xx,
  // not-a-receipt, timeout and user cancel are not.
  if (!(err instanceof GeminiScanError)) return false;
  if (err.code === 'parse_error') return true;
  return err.code === 'network' && (err.status === undefined || err.status >= 500);
}

export async function scanReceipt(
  base64: string,
  mimeType: string,
  userCurrency: string,
  categories: readonly string[] = CATEGORY_KEYS,
  options: ScanReceiptOptions = {}
): Promise<ScannedBillDraft> {
  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  const models = buildModelChain(process.env.EXPO_PUBLIC_GEMINI_MODEL);

  if (!apiKey) {
    throw new GeminiScanError(
      'config_error',
      'Bill scanning isn’t available right now. Please enter the bill manually.',
      { detail: 'API key missing: set EXPO_PUBLIC_GEMINI_API_KEY in .env' }
    );
  }

  let result: z.infer<typeof GeminiReceiptSchema> | undefined;
  modelLoop: for (const model of models) {
    for (let attempt = 1; ; attempt++) {
      try {
        result = await callGeminiOnce(apiKey, model, base64, mimeType, categories, options);
        workingModel = model;
        break modelLoop;
      } catch (err) {
        if (isModelUnavailable(err) && !options.signal?.aborted) {
          if (workingModel === model) workingModel = null;
          continue modelLoop;
        }
        if (attempt >= MAX_ATTEMPTS || !isRetryable(err) || options.signal?.aborted) throw err;
        await new Promise((r) => setTimeout(r, 800 * attempt));
        if (options.signal?.aborted) throw new GeminiScanError('aborted', 'Scan cancelled.');
      }
    }
  }
  if (!result) {
    throw new GeminiScanError(
      'config_error',
      'Bill scanning isn’t available right now. Please enter the bill manually.',
      {
        status: 404,
        detail:
          `None of the models are available for this API key (tried ${models.join(', ')}). ` +
          'Set EXPO_PUBLIC_GEMINI_MODEL to a current model.',
      }
    );
  }

  if (!result.isReceipt) {
    throw new GeminiScanError(
      'not_receipt',
      'This image does not look like a bill or receipt. Please try a clearer photo or enter manually.'
    );
  }

  let draft = toDraft(result, userCurrency);

  // The numbers don't add up to the printed total: read the bill once more and keep
  // whichever reading adds up. Costs a second call only for these bills.
  if (draft.reconcile === 'mismatch' && !options.signal?.aborted) {
    try {
      const second = await callGeminiOnce(apiKey, workingModel ?? models[0], base64, mimeType, categories, options);
      if (second.isReceipt) {
        const retry = toDraft(second, userCurrency);
        if (retry.reconcile !== 'mismatch') draft = retry;
      }
    } catch (err) {
      if (options.signal?.aborted) throw err;
      // Keep the first reading; the review screen flags the mismatch.
    }
  }
  return draft;
}

function toDraft(result: z.infer<typeof GeminiReceiptSchema>, userCurrency: string): ScannedBillDraft {
  const billCurrency = normalizeCurrencyCode(result.currency, userCurrency);
  const safeDate = normalizeISODate(result.date) ?? todayISO();

  // Amounts are parsed with the user's currency precision because the draft is
  // reviewed and saved in the user's currency (the review screen warns on mismatch).
  const toMinor = (n: number | null | undefined) =>
    n == null ? 0 : parseToMinor(Math.abs(n), userCurrency);

  const items = result.items.map((item) => {
    const qty = item.quantity && item.quantity > 0 ? item.quantity : 1;
    const line = item.totalPrice > 0 ? parseToMinor(item.totalPrice, userCurrency) : 0;
    const unit = item.unitPrice != null && item.unitPrice > 0 ? toMinor(item.unitPrice) : null;
    return {
      name: item.name,
      qty,
      priceMinor: fixLineTotal(qty, unit, line),
      category: normalizeCategoryKey(item.category ?? 'other'),
    };
  });

  // Receipts often print discounts as negative numbers ("-50.00"); toMinor takes
  // the absolute value so the discount isn't dropped.
  const roundOff = result.roundOff ?? 0;
  const reconciled = reconcileReceipt({
    itemsSumMinor: items.reduce((s, i) => s + i.priceMinor, 0),
    taxMinor: result.tax != null && result.tax > 0 ? toMinor(result.tax) : 0,
    chargesMinor:
      result.otherCharges != null && result.otherCharges > 0 ? toMinor(result.otherCharges) : 0,
    discountMinor: toMinor(result.discount),
    roundOffMinor: roundOff < 0 ? -toMinor(roundOff) : toMinor(roundOff),
    // `total` may be omitted (undefined) as well as null.
    totalMinor: result.total != null && result.total > 0 ? toMinor(result.total) : 0,
    minorPerUnit: parseToMinor(1, userCurrency),
  });

  return {
    merchant: result.merchant?.trim() || 'Scanned Bill',
    date: safeDate,
    currency: billCurrency,
    items,
    taxMinor: reconciled.taxMinor,
    otherChargesMinor: reconciled.otherChargesMinor,
    discountMinor: reconciled.discountMinor,
    totalMinor: reconciled.totalMinor,
    reconcile: reconciled.status,
  };
}
