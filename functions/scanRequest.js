/**
 * The bill-reading request sent to Google's model. Lives on the server so the app
 * never holds the API key and nobody can use our key for other prompts.
 * Also imported by the app's live test (npm run test:gemini-live).
 */

/** Only Gemini model ids, so the key can't be pointed at anything else. */
export function isAllowedModel(model) {
  return typeof model === 'string' && /^gemini-[a-z0-9.-]{1,60}$/.test(model);
}

export function buildPrompt(categories) {
  return [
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
}

export const RESPONSE_SCHEMA = {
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

export function buildScanRequestBody({ imageBase64, mimeType, categories }) {
  return {
    contents: [
      {
        parts: [
          { text: buildPrompt(categories) },
          { inlineData: { mimeType, data: imageBase64 } },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1,
    },
  };
}

/**
 * One call to the model. Never throws: returns the HTTP status and JSON body so the
 * app can keep its own retry / model-fallback rules.
 */
export async function callGemini({ apiKey, model, imageBase64, mimeType, categories, timeoutMs = 45_000 }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(buildScanRequestBody({ imageBase64, mimeType, categories })),
      }
    );
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      return { status: res.status, body: {}, detail };
    }
    return { status: 200, body: await res.json() };
  } catch {
    return { status: controller.signal.aborted ? 504 : 502, body: {} };
  } finally {
    clearTimeout(timer);
  }
}
