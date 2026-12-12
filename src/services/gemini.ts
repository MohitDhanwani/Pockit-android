import { z } from 'zod';
import { CATEGORY_KEYS, normalizeCategoryKey } from '../constants/categories';
import { todayISO } from '../lib/dates';
import { parseToMinor } from '../lib/money';
import { ScannedBillDraft } from '../types';

const GeminiReceiptSchema = z.object({
  isReceipt: z.boolean(),
  merchant: z.string().nullable(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .or(z.string().nullable()),
  currency: z.string().nullable(),
  items: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.number().nullable().optional(),
        unitPrice: z.number().nullable().optional(),
        totalPrice: z.number(),
        category: z.string(),
      })
    )
    .default([]),
  subtotal: z.number().nullable(),
  tax: z.number().nullable(),
  otherCharges: z.number().nullable(),
  discount: z.number().nullable(),
  total: z.number().nullable(),
});

export type GeminiScanErrorCode =
  | 'config_error'
  | 'network'
  | 'rate_limit'
  | 'not_receipt'
  | 'parse_error';

export class GeminiScanError extends Error {
  code: GeminiScanErrorCode;
  constructor(code: GeminiScanErrorCode, message: string) {
    super(message);
    this.code = code;
  }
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
    total: { type: 'NUMBER', nullable: true },
  },
  required: ['isReceipt', 'merchant', 'date', 'currency', 'items', 'total'],
};

async function callGeminiOnce(
  apiKey: string,
  model: string,
  base64: string,
  mimeType: string,
  categories: readonly string[]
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
  ].join(' ');

  let response: Response;
  try {
    response = await fetch(endpoint, {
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
  } catch {
    throw new GeminiScanError(
      'network',
      'Could not reach Gemini. Please check your internet connection.'
    );
  }

  if (response.status === 429) {
    throw new GeminiScanError(
      'rate_limit',
      'Gemini quota or rate limit reached. Please try again in a moment or enter manually.'
    );
  }

  if (!response.ok) {
    throw new GeminiScanError(
      'network',
      `Bill scan failed (${response.status}). Please try again or enter manually.`
    );
  }

  const json = await response.json();
  const rawText: string | undefined = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new GeminiScanError('parse_error', 'Empty response from Gemini.');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new GeminiScanError('parse_error', 'Invalid JSON returned by Gemini.');
  }

  const validated = GeminiReceiptSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new GeminiScanError('parse_error', 'Gemini output did not match receipt format.');
  }

  return validated.data;
}

export async function scanReceipt(
  base64: string,
  mimeType: string,
  userCurrency: string,
  categories: readonly string[] = CATEGORY_KEYS
): Promise<ScannedBillDraft> {
  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  const model = process.env.EXPO_PUBLIC_GEMINI_MODEL || 'gemini-2.5-flash';

  if (!apiKey) {
    throw new GeminiScanError(
      'config_error',
      'Gemini API key is missing in .env (EXPO_PUBLIC_GEMINI_API_KEY).'
    );
  }

  let result: z.infer<typeof GeminiReceiptSchema>;
  try {
    result = await callGeminiOnce(apiKey, model, base64, mimeType, categories);
  } catch (err) {
    if (err instanceof GeminiScanError && err.code === 'parse_error') {
      // One automatic retry on bad JSON
      result = await callGeminiOnce(apiKey, model, base64, mimeType, categories);
    } else {
      throw err;
    }
  }

  if (!result.isReceipt) {
    throw new GeminiScanError(
      'not_receipt',
      'This image does not look like a bill or receipt. Please try a clearer photo or enter manually.'
    );
  }

  const billCurrency = (result.currency || userCurrency).toUpperCase();
  const safeDate =
    result.date && /^\d{4}-\d{2}-\d{2}$/.test(result.date) ? result.date : todayISO();

  const items = result.items.map((item) => ({
    name: item.name,
    qty: item.quantity && item.quantity > 0 ? item.quantity : 1,
    priceMinor: parseToMinor(item.totalPrice, userCurrency),
    category: normalizeCategoryKey(item.category),
  }));

  const taxMinor = result.tax ? parseToMinor(result.tax, userCurrency) : 0;
  const otherChargesMinor = result.otherCharges
    ? parseToMinor(result.otherCharges, userCurrency)
    : 0;
  const discountMinor = result.discount ? parseToMinor(result.discount, userCurrency) : 0;
  const itemsSum = items.reduce((s, i) => s + i.priceMinor, 0);
  const totalMinor =
    result.total !== null
      ? parseToMinor(result.total, userCurrency)
      : Math.max(0, itemsSum + taxMinor + otherChargesMinor - discountMinor);

  return {
    merchant: result.merchant || 'Scanned Bill',
    date: safeDate,
    currency: billCurrency,
    items,
    taxMinor,
    otherChargesMinor,
    discountMinor,
    totalMinor,
  };
}
